/** F2.7 : reprise par run.sync (trous, doublons, désordre, reconnexion). */
import { afterEach, describe, expect, it } from 'vitest';
import { connect, journalEvent, settle, until } from './__tests__/harness.js';
import { attachChannelModules } from './modules.js';
import { createRunSync } from './run-sync.js';
import type { RunSyncOptions } from './run-sync.js';

let close: (() => Promise<void>) | undefined;
afterEach(async () => close?.());

async function setup(options: Partial<RunSyncOptions> = {}) {
  const bench = await connect();
  close = bench.close;
  const applied: number[] = [];
  const errors: string[] = [];
  const sync = createRunSync({
    onEvent: (e) => applied.push(e.seq),
    onError: (m) => errors.push(m),
    ...options,
  });
  attachChannelModules(bench.channel, [sync]);
  await bench.channel.open();
  const emit = async (...seqs: number[]) => {
    for (const seq of seqs) await bench.simulator.sendRunEvent(journalEvent(seq));
    await settle(bench.simulator, bench.channel);
  };
  const requests = () => bench.simulator.received.filter((m) => m.type === 'run.sync').map((m) => m.payload);
  return { ...bench, sync, applied, errors, emit, requests };
}

describe('run.sync', () => {
  it('remet dans l’ordre, une seule fois, et demande ce qui manque', async () => {
    const { emit, applied, requests } = await setup();
    await emit(1, 1, 4, 3, 4);
    expect(applied).toEqual([1]);
    expect(requests()).toEqual([{ runId: 'r1', afterSeq: 1 }]);
    await emit(2, 1);
    expect(applied).toEqual([1, 2, 3, 4]);
  });

  it('un doublon déjà appliqué ne déclenche aucune demande', async () => {
    const { emit, applied, requests } = await setup();
    await emit(1, 2, 1, 2);
    expect(applied).toEqual([1, 2]);
    expect(requests()).toEqual([]);
  });

  it('un run pris en cours de route demande tout depuis le début', async () => {
    const { emit, applied, requests } = await setup();
    await emit(5);
    expect(applied).toEqual([]);
    expect(requests()).toEqual([{ runId: 'r1', afterSeq: 0 }]);
  });

  it('à la reconnexion, redemande après le dernier seq ; plus rien pour un run terminé', async () => {
    const { simulator, channel, emit, requests } = await setup();
    await emit(1, 2);
    await simulator.dropConnection();
    await simulator.waitFor('run.sync');
    expect(requests()).toEqual([{ runId: 'r1', afterSeq: 2 }]);
    await simulator.sendRunEvent(journalEvent(3, 'r1', 'run.finished'));
    await settle(simulator, channel);
    await simulator.dropConnection();
    await simulator.waitForConnection(3);
    await until(() => channel.ready);
    await settle(simulator, channel);
    expect(requests()).toHaveLength(1);
  });

  it('un instantané avance le curseur et débloque les événements en avance', async () => {
    const snapshots: number[] = [];
    const { simulator, channel, emit, applied, sync } = await setup({ onSnapshot: (s) => snapshots.push(s.lastSeq) });
    await emit(1, 5);
    await simulator.send(
      simulator.envelope('run.snapshot', {
        runId: 'r1',
        state: 'running',
        plan: [],
        lastSeq: 4,
        pendingApproval: null,
      }),
    );
    await settle(simulator, channel);
    expect(snapshots).toEqual([4]);
    expect(applied).toEqual([1, 5]);
    expect(sync.lastSeq('r1')).toBe(5);
  });

  it('insiste un nombre borné de fois, puis signale le trou', async () => {
    const { simulator, channel, emit, errors, requests } = await setup({ retryMs: 10, maxRetries: 2 });
    await emit(2);
    await until(() => errors.join().includes('non comblé'));
    await settle(simulator, channel); // la dernière demande est arrivée au serveur
    expect(requests()).toHaveLength(2);
  });

  it('refuse un run.event mal formé et survit à un abonné défaillant', async () => {
    const seen: number[] = [];
    const { simulator, emit, errors } = await setup({
      onEvent: (e) => {
        seen.push(e.seq);
        throw new Error('abonné');
      },
    });
    await simulator.send(simulator.envelope('run.event', { runId: 'r1' }));
    await emit(1, 2);
    expect(seen).toEqual([1, 2]);
    expect(errors.join()).toContain('refusé');
  });

  it('mêmes événements mélangés au hasard : même résultat', async () => {
    const { emit, applied } = await setup();
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const sent = Array.from({ length: 30 }, (_, i) => i + 1).flatMap((s) => (random() > 0.5 ? [s, s] : [s]));
    await emit(
      ...sent
        .map((s) => [random(), s])
        .sort((a, b) => a[0] - b[0])
        .map((p) => p[1]),
    );
    expect(applied).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });
});
