/**
 * Le canal face à un vrai serveur WebSocket : le simulateur d'`esm-agent-testing`. Vrais sockets,
 * vraie coupure réseau, vraies minuteries (délais courts). Les cas d'horloge exacts sont dans
 * `agent-channel.test.ts` (horloge simulée).
 */
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createChannelSimulator } from '@egen-civitas/esm-agent-testing';
import type { ChannelSimulator } from '@egen-civitas/esm-agent-testing';
import type { Envelope } from '@egen-civitas/esm-agent-protocol';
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
  options: Partial<AgentChannelOptions> = {},
  simOptions: Parameters<typeof createChannelSimulator>[0] = {},
) {
  const sim = createChannelSimulator(simOptions);
  sims.push(sim);
  const url = await sim.start();
  const channel = new AgentChannel({
    url,
    WebSocket: WebSocket as unknown as WebSocketConstructorLike,
    heartbeat: false,
    reconnect: { initialDelayMs: 20, maxDelayMs: 40, jitter: 0, stableAfterMs: 60_000 },
    ...options,
  });
  channels.push(channel);
  const states: ChannelStateChange[] = [];
  const errors: ChannelErrorCode[] = [];
  const messages: Array<Envelope<any>> = [];
  channel.onStateChange((c) => states.push(c));
  channel.onError((e) => errors.push(e.code));
  channel.onMessage((m) => messages.push(m));
  return { sim, channel, states, errors, messages, url };
}

const until = async (probe: () => boolean, timeoutMs = 5000): Promise<void> => {
  const deadline = Date.now() + timeoutMs;
  while (!probe()) {
    if (Date.now() > deadline) throw new Error('Condition non remplie à temps');
    await new Promise((r) => setTimeout(r, 10));
  }
};

const hello = (id = 'c-1'): Envelope<unknown> => ({
  v: 1,
  id,
  type: 'session.hello',
  ts: Date.now(),
  payload: { clientId: 'tab-1', protocol: 1, capabilities: ['agent-runs.v1'] },
});

afterEach(async () => {
  await Promise.all(channels.splice(0).map((c) => c.close()));
  await Promise.all(sims.splice(0).map((s) => s.stop()));
});

describe('canal ↔ simulateur : échanges', () => {
  it('s’ouvre, échange des messages dans les deux sens, et se ferme proprement', async () => {
    const { sim, channel, messages, states } = await setup();
    await channel.open();
    expect(channel.state).toBe('open');

    channel.send(hello());
    const received = await sim.waitFor('session.hello');
    expect(received.payload).toMatchObject({ clientId: 'tab-1' });
    await until(() => messages.some((m) => m.type === 'session.welcome')); // le simulateur répond seul
    expect(messages[0].payload).toMatchObject({ sessionId: 'session-test', capabilities: ['agent-runs.v1'] });

    await sim.sendToolCall({ tool: 'ui.click', arguments: { target: { role: 'button' } } });
    await until(() => messages.some((m) => m.type === 'tool.call'));

    await channel.close();
    expect(channel.state).toBe('closed');
    expect(states.map((s) => s.state)).toEqual(['connecting', 'open', 'closing', 'closed']);
    await until(() => sim.closes.length > 0);
    expect(sim.closes[0].code).toBe(1000);
  });

  it('transporte du texte accentué sans altération, dans les deux sens', async () => {
    const { sim, channel, messages } = await setup();
    await channel.open();
    const text = 'Département des Mathématiques — Libreville ✓';
    channel.send({ v: 1, id: 'c-2', type: 'conversation.message', ts: 1, payload: { text } });
    expect((await sim.waitFor('conversation.message')).payload).toEqual({ text });
    await sim.send(sim.envelope('conversation.delta', { text }));
    await until(() => messages.some((m) => m.type === 'conversation.delta'));
    expect(messages.find((m) => m.type === 'conversation.delta')?.payload.text).toBe(text);
  });

  it('conserve l’ordre des messages reçus, même avec de la latence', async () => {
    const { sim, channel, messages } = await setup({}, { latencyMs: 15 });
    await channel.open();
    await Promise.all([1, 2, 3, 4, 5].map((n) => sim.send(sim.envelope('conversation.delta', { text: String(n) }))));
    await until(() => messages.length === 5);
    expect(messages.map((m) => m.payload.text)).toEqual(['1', '2', '3', '4', '5']);
  });

  it('transmet les doublons tels quels : la déduplication relève des couches au-dessus', async () => {
    const { sim, channel, messages } = await setup();
    await channel.open();
    await sim.sendDuplicate(sim.envelope('tool.cancel', { callId: 'c1' }), 3);
    await until(() => messages.length === 3);
    expect(new Set(messages.map((m) => m.id)).size).toBe(1);
  });
});

describe('canal ↔ simulateur : coupures', () => {
  it('se reconnecte seul après une coupure réseau brutale, puis les échanges reprennent', async () => {
    const { sim, channel, states } = await setup();
    await channel.open();
    await sim.dropConnection();
    await until(() => channel.state === 'connecting');
    await until(() => channel.state === 'open');
    expect(sim.connectionCount).toBe(2);
    expect(states.some((s) => s.state === 'connecting' && s.previous === 'open' && s.attempt === 1)).toBe(true);

    const seen: string[] = [];
    channel.onMessage((m) => seen.push(m.type));
    await sim.sendToolCall({ tool: 'navigate', signed: false });
    await until(() => seen.includes('tool.call'));
    channel.send(hello('c-3'));
    expect((await sim.waitFor('session.hello')).id).toBe('c-3');
  });

  it('survit à des coupures répétées', async () => {
    const { sim, channel } = await setup();
    await channel.open();
    for (let i = 2; i <= 4; i++) {
      await sim.dropConnection();
      await until(() => channel.state === 'open' && sim.connectionCount === i);
    }
    expect(sim.connectionCount).toBe(4);
  });

  it('une fermeture 1008 du serveur (accès refusé) n’entraîne aucune reconnexion', async () => {
    const { sim, channel, states } = await setup();
    await channel.open();
    await sim.closeConnection(1008, 'accès refusé');
    await until(() => channel.state === 'closed');
    expect(states.at(-1)).toMatchObject({ reason: 'no-reconnect-code', code: 1008 });
    await new Promise((r) => setTimeout(r, 200));
    expect(sim.connectionCount).toBe(1);
  });

  it('abandonne quand le serveur disparaît : closed (max-attempts), open() de départ rejeté', async () => {
    const { sim, channel, states } = await setup({
      reconnect: { initialDelayMs: 10, maxDelayMs: 10, jitter: 0, maxAttempts: 3 },
    });
    await channel.open();
    await sim.stop();
    await until(() => channel.state === 'closed');
    expect(states.at(-1)).toMatchObject({ state: 'closed', reason: 'max-attempts' });
    expect(states.filter((s) => s.state === 'connecting' && s.delayMs !== undefined)).toHaveLength(3);
  });

  it('une première connexion vers un serveur absent échoue après les tentatives prévues', async () => {
    const { sim, channel } = await setup({
      reconnect: { initialDelayMs: 10, maxDelayMs: 10, jitter: 0, maxAttempts: 2 },
    });
    await sim.stop(); // le port est libéré : rien n'écoute
    await expect(channel.open()).rejects.toThrow('max-attempts');
    expect(channel.state).toBe('closed');
  });

  it('close() demandé pendant une coupure : aucune reconnexion ensuite', async () => {
    const { sim, channel } = await setup({ reconnect: { initialDelayMs: 300, maxDelayMs: 300, jitter: 0 } });
    await channel.open();
    await sim.dropConnection();
    await until(() => channel.state === 'connecting');
    await channel.close();
    await new Promise((r) => setTimeout(r, 500));
    expect(sim.connectionCount).toBe(1);
    expect(channel.state).toBe('closed');
  });
});

describe('canal ↔ simulateur : bornes de taille', () => {
  it('refuse un message trop gros venu du serveur, coupe la connexion, puis se reconnecte', async () => {
    const { sim, channel, errors, messages } = await setup({ maxMessageBytes: 50_000 });
    await channel.open();
    await sim.sendOversized(120_000);
    await until(() => errors.includes('MESSAGE_TOO_LARGE'));
    await until(() => channel.state === 'open' && sim.connectionCount === 2);
    expect(messages.filter((m) => m.type === 'conversation.delta')).toHaveLength(0);
  });

  it('refuse d’envoyer un message trop gros : rien ne part, le canal reste ouvert', async () => {
    const { sim, channel } = await setup({ maxMessageBytes: 1000 });
    await channel.open();
    expect(() =>
      channel.send({ v: 1, id: 'c-9', type: 'conversation.message', ts: 1, payload: { text: 'é'.repeat(2000) } }),
    ).toThrow('octets');
    channel.send(hello('c-10')); // un message normal passe
    await sim.waitFor('session.hello');
    expect(sim.received.map((m) => m.id)).toEqual(['c-10']);
    expect(channel.state).toBe('open');
  });

  it('un message du client au-delà de la borne du serveur ferme la connexion, et le canal se reconnecte', async () => {
    const { sim, channel } = await setup({}, { maxClientMessageBytes: 1024 });
    await channel.open();
    channel.send({ v: 1, id: 'c-11', type: 'conversation.message', ts: 1, payload: { text: 'x'.repeat(5000) } });
    await until(() => sim.connectionCount === 2 && channel.state === 'open');
    expect(sim.received).toHaveLength(0);
  });
});

describe('canal ↔ simulateur : battement', () => {
  it('garde la connexion tant que le serveur répond aux ping', async () => {
    const { sim, channel, errors } = await setup({ heartbeat: { intervalMs: 40, timeoutMs: 150 } });
    await channel.open();
    await until(() => sim.received.filter((m) => m.type === 'ping').length >= 3);
    expect(channel.state).toBe('open');
    expect(sim.connectionCount).toBe(1);
    expect(errors).toEqual([]);
  });

  it('détecte une connexion morte (serveur muet) et se reconnecte', async () => {
    const { sim, channel, errors } = await setup(
      { heartbeat: { intervalMs: 40, timeoutMs: 120 } },
      { autoPong: false },
    );
    await channel.open();
    await until(() => sim.connectionCount >= 2, 8000);
    expect(errors).toContain('CONNECT_FAILED');
    expect(sim.closes.some((c) => c.code === 1006 || c.code === 4000)).toBe(true);
  });
});
