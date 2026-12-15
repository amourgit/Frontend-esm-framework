/** F2.5 (modules et répartiteur) et F2.6 (catalogue), de bout en bout contre le simulateur. */
import { afterEach, describe, expect, it } from 'vitest';
import type {
  ActionResult,
  ToolResultPayload,
  ToolsDeltaPayload,
  ToolsSyncPayload,
} from '@egen-civitas/esm-agent-protocol';
import { connect, descriptor, pause, payloadOf, settle, until } from './__tests__/harness.js';
import { attachChannelModules, defineChannelModule } from './modules.js';
import { createToolCallVerifier } from './tool-call-verifier.js';
import type { ToolCallVerifier } from './tool-call-verifier.js';
import { createToolCatalog } from './tool-catalog.js';
import { createToolDispatcher } from './tool-dispatcher.js';
import type { ToolSecurityEvent } from './tool-dispatcher.js';
import { createToolRegistry } from './tool-registry.js';

let close: (() => Promise<void>) | undefined;
afterEach(async () => close?.());

const ok: ActionResult = { ok: true, durationMs: 1 };

/** Vérificateur que le test retient, pour placer un événement « pendant la vérification ». */
function gated(verifier: ToolCallVerifier, gate?: Promise<void>): ToolCallVerifier {
  if (!gate) return verifier;
  return { mode: verifier.mode, verify: async (m, s) => (await gate, verifier.verify(m, s)) };
}

async function setup(gate?: Promise<void>) {
  const bench = await connect();
  close = bench.close;
  const registry = createToolRegistry();
  const events: ToolSecurityEvent[] = [];
  const executed: string[] = [];
  const signals: AbortSignal[] = [];
  registry.register({
    descriptor: descriptor('ui.click'),
    execute: (_args, { callId }) => (executed.push(callId), ok),
  });
  registry.register({
    descriptor: descriptor('ui.wait', { timeoutMs: 40 }),
    execute: (_args, { signal }) => (signals.push(signal), new Promise<ActionResult>(() => undefined)),
  });
  registry.register({
    descriptor: descriptor('ui.boom'),
    execute: () => {
      throw new Error('donnée secrète de l’écran');
    },
  });
  attachChannelModules(bench.channel, [
    createToolDispatcher({
      registry,
      verifier: gated(createToolCallVerifier({ mode: 'enforce', keys: bench.simulator.signer.jwks }), gate),
      onSecurityEvent: (e) => events.push(e),
    }),
  ]);
  await bench.channel.open();
  const call = async (tool: string, extra = {}) => {
    const sent = await bench.simulator.sendToolCall({ tool, runId: 'r', actionId: 'a', ...extra });
    const reply = await bench.simulator.waitFor(
      (m) => m.type === 'tool.result' && payloadOf<ToolResultPayload>(m).callId === sent.payload.callId,
    );
    return payloadOf<ToolResultPayload>(reply).result;
  };
  return { ...bench, registry, events, executed, signals, call };
}

describe('modules', () => {
  it('un module de démonstration étend le canal sans le modifier, puis se retire', async () => {
    const bench = await connect();
    close = bench.close;
    const seen: string[] = [];
    const detach = attachChannelModules(bench.channel, [
      defineChannelModule({ name: 'demo', attach: (c) => c.onMessage((m) => seen.push(m.type)) }),
    ]);
    await bench.channel.open();
    await bench.simulator.send(bench.simulator.envelope('demo.hello', {}));
    await settle(bench.simulator, bench.channel);
    detach();
    await bench.simulator.send(bench.simulator.envelope('demo.hello', {}));
    await settle(bench.simulator, bench.channel);
    expect(seen.filter((type) => type === 'demo.hello')).toHaveLength(1);
  });

  it('refuse deux modules de même nom', async () => {
    const bench = await connect();
    close = bench.close;
    const demo = defineChannelModule({ name: 'demo', attach: () => undefined });
    expect(() => attachChannelModules(bench.channel, [demo, demo])).toThrow('même nom');
  });
});

describe('répartiteur', () => {
  it('exécute un ordre signé et renvoie son résultat', async () => {
    const { call, executed } = await setup();
    expect(await call('ui.click')).toEqual(ok);
    expect(executed).toHaveLength(1);
  });

  it("un ordre non signé n'atteint jamais l'outil", async () => {
    const { call, executed, events } = await setup();
    expect((await call('ui.click', { signed: false })).error?.code).toBe('UNSIGNED_CALL');
    expect(executed).toEqual([]);
    expect(events).toMatchObject([{ type: 'security.unsigned_call', refused: true }]);
  });

  it('outil inconnu, droits manquants, exception : chacun son code, sans détail interne', async () => {
    const { call, registry, executed } = await setup();
    registry.register({
      descriptor: descriptor('ui.admin', { requiredPrivileges: ['admin'] }),
      execute: () => (executed.push('admin'), ok),
    });
    expect((await call('ui.absent')).error?.code).toBe('CAPABILITY_UNKNOWN');
    expect((await call('ui.admin')).error?.code).toBe('PERMISSION_DENIED');
    const boom = await call('ui.boom');
    expect(boom.error?.code).toBe('VERIFICATION_FAILED');
    expect(JSON.stringify(boom)).not.toContain('secrète');
    expect(executed).toEqual([]);
  });

  it('applique le délai maximal, qu’un ordre ne peut pas allonger', async () => {
    const { call, signals } = await setup();
    const result = await call('ui.wait', { timeoutMs: 60_000 });
    expect(result.error).toMatchObject({ code: 'TIMEOUT', retryable: false });
    expect(signals[0].aborted).toBe(true);
  });

  it('tool.cancel interrompt un outil et reste sans réponse', async () => {
    const { simulator, channel, signals } = await setup();
    const sent = await simulator.sendToolCall({ tool: 'ui.wait', runId: 'r', actionId: 'a' });
    await until(() => signals.length === 1);
    await simulator.sendToolCancel(sent.payload.callId);
    await until(() => signals[0].aborted);
    await pause(80); // au-delà du délai de l'outil (40 ms) : toujours aucune réponse
    await settle(simulator, channel);
    expect(simulator.received.filter((m) => m.type === 'tool.result')).toEqual([]);
  });

  it("tool.cancel arrivé avant le démarrage empêche l'exécution", async () => {
    let release = (): void => undefined;
    const { simulator, channel, executed } = await setup(new Promise<void>((resolve) => (release = resolve)));
    const sent = await simulator.sendToolCall({ tool: 'ui.click', runId: 'r', actionId: 'a' });
    await simulator.sendToolCancel(sent.payload.callId);
    await settle(simulator, channel); // ordre et annulation sont arrivés, la vérification attend
    release();
    await pause(80);
    await settle(simulator, channel);
    expect(executed).toEqual([]);
    expect(simulator.received.filter((m) => m.type === 'tool.result')).toEqual([]);
  });

  it('un outil du plan provider est refusé au registre', () => {
    expect(() =>
      createToolRegistry().register({ descriptor: descriptor('x.y', { plane: 'provider' }), execute: () => ok }),
    ).toThrow('plan interface');
  });
});

describe('catalogue', () => {
  it('tools.sync filtré par droits, puis tools.delta au changement de droits et du registre', async () => {
    const bench = await connect();
    close = bench.close;
    const registry = createToolRegistry();
    let granted = false;
    let notify = (): void => undefined;
    registry.register({ descriptor: descriptor('ui.click'), execute: () => ok });
    registry.register({ descriptor: descriptor('ui.admin', { requiredPrivileges: ['admin'] }), execute: () => ok });
    attachChannelModules(bench.channel, [
      createToolCatalog({
        registry,
        hasPrivileges: () => granted,
        subscribePrivileges: (listener) => ((notify = listener), () => undefined),
      }),
    ]);
    await bench.channel.open();
    const sync = payloadOf<ToolsSyncPayload>(await bench.simulator.waitFor('tools.sync'));
    expect(sync.capabilities.map((c) => c.id)).toEqual(['ui.click']);

    let since = bench.simulator.received.length;
    const delta = async () => {
      const found = await bench.simulator.waitFor('tools.delta', { since });
      since = bench.simulator.received.length;
      return payloadOf<ToolsDeltaPayload>(found);
    };
    granted = true;
    notify();
    expect(await delta()).toMatchObject({ revision: 2, upsert: [{ id: 'ui.admin' }], removed: [] });
    const unregister = registry.register({ descriptor: descriptor('ui.hover'), execute: () => ok });
    expect(await delta()).toMatchObject({ revision: 3, upsert: [{ id: 'ui.hover' }] });
    unregister();
    granted = false;
    notify();
    expect(await delta()).toMatchObject({ revision: 4, upsert: [], removed: ['ui.admin', 'ui.hover'] });

    since = bench.simulator.received.length;
    notify();
    await settle(bench.simulator, bench.channel);
    expect(bench.simulator.received.slice(since).filter((m) => m.type.startsWith('tools.'))).toEqual([]);

    await bench.simulator.dropConnection();
    const again = await bench.simulator.waitFor('tools.sync', { since });
    expect(payloadOf<ToolsSyncPayload>(again).capabilities).toHaveLength(1);
  });
});
