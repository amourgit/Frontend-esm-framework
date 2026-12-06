/**
 * La poignée de main face à un vrai serveur WebSocket : le simulateur d'`esm-agent-testing`.
 * Vrais sockets, vraie coupure, vraies minuteries (délais courts).
 */
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createChannelSimulator, verifyTestJws } from '@egen-civitas/esm-agent-testing';
import type { ChannelSimulator } from '@egen-civitas/esm-agent-testing';
import {
  TOOL_CALL_AUDIENCE,
  checkClaimsTimeWindow,
  matchSignedPayload,
  toolCallFromClaims,
  validateToolCall,
  validateToolCallClaims,
} from '@egen-civitas/esm-agent-protocol';
import type { Envelope, ToolCallPayload } from '@egen-civitas/esm-agent-protocol';
import { AgentChannel } from './agent-channel.js';
import type {
  AgentChannelOptions,
  ChannelErrorCode,
  ChannelStateChange,
  WebSocketConstructorLike,
} from './agent-channel.js';

const sims: ChannelSimulator[] = [];
const channels: AgentChannel[] = [];

async function setup(
  simOptions: Parameters<typeof createChannelSimulator>[0] = {},
  options: Partial<AgentChannelOptions> = {},
) {
  const sim = createChannelSimulator(simOptions);
  sims.push(sim);
  const url = await sim.start();
  const channel = new AgentChannel({
    url,
    WebSocket: WebSocket as unknown as WebSocketConstructorLike,
    heartbeat: false,
    reconnect: { initialDelayMs: 20, maxDelayMs: 40, jitter: 0, stableAfterMs: 60_000 },
    session: {
      clientId: 'tab-1',
      locale: 'fr-FR',
      capabilities: ['agent-runs.v1', 'voice.v1'],
      welcomeTimeoutMs: 2000,
    },
    ...options,
  });
  channels.push(channel);
  const states: ChannelStateChange[] = [];
  const errors: Array<{ code: ChannelErrorCode; message: string }> = [];
  const messages: Array<Envelope<any>> = [];
  channel.onStateChange((c) => states.push(c));
  channel.onError((e) => errors.push({ code: e.code, message: e.message }));
  channel.onMessage((m) => messages.push(m));
  return { sim, channel, states, errors, messages };
}

const until = async (probe: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!probe()) {
    if (Date.now() > deadline) throw new Error('Condition non remplie à temps');
    await new Promise((r) => setTimeout(r, 10));
  }
};

afterEach(async () => {
  await Promise.all(channels.splice(0).map((c) => c.close()));
  await Promise.all(sims.splice(0).map((s) => s.stop()));
});

describe('négociation face au simulateur', () => {
  it('le serveur accepte tout : le canal est prêt avec toutes les capacités', async () => {
    const { sim, channel } = await setup({ capabilities: ['agent-runs.v1', 'voice.v1'], subject: 'sess_42' });
    await channel.open();
    expect(channel.ready).toBe(true);
    expect(channel.currentSession).toMatchObject({ sessionId: 'sess_42', protocol: 1, resumed: false });
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual(['agent-runs.v1', 'voice.v1']);
    const hello = sim.received.find((m) => m.type === 'session.hello');
    expect(hello?.payload).toEqual({
      clientId: 'tab-1',
      protocol: 1,
      locale: 'fr-FR',
      capabilities: ['agent-runs.v1', 'voice.v1'],
    });
  });

  it('le serveur accepte partiellement : seule la capacité retenue est utilisable', async () => {
    const { channel } = await setup({ capabilities: ['agent-runs.v1'] });
    await channel.open();
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual(['agent-runs.v1']);
    expect(channel.hasCapability('agent-runs.v1')).toBe(true);
    expect(channel.hasCapability('voice.v1')).toBe(false);
  });

  it('le serveur refuse tout (serveur ancien) : le canal fonctionne, sans aucune capacité', async () => {
    const { sim, channel, messages } = await setup({ capabilities: [] });
    await channel.open();
    expect(channel.ready).toBe(true);
    expect([...(channel.currentSession?.capabilities ?? [])]).toEqual([]);
    await sim.send(sim.envelope('conversation.delta', { text: 'toujours là' }));
    await until(() => messages.length === 1);
    expect(channel.state).toBe('open');
  });

  it('un ordre signé reçu après la négociation a pour `sub` la session annoncée : toute la chaîne de vérification passe', async () => {
    const { sim, channel, messages } = await setup({ subject: 'sess_42' });
    await channel.open();
    await sim.sendToolCall({
      tool: 'ui.click',
      arguments: { target: { role: 'button', name: 'Enregistrer' } },
      runId: 'run_01',
      actionId: 'a14',
    });
    await until(() => messages.some((m) => m.type === 'tool.call'));
    const order = messages.find((m) => m.type === 'tool.call') as Envelope<ToolCallPayload>;

    expect(validateToolCall(order)).toBeNull();
    const claims = verifyTestJws(order.payload.jws as string, sim.signer.jwks);
    expect(validateToolCallClaims(claims)).toBeNull();
    expect(claims.aud).toBe(TOOL_CALL_AUDIENCE);
    expect(claims.sub).toBe(channel.currentSession?.sessionId); // le raccord F2.2 → F2.4
    expect(checkClaimsTimeWindow(claims, Date.now() / 1000)).toBeNull();
    expect(matchSignedPayload(order.payload, claims)).toBeNull();
    expect(toolCallFromClaims(claims)).toMatchObject({ tool: 'ui.click', runId: 'run_01', actionId: 'a14' });
  });

  it('un message applicatif envoyé par le serveur AVANT la réponse est écarté ; ceux d’après sont remis', async () => {
    const { sim, channel, messages, errors } = await setup({ autoWelcome: false });
    const opened = channel.open();
    await sim.waitFor('session.hello');
    await sim.send(sim.envelope('tool.cancel', { callId: 'trop-tot' }));
    await until(() => errors.some((e) => e.code === 'NOT_READY'));
    expect(messages).toHaveLength(0);
    await sim.send(sim.envelope('session.welcome', { sessionId: 's1', protocol: 1, capabilities: ['agent-runs.v1'] }));
    await opened;
    await sim.send(sim.envelope('tool.cancel', { callId: 'apres' }));
    await until(() => messages.length === 1);
    expect(messages[0].payload).toEqual({ callId: 'apres' });
  });
});

describe('poignée de main : reconnexion et échecs', () => {
  it('à chaque reconnexion, hello est renvoyé avec la session précédente à reprendre', async () => {
    const { sim, channel, errors } = await setup({ subject: 'sess_42' });
    await channel.open();
    await sim.dropConnection();
    await until(() => sim.connectionCount === 2 && channel.ready);
    const hellos = sim.received.filter((m) => m.type === 'session.hello');
    expect(hellos).toHaveLength(2);
    expect((hellos[0].payload as Record<string, unknown>).resumeSessionId).toBeUndefined();
    expect((hellos[1].payload as Record<string, unknown>).resumeSessionId).toBe('sess_42');
    expect(channel.currentSession?.resumed).toBe(true);
    expect(errors).toEqual([]);
  });

  it('survit à des coupures répétées, avec une poignée de main complète à chaque fois', async () => {
    const { sim, channel } = await setup();
    await channel.open();
    for (let i = 2; i <= 4; i++) {
      await sim.dropConnection();
      await until(() => sim.connectionCount === i && channel.ready);
    }
    expect(sim.received.filter((m) => m.type === 'session.hello')).toHaveLength(4);
  });

  it('sans réponse du serveur : erreur, connexion coupée, nouvelle tentative', async () => {
    const { sim, channel, errors } = await setup(
      { autoWelcome: false },
      { session: { clientId: 'tab-1', capabilities: ['agent-runs.v1'], welcomeTimeoutMs: 100 } },
    );
    void channel.open().catch(() => undefined);
    await until(() => sim.connectionCount >= 2, 8000);
    expect(errors.some((e) => e.code === 'HANDSHAKE_FAILED')).toBe(true);
    expect(channel.ready).toBe(false);
  });

  it('un serveur qui parle un autre protocole : fermeture sans reconnexion, open() rejeté', async () => {
    const { sim, channel, states } = await setup({ protocol: 7 });
    await expect(channel.open()).rejects.toThrow('protocol-mismatch');
    expect(states.at(-1)).toMatchObject({ state: 'closed', reason: 'protocol-mismatch', code: 4002 });
    await new Promise((r) => setTimeout(r, 200));
    expect(sim.connectionCount).toBe(1);
    expect(channel.ready).toBe(false);
  });

  it('le battement annoncé par le serveur est adopté, sans jamais descendre sous une seconde', async () => {
    const { sim, channel } = await setup({ heartbeatMs: 1000 }, { heartbeat: { intervalMs: 30_000, timeoutMs: 5000 } });
    await channel.open();
    expect(channel.currentSession?.heartbeatMs).toBe(1000);
    await until(() => sim.received.some((m) => m.type === 'ping'), 4000); // le réglage seul n'aurait pas pingé avant 30 s
    expect(channel.state).toBe('open');
  });
});
