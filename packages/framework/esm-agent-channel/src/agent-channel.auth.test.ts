/** F2.3 : authentification de l'ouverture, contre le simulateur (vrais sockets). */
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createChannelSimulator } from '@egen-civitas/esm-agent-testing';
import type { ChannelSimulator, SimulatorOptions } from '@egen-civitas/esm-agent-testing';
import { AgentChannel } from './agent-channel.js';
import type { AgentChannelOptions, ChannelStateChange, WebSocketConstructorLike } from './agent-channel.js';

const Ctor = WebSocket as unknown as WebSocketConstructorLike;
let simulator: ChannelSimulator;
let channel: AgentChannel;

afterEach(async () => {
  await channel?.close();
  await simulator?.stop();
});

async function setup(sim: SimulatorOptions, options: (s: ChannelSimulator) => Partial<AgentChannelOptions>) {
  simulator = createChannelSimulator(sim);
  const url = await simulator.start();
  channel = new AgentChannel({
    url,
    WebSocket: Ctor,
    session: { clientId: 'tab-1', capabilities: ['agent-runs.v1'] },
    reconnect: { initialDelayMs: 5, maxDelayMs: 10, maxAttempts: 3 },
    heartbeat: false,
    ...options(simulator),
  });
  const trace: string[] = [];
  const states: ChannelStateChange[] = [];
  channel.onError((e) => trace.push(`${e.code} ${e.message} ${e.stack}`));
  channel.onStateChange((c) => {
    states.push(c);
    trace.push(JSON.stringify(c));
  });
  return { trace, states };
}

const closed = () =>
  new Promise<ChannelStateChange>((resolve) => {
    const off = channel.onStateChange((c) => {
      if (c.state === 'closed') {
        off();
        resolve(c);
      }
    });
  });

describe('mode cookie (web)', () => {
  it("ouvre sans ticket ni sous-protocole, par défaut comme en l'annonçant", async () => {
    await setup({ auth: 'cookie' }, () => ({ auth: { mode: 'cookie' } }));
    await channel.open();
    expect(channel.ready).toBe(true);
    expect(simulator.refusals).toEqual([]);
  });
});

describe('mode ticket (natif)', () => {
  it("ouvre avec un ticket, absent de l'adresse, des états et des erreurs", async () => {
    const issued: string[] = [];
    const { trace } = await setup({ auth: 'ticket' }, (s) => ({
      auth: { mode: 'ticket', getTicket: () => issued[issued.push(s.issueTicket()) - 1] },
    }));
    await channel.open();
    expect(channel.ready).toBe(true);
    expect(issued).toHaveLength(1);
    expect(simulator.requestUrls.join()).not.toContain(issued[0]);
    expect(trace.join()).not.toContain(issued[0]);
    expect(JSON.stringify(simulator.received)).not.toContain(issued[0]);
  });

  it('demande un ticket neuf à chaque reconnexion', async () => {
    const issued: string[] = [];
    await setup({ auth: 'ticket' }, (s) => ({
      auth: { mode: 'ticket', getTicket: async () => issued[issued.push(s.issueTicket()) - 1] },
    }));
    await channel.open();
    await simulator.dropConnection();
    await simulator.waitForConnection(2);
    expect(new Set(issued).size).toBe(2);
    expect(simulator.refusals).toEqual([]);
  });

  it.each([
    ['rejoué', 'replayed'],
    ['expiré', 'expired'],
    ['inconnu', 'unknown'],
  ] as const)('un ticket %s est refusé (1008), sans reconnexion', async (_, reason) => {
    let ticket = '';
    await setup({ auth: 'ticket' }, (s) => {
      ticket = reason === 'unknown' ? 'jamais-emis' : s.issueTicket(reason === 'expired' ? { ttlMs: -1 } : {});
      return { auth: { mode: 'ticket', getTicket: () => ticket } };
    });
    if (reason === 'replayed') {
      await channel.open();
      const end = closed();
      await simulator.dropConnection();
      expect(await end).toMatchObject({ reason: 'no-reconnect-code', code: 1008 });
    } else {
      const end = closed();
      await expect(channel.open()).rejects.toThrow('no-reconnect-code');
      expect(await end).toMatchObject({ code: 1008 });
    }
    expect(simulator.refusals).toEqual([reason]);
  });

  it('sans ticket, le serveur qui en exige un refuse', async () => {
    await setup({ auth: 'ticket' }, () => ({ auth: { mode: 'cookie' } }));
    await expect(channel.open()).rejects.toThrow('no-reconnect-code');
    expect(simulator.refusals).toEqual(['missing']);
  });

  it.each([
    [
      "l'obtention échoue",
      () => {
        throw new Error('jeton SECRET-123 refusé');
      },
    ],
    ['le ticket est mal formé', () => 'SECRET-123 avec espaces'],
  ])('si %s : AUTH_FAILED, sans reprendre la cause, puis abandon', async (_, getTicket) => {
    const { trace } = await setup({ auth: 'ticket' }, () => ({ auth: { mode: 'ticket', getTicket } }));
    await expect(channel.open()).rejects.toThrow('max-attempts');
    expect(trace.join()).toContain('AUTH_FAILED');
    expect(trace.join()).not.toContain('SECRET-123');
    expect(simulator.connectionCount).toBe(0);
  });

  it("une obtention qui ne répond pas est interrompue à l'échéance", async () => {
    const signals: AbortSignal[] = [];
    const { trace } = await setup({ auth: 'ticket' }, () => ({
      reconnect: false,
      auth: {
        mode: 'ticket',
        timeoutMs: 20,
        getTicket: ({ signal }) => {
          signals.push(signal);
          return new Promise<string>(() => undefined);
        },
      },
    }));
    await expect(channel.open()).rejects.toThrow('reconnect-disabled');
    expect(signals[0].aborted).toBe(true);
    expect(trace.join()).toContain('AUTH_FAILED');
  });

  it("close() pendant l'obtention l'interrompt et n'ouvre rien", async () => {
    let signal: AbortSignal | undefined;
    const { trace } = await setup({ auth: 'ticket' }, () => ({
      auth: {
        mode: 'ticket',
        getTicket: (context) => {
          signal = context.signal;
          return new Promise<string>(() => undefined);
        },
      },
    }));
    const opening = channel.open().catch((e: Error) => e.message);
    while (!signal) await new Promise((r) => setTimeout(r, 2));
    await channel.close();
    expect(await opening).toContain('closed-by-client');
    expect(signal?.aborted).toBe(true);
    expect(trace.join()).not.toContain('AUTH_FAILED');
    expect(simulator.connectionCount).toBe(0);
  });

  it('un constructeur qui cite ses sous-protocoles ne fait rien fuiter', async () => {
    class Leaky {
      constructor(_url: string, protocols?: string[]) {
        throw new SyntaxError(`invalide : ${protocols?.join()}`);
      }
    }
    const { trace } = await setup({ auth: 'ticket' }, () => ({
      WebSocket: Leaky as unknown as WebSocketConstructorLike,
      reconnect: false,
      auth: { mode: 'ticket', getTicket: () => 'SECRET-456' },
    }));
    await expect(channel.open()).rejects.toThrow();
    expect(trace.join()).not.toContain('SECRET-456');
  });
});
