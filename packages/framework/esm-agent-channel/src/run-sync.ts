/**
 * Reprise des runs (étape F2.7). Le module mémorise le dernier `seq` remis par run, ignore les
 * doublons, retient les événements en avance et demande `run.sync` devant un trou et à chaque
 * reconnexion. Les événements sont remis **dans l'ordre, une seule fois**. `seq` commence à 1 et se
 * suit sans saut.
 */
import { validateRunEvent } from '@egen-civitas/esm-agent-protocol';
import type { Envelope, RunEventPayload, RunSnapshotPayload, RunState } from '@egen-civitas/esm-agent-protocol';
import { defineChannelModule, moduleEnvelope } from './modules.js';
import type { ChannelModule, ChannelPort } from './modules.js';

export interface RunSyncOptions {
  onEvent: (event: RunEventPayload) => void;
  onSnapshot?: (snapshot: RunSnapshotPayload) => void;
  onError?: (message: string) => void;
  /** Délai avant de redemander un trou non comblé (ms). Par défaut 5 000. */
  retryMs?: number;
  /** Nombre de demandes pour un même trou. Par défaut 3. */
  maxRetries?: number;
  /** Événements en avance retenus par run. Par défaut 1 000. */
  maxBuffered?: number;
  /** Runs suivis. Au-delà, les plus anciens (terminés d'abord) sont oubliés. Par défaut 100. */
  maxRuns?: number;
}

export interface RunSync extends ChannelModule {
  /** Dernier `seq` remis pour ce run (0 si inconnu). */
  lastSeq(runId: string): number;
  forget(runId: string): void;
}

const TERMINAL_STATES: readonly RunState[] = ['succeeded', 'partially_succeeded', 'failed', 'cancelled'];

interface Tracked {
  last: number;
  ahead: Map<number, RunEventPayload>;
  finished: boolean;
  retries: number;
  timer?: ReturnType<typeof setTimeout>;
}

export function createRunSync(options: RunSyncOptions): RunSync {
  const { onEvent, onSnapshot, onError } = options;
  const retryMs = options.retryMs ?? 5_000;
  const maxRetries = options.maxRetries ?? 3;
  const maxBuffered = options.maxBuffered ?? 1_000;
  const maxRuns = options.maxRuns ?? 100;
  const runs = new Map<string, Tracked>();

  const stop = (run: Tracked): void => {
    clearTimeout(run.timer);
    run.timer = undefined;
  };

  function forget(runId: string): void {
    const run = runs.get(runId);
    if (run) stop(run);
    runs.delete(runId);
  }

  function track(runId: string): Tracked {
    let run = runs.get(runId);
    if (run) return run;
    if (runs.size >= maxRuns) {
      const victim = [...runs].find(([, r]) => r.finished) ?? [...runs][0];
      forget(victim[0]);
    }
    run = { last: 0, ahead: new Map(), finished: false, retries: 0 };
    runs.set(runId, run);
    return run;
  }

  const safely = (action: () => void): void => {
    try {
      action();
    } catch (error) {
      onError?.(`abonné en échec : ${error instanceof Error ? error.message : 'erreur'}`);
    }
  };

  function request(channel: ChannelPort, runId: string, run: Tracked): void {
    stop(run);
    if (!channel.ready) return; // la prochaine session redemandera
    if (channel.currentSession && !channel.hasCapability('agent-runs.v1')) return;
    try {
      channel.send(moduleEnvelope('run.sync', { runId, afterSeq: run.last }));
    } catch (error) {
      onError?.(`run.sync non envoyé : ${error instanceof Error ? error.message : 'erreur'}`);
      return;
    }
    run.retries++;
    run.timer = setTimeout(() => {
      run.timer = undefined;
      if (!run.ahead.size) return;
      if (run.retries < maxRetries) request(channel, runId, run);
      else onError?.(`run ${runId} : trou après ${run.last} non comblé`);
    }, retryMs);
  }

  /** Remet tout ce qui se suit, puis demande ce qui manque. */
  function drain(channel: ChannelPort, runId: string, run: Tracked): void {
    for (let next = run.ahead.get(run.last + 1); next; next = run.ahead.get(run.last + 1)) {
      run.ahead.delete(next.seq);
      run.last = next.seq;
      run.retries = 0;
      if (next.event.type === 'run.finished') run.finished = true;
      const event = next;
      safely(() => onEvent(event));
    }
    if (!run.ahead.size) stop(run);
    else if (!run.timer && run.retries < maxRetries) request(channel, runId, run);
  }

  function receiveEvent(channel: ChannelPort, message: Envelope<unknown>): void {
    const invalid = validateRunEvent(message);
    if (invalid !== null) return onError?.(`run.event refusé : ${invalid}`);
    const event = message.payload as RunEventPayload;
    const run = track(event.runId);
    if (event.seq <= run.last || run.ahead.has(event.seq)) return; // doublon
    run.ahead.set(event.seq, event);
    // Mémoire bornée : le plus lointain est abandonné, `run.sync` le redonnera.
    if (run.ahead.size > maxBuffered) run.ahead.delete(Math.max(...run.ahead.keys()));
    drain(channel, event.runId, run);
  }

  function receiveSnapshot(channel: ChannelPort, message: Envelope<unknown>): void {
    const snapshot = message.payload as Partial<RunSnapshotPayload> | undefined;
    if (typeof snapshot?.runId !== 'string' || !Number.isSafeInteger(snapshot.lastSeq)) {
      return onError?.('run.snapshot refusé : runId et lastSeq exigés');
    }
    const run = track(snapshot.runId);
    if ((snapshot.lastSeq as number) < run.last) return; // instantané en retard
    run.last = snapshot.lastSeq as number;
    run.retries = 0;
    stop(run);
    for (const seq of run.ahead.keys()) if (seq <= run.last) run.ahead.delete(seq);
    run.finished = TERMINAL_STATES.includes(snapshot.state as RunState);
    safely(() => onSnapshot?.(snapshot as RunSnapshotPayload));
    drain(channel, snapshot.runId, run);
  }

  return {
    name: 'run-sync',
    lastSeq: (runId) => runs.get(runId)?.last ?? 0,
    forget,
    attach(channel) {
      const resume = (): void => {
        for (const [runId, run] of runs) {
          if (run.finished) continue;
          run.retries = 0;
          request(channel, runId, run);
        }
      };
      const detachers = [
        channel.onMessage((message) => {
          if (message.type === 'run.event') receiveEvent(channel, message);
          else if (message.type === 'run.snapshot') receiveSnapshot(channel, message);
        }),
        channel.onSession(resume),
        channel.onStateChange(({ state }) => {
          if (state !== 'open') for (const run of runs.values()) stop(run);
          else if (channel.ready) resume(); // sans négociation de session
        }),
      ];
      return () => {
        for (const detach of detachers) detach();
        for (const run of runs.values()) stop(run);
      };
    },
  };
}
