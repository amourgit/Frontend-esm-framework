/**
 * Observateur (étape F3.4, architecture §13.7) : il sait **quand l'écran est stable** et **quand
 * l'utilisateur reprend la main**.
 *
 * Stabilité : plus aucun changement de l'arbre de la page (arbres d'ombre compris) pendant
 * `quietMs`, aucun `aria-busy="true"` ni `data-agent-busy` visible, aucune animation finie en
 * cours, aucune sonde d'activité de l'application qui réponde « occupé » ; au plus
 * `stabilizeTimeoutMs`, jamais de boucle sans borne. À l'échéance il rend la main en le disant.
 *
 * Intervention : un événement **de confiance** (le navigateur ne marque ainsi que les gestes réels)
 * de pointeur, de clavier, de molette ou de toucher, pendant une action, interrompt cette action.
 * Les événements du moteur n'en déclenchent jamais : ils ne sont pas de confiance et sont marqués.
 * Le défilement n'est pas observé par ses événements `scroll` (le navigateur en produit aussi en
 * réaction aux gestes du moteur, à la mise en page et à l'ancrage) mais par ses causes : molette,
 * toucher, touches.
 */
import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { ERROR_CODES } from '@egen-civitas/esm-agent-protocol';
import { defaultClock, throwIfAborted } from '../actuators/context.js';
import { isEngineEvent } from '../actuators/engine-events.js';
import type { Clock, ScreenObserver } from '../actuators/ports.js';
import { hidesBranch } from '../perception/dom.js';
import { lockInput } from './veil.js';
import type { InputLock } from './veil.js';

export type InterventionKind = 'pointer' | 'keyboard' | 'wheel' | 'touch';

/** Ce que l'on sait d'une reprise en main : jamais la touche ni la cible (confidentialité). */
export interface UserIntervention {
  kind: InterventionKind;
  /** Instant, en millisecondes de l'horloge de l'observateur. */
  at: number;
}

export type BusyReason = 'mutations' | 'aria-busy' | 'data-agent-busy' | 'probe' | 'animation';

export interface StabilityReport {
  stable: boolean;
  waitedMs: number;
  /** Ce qui empêchait la stabilité, si elle n'est pas atteinte. */
  reason?: BusyReason;
}

export type GuardOutcome<T> =
  | { interrupted: false; value: T }
  /** `value` est présent si l'action est allée au bout malgré l'intervention : elle a bien été faite. */
  | { interrupted: true; intervention: UserIntervention; value?: T };

export interface ObserverOptions {
  document?: Document;
  clock?: Clock;
  /** Durée sans changement qui vaut stabilité. 100 ms. */
  quietMs?: number;
  /** Attente maximale de la stabilité. 2 000 ms. */
  stabilizeTimeoutMs?: number;
  /** Intervalle de contrôle pendant l'attente. 25 ms. */
  pollMs?: number;
  /** Changements ignorés (affichage du moteur, zones qui bougent toujours : horloge, flux). */
  ignoreSelector?: string;
  /** Zones où un geste de l'utilisateur n'est pas une reprise en main (commandes de l'agent). */
  controlsSelector?: string;
  /** Sondes d'activité de l'application (requêtes en cours…) : `true` = occupé. */
  busyProbes?: Array<() => boolean>;
  /** Attendre la fin des animations finies. Vrai par défaut. */
  waitForAnimations?: boolean;
  /** Voile qui capte les pointeurs pendant une action. Faux par défaut. */
  inputLock?: boolean | { zIndex?: number };
}

export interface Observer extends ScreenObserver {
  /** Commence à suivre les changements et les gestes de l'utilisateur. Idempotent. */
  start(): void;
  stop(): void;
  settle(options?: { signal?: AbortSignal }): Promise<void>;
  waitUntilStable(options?: { signal?: AbortSignal; quietMs?: number; timeoutMs?: number }): Promise<StabilityReport>;
  lastReport(): StabilityReport | undefined;
  /** Exécute une action en surveillant l'utilisateur ; une reprise en main la coupe (`AbortSignal`). */
  guard<T>(run: (signal: AbortSignal) => Promise<T>, options?: { signal?: AbortSignal }): Promise<GuardOutcome<T>>;
  onIntervention(listener: (intervention: UserIntervention) => void): () => void;
  /** Dernier geste réel de l'utilisateur, même hors action. */
  lastUserActivityAt(): number | undefined;
  /** L'utilisateur a agi depuis la dernière lecture : relire l'écran avant de continuer. */
  needsRefresh(): boolean;
  acknowledgeRefresh(): void;
}

const USER_EVENTS: Record<string, InterventionKind> = {
  pointerdown: 'pointer',
  mousedown: 'pointer',
  click: 'pointer',
  touchstart: 'touch',
  touchmove: 'touch',
  wheel: 'wheel',
  keydown: 'keyboard',
  compositionstart: 'keyboard',
};

const MAX_SHADOW_WALK = 5_000;

const abortError = (): Error => Object.assign(new Error('Geste interrompu'), { name: 'AbortError' });

export function createObserver(options: ObserverOptions = {}): Observer {
  const doc = options.document ?? globalThis.document;
  const view = doc.defaultView as Window & typeof globalThis;
  const clock = options.clock ?? defaultClock(view);
  const quietMs = options.quietMs ?? 100;
  const timeoutMs = options.stabilizeTimeoutMs ?? 2_000;
  const pollMs = options.pollMs ?? 25;
  const ignoreSelector = options.ignoreSelector ?? '[data-agent-overlay], [data-agent-volatile]';
  const controlsSelector = options.controlsSelector ?? '[data-agent-overlay], [data-agent-controls]';
  const probes = options.busyProbes ?? [];
  const watchAnimations = options.waitForAnimations ?? true;

  let watchers = 0;
  let mutations: MutationObserver | undefined;
  const watchedRoots = new Set<Node>();
  let lastChange = clock.now();
  let lastActivity: number | undefined;
  let acknowledged = -1;
  let report: StabilityReport | undefined;
  const listeners = new Set<(intervention: UserIntervention) => void>();
  interface Active {
    controller: AbortController;
    intervention?: UserIntervention;
  }
  const guards = new Set<Active>();

  // ----- changements de la page -------------------------------------------------------------

  const matchesIgnored = (node: Node): boolean => {
    for (
      let current: Node | null = node;
      current;
      current = current.parentNode ?? (current as ShadowRoot).host ?? null
    ) {
      if (current.nodeType === 1 && (current as Element).matches(ignoreSelector)) return true;
    }
    return false;
  };

  const isIgnoredRecord = (record: MutationRecord): boolean => {
    if (matchesIgnored(record.target)) return true;
    if (record.type !== 'childList') return false;
    const nodes = [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)];
    return nodes.length > 0 && nodes.every((node) => node.nodeType === 1 && (node as Element).matches(ignoreSelector));
  };

  /** Un `MutationObserver` ne voit pas dans un arbre d'ombre : on y accroche le même. */
  function watchShadowRoots(start: Node): void {
    let visited = 0;
    const visit = (node: Node): void => {
      if (++visited > MAX_SHADOW_WALK || node.nodeType !== 1) return;
      const element = node as Element;
      const shadow = (element as Element & { shadowRoot: ShadowRoot | null }).shadowRoot;
      if (shadow && !watchedRoots.has(shadow)) {
        watchedRoots.add(shadow);
        observeRoot(shadow);
        Array.from(shadow.children).forEach(visit);
      }
      Array.from(element.children).forEach(visit);
    };
    visit(start);
  }

  function observeRoot(root: Node): void {
    mutations?.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
  }

  function startMutations(): void {
    if (mutations) return;
    lastChange = clock.now();
    mutations = new view.MutationObserver((records) => {
      let changed = false;
      for (const record of records) {
        if (isIgnoredRecord(record)) continue;
        changed = true;
        record.addedNodes.forEach(watchShadowRoots);
      }
      if (changed) lastChange = clock.now();
    });
    watchedRoots.add(doc);
    observeRoot(doc.documentElement);
    watchShadowRoots(doc.documentElement);
  }

  function stopMutations(): void {
    mutations?.disconnect();
    mutations = undefined;
    watchedRoots.clear();
  }

  // ----- gestes de l'utilisateur ------------------------------------------------------------

  function onUserEvent(event: Event): void {
    const kind = USER_EVENTS[event.type];
    // Seuls les gestes réels comptent : le moteur n'en produit pas, et marque ceux qu'il fabrique.
    if (!kind || !event.isTrusted || isEngineEvent(event)) return;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [event.target as Node];
    if (path.some((node) => node && (node as Element).nodeType === 1 && (node as Element).matches(controlsSelector)))
      return;
    const at = clock.now();
    lastActivity = at;
    let first: UserIntervention | undefined;
    for (const active of guards) {
      if (active.intervention) continue;
      first ??= { kind, at };
      active.intervention = first;
      active.controller.abort();
    }
    if (first) for (const listener of [...listeners]) listener(first);
  }

  const eventTypes = Object.keys(USER_EVENTS);
  let listening = false;
  function startListening(): void {
    if (listening) return;
    listening = true;
    for (const type of eventTypes) view.addEventListener(type, onUserEvent, { capture: true, passive: true });
  }
  function stopListening(): void {
    if (!listening) return;
    listening = false;
    for (const type of eventTypes) view.removeEventListener(type, onUserEvent, { capture: true });
  }

  function start(): void {
    watchers++;
    startMutations();
    startListening();
  }

  function stop(): void {
    watchers = Math.max(0, watchers - 1);
    if (watchers > 0) return;
    stopMutations();
    stopListening();
  }

  // ----- stabilité --------------------------------------------------------------------------

  const roots = (): Array<Document | ShadowRoot> =>
    [doc, ...Array.from(watchedRoots).filter((r) => r !== doc)] as Array<Document | ShadowRoot>;

  const shown = (element: Element): boolean => {
    if (matchesIgnored(element)) return false;
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (hidesBranch(node, view)) return false;
    }
    return true;
  };

  function busyReason(): BusyReason | undefined {
    for (const root of roots()) {
      for (const element of Array.from(root.querySelectorAll('[aria-busy="true"], [data-agent-busy]'))) {
        const marked = element.getAttribute('data-agent-busy');
        const reason: BusyReason = element.getAttribute('aria-busy') === 'true' ? 'aria-busy' : 'data-agent-busy';
        if (reason === 'data-agent-busy' && (marked === 'false' || element.getAttribute('aria-busy') === 'false'))
          continue;
        if (shown(element)) return reason;
      }
    }
    if (probes.some((probe) => probe())) return 'probe';
    if (watchAnimations && typeof doc.getAnimations === 'function') {
      const running = doc.getAnimations().some((animation) => {
        if (animation.playState !== 'running') return false;
        const end = animation.effect?.getComputedTiming().endTime;
        if (end === Infinity) return false; // un indicateur qui tourne sans fin n'est pas du chargement
        const target = (animation.effect as KeyframeEffect | null)?.target;
        return !target || !matchesIgnored(target);
      });
      if (running) return 'animation';
    }
    return undefined;
  }

  async function waitUntilStable(
    settings: { signal?: AbortSignal; quietMs?: number; timeoutMs?: number } = {},
  ): Promise<StabilityReport> {
    const quiet = settings.quietMs ?? quietMs;
    const started = clock.now();
    const deadline = started + (settings.timeoutMs ?? timeoutMs);
    start(); // sans suivi en cours, `lastChange` part de maintenant (voir `startMutations`)
    try {
      let reason: BusyReason | undefined = 'mutations';
      for (;;) {
        throwIfAborted(settings.signal);
        const now = clock.now();
        reason = now - lastChange < quiet ? 'mutations' : busyReason();
        if (!reason) {
          // Une image de plus : un changement différé au prochain affichage compte aussi.
          const seen = lastChange;
          await clock.nextFrame();
          if (lastChange === seen && !busyReason()) {
            return (report = { stable: true, waitedMs: Math.round(clock.now() - started) });
          }
          continue;
        }
        const remaining = deadline - now;
        if (remaining <= 0) return (report = { stable: false, waitedMs: Math.round(now - started), reason });
        await clock.sleep(Math.min(pollMs, remaining), settings.signal);
      }
    } finally {
      stop();
    }
  }

  // ----- actions surveillées ----------------------------------------------------------------

  async function guard<T>(
    run: (signal: AbortSignal) => Promise<T>,
    settings: { signal?: AbortSignal } = {},
  ): Promise<GuardOutcome<T>> {
    const active: Active = { controller: new AbortController() };
    const outer = settings.signal;
    const relay = (): void => active.controller.abort();
    if (outer?.aborted) throw abortError();
    outer?.addEventListener('abort', relay);
    start();
    guards.add(active);
    const lock: InputLock | undefined = options.inputLock
      ? lockInput(doc, typeof options.inputLock === 'object' ? options.inputLock.zIndex : undefined)
      : undefined;
    try {
      const value = await run(active.controller.signal);
      return active.intervention
        ? { interrupted: true, intervention: active.intervention, value }
        : { interrupted: false, value };
    } catch (error) {
      if (active.intervention && (error as Error)?.name === 'AbortError') {
        return { interrupted: true, intervention: active.intervention };
      }
      throw error;
    } finally {
      lock?.release();
      guards.delete(active);
      outer?.removeEventListener('abort', relay);
      stop();
    }
  }

  return {
    start,
    stop,
    waitUntilStable,
    settle: async (settings) => {
      await waitUntilStable(settings);
    },
    lastReport: () => report,
    guard,
    onIntervention(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    lastUserActivityAt: () => lastActivity,
    needsRefresh: () => lastActivity !== undefined && lastActivity > acknowledged,
    acknowledgeRefresh() {
      acknowledged = clock.now();
    },
  };
}

/** Résultat d'une action interrompue par l'utilisateur. */
export function interruptionResult(intervention: UserIntervention, durationMs: number): ActionResult {
  return {
    ok: false,
    error: {
      code: 'USER_INTERRUPTED',
      message: 'L’utilisateur a repris la main.',
      retryable: (ERROR_CODES.USER_INTERRUPTED.retryable as string) === 'yes', // « après reprise » : pas d'automatisme
    },
    data: { kind: intervention.kind },
    durationMs,
  };
}
