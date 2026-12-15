/** Banc commun des tests : un canal réel branché sur le simulateur. */
import { WebSocket } from 'ws';
import { createChannelSimulator } from '@egen-civitas/esm-agent-testing';
import type { ChannelSimulator, SimulatorOptions } from '@egen-civitas/esm-agent-testing';
import type { CapabilityDescriptor, Envelope, JournalEvent } from '@egen-civitas/esm-agent-protocol';
import { AgentChannel } from '../agent-channel.js';
import type { AgentChannelOptions, WebSocketConstructorLike } from '../agent-channel.js';

export async function connect(sim: SimulatorOptions = {}, options: Partial<AgentChannelOptions> = {}) {
  const simulator: ChannelSimulator = createChannelSimulator(sim);
  const channel = new AgentChannel({
    url: await simulator.start(),
    WebSocket: WebSocket as unknown as WebSocketConstructorLike,
    session: { clientId: 'tab-1', capabilities: ['agent-runs.v1'] },
    reconnect: { initialDelayMs: 5, maxDelayMs: 10 },
    heartbeat: false,
    ...options,
  });
  const close = async () => {
    await channel.close();
    await simulator.stop();
  };
  return { simulator, channel, close };
}

export function descriptor(id: string, extra: Partial<CapabilityDescriptor> = {}): CapabilityDescriptor {
  return {
    id,
    title: id,
    description: id,
    plane: 'interface',
    parameters: { type: 'object' },
    riskClass: 'read',
    idempotent: true,
    supportsDryRun: false,
    timeoutMs: 1000,
    owner: 'test',
    version: '1.0.0',
    ...extra,
  };
}

export function journalEvent(seq: number, runId = 'r1', type = 'comment'): JournalEvent {
  return {
    eventId: `e${seq}`,
    runId,
    seq,
    ts: '2026-12-14T10:00:00Z',
    type,
    actor: { kind: 'agent', id: 'planner' },
    data: {},
    prevHash: '0',
    hash: 'h',
    schemaVersion: 1,
  };
}

export const payloadOf = <T>(message: Envelope<unknown>): T => message.payload as T;
export const pause = (ms = 30) => new Promise((resolve) => setTimeout(resolve, ms));

/** Attend qu'une condition soit vraie : aucun test ne dépend d'une durée devinée. */
export async function until(condition: () => boolean, timeoutMs = 4000): Promise<void> {
  const end = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > end) throw new Error('condition jamais vraie');
    await pause(2);
  }
}

let barrier = 0;

/**
 * Barrière : les messages étant ordonnés, quand elle a fait l'aller-retour, tout ce qui a été
 * envoyé avant elle a été reçu, dans les deux sens.
 */
export async function settle(simulator: ChannelSimulator, channel: AgentChannel): Promise<void> {
  const id = `barrier-${++barrier}`;
  const off = channel.onMessage((m) => {
    if (m.type === 'test.barrier' && m.id === id) {
      channel.send({ v: 1, id: `${id}-ack`, type: 'test.ack', ts: 0, payload: {} });
    }
  });
  await simulator.send(simulator.envelope('test.barrier', {}, { id }));
  await simulator.waitFor((m) => m.id === `${id}-ack`);
  off();
}
