/**
 * Contexte commun des actionneurs : acquisition de la cible (attente de stabilité, défilement),
 * garde, présentation, résultat. Un geste ne touche **jamais** un élément qu'il n'a pas obtenu par
 * le résolveur de cibles.
 */
import { ERROR_CODES } from '@egen-civitas/esm-agent-protocol';
import type { ActionResult, ErrorCode, Target } from '@egen-civitas/esm-agent-protocol';
import { createEventKit, NO_MODIFIERS } from './engine-events.js';
import type { EventKit, Modifiers } from './engine-events.js';
import type { ActionGuard, Clock, FileSource, GestureKind, GuardRequest, Presenter, ScreenObserver } from './ports.js';
import type { Perception } from '../perception/perception.js';
import type { TargetFailure, TargetResolver } from '../targets/resolver.js';

export interface ActuatorOptions {
  resolver: TargetResolver;
  perception: Perception;
  /** Obligatoire : sans garde locale, aucun geste ne part. */
  guard: ActionGuard;
  document?: Document;
  observer?: ScreenObserver;
  presenter?: Presenter;
  files?: FileSource;
  clock?: Clock;
  /** Combien de temps attendre une cible qui n'est pas (encore) actionnable. 3 000 ms. */
  waitForTargetMs?: number;
  /** Pause entre deux caractères saisis. 0 par défaut ; la présentation visible peut l'augmenter. */
  typeDelayMs?: number;
}

/** Issue d'un geste, avant mise en forme en `ActionResult`. */
export type Outcome =
  | { ok: true; data?: Record<string, unknown> }
  | { ok: false; code: ErrorCode; message: string; data?: Record<string, unknown> };

export interface PointerState {
  x: number;
  y: number;
  over?: Element;
}

export interface Context {
  doc: Document;
  view: Window;
  kit: EventKit;
  clock: Clock;
  options: ActuatorOptions;
  pointer: PointerState;
  modifiers: Modifiers;
  /** Champ saisi dont le `change` n'a pas encore été émis (il l'est quand le focus s'en va). */
  pendingChange?: Element;
}

export const defaultClock = (view: Window): Clock => ({
  now: () => view.performance?.now() ?? Date.now(),
  sleep: (ms, signal) =>
    new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(abortError());
      const timer = setTimeout(resolve, ms);
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(abortError());
      });
    }),
  nextFrame: () =>
    new Promise((resolve) =>
      typeof view.requestAnimationFrame === 'function'
        ? view.requestAnimationFrame(() => resolve())
        : setTimeout(resolve, 16),
    ),
});

export function abortError(): Error {
  const error = new Error('Geste interrompu');
  error.name = 'AbortError';
  return error;
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

export function createContext(options: ActuatorOptions): Context {
  const doc = options.document ?? globalThis.document;
  const view = doc.defaultView as Window;
  return {
    doc,
    view,
    kit: createEventKit(view),
    clock: options.clock ?? defaultClock(view),
    options,
    pointer: { x: 0, y: 0 },
    modifiers: { ...NO_MODIFIERS },
  };
}

export function toResult(ctx: Context, started: number, outcome: Outcome): ActionResult {
  const durationMs = Math.max(0, Math.round(ctx.clock.now() - started));
  if (outcome.ok) return { ok: true, ...(outcome.data ? { data: outcome.data } : {}), durationMs };
  return {
    ok: false,
    error: { code: outcome.code, message: outcome.message, retryable: ERROR_CODES[outcome.code].retryable === 'yes' },
    ...(outcome.data ? { data: outcome.data } : {}),
    durationMs,
  };
}

export const fail = (code: ErrorCode, message: string, data?: Record<string, unknown>): Outcome => ({
  ok: false,
  code,
  message,
  ...(data ? { data } : {}),
});

/** Explication d'un échec de résolution, au format d'un résultat d'action. */
export function targetFailure(failure: TargetFailure): Outcome {
  const { reason, coveredBy, candidates, totalCandidates, snapshotId, suggestions } = failure;
  const data = { reason, coveredBy, candidates, totalCandidates, snapshotId, suggestions };
  const kept = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
  return fail(failure.code, failure.message, Object.keys(kept).length ? kept : undefined);
}

export const settle = async (ctx: Context, signal?: AbortSignal): Promise<void> => {
  if (ctx.options.observer) await ctx.options.observer.settle({ signal });
  else {
    await ctx.clock.nextFrame();
    await ctx.clock.nextFrame();
  }
  throwIfAborted(signal);
};

const WAITABLE_REASONS = new Set(['hidden', 'disabled', 'covered']);

function waitable(failure: TargetFailure): boolean {
  if (failure.code === 'TARGET_NOT_FOUND') return true;
  return failure.code === 'NOT_INTERACTABLE' && failure.reason !== undefined && WAITABLE_REASONS.has(failure.reason);
}

export type Acquired = { ok: true; element: Element } | { ok: false; outcome: Outcome };

/**
 * Obtient l'élément **actionnable** d'une cible : attend que l'écran soit stable, puis réessaie
 * tant que la cible peut encore apparaître ou se libérer, jusqu'à `waitForTargetMs`. Les erreurs
 * qui demandent une décision de l'agent (ambiguïté, référence périmée, cible invalide) ne se
 * réessaient pas.
 */
export async function acquire(
  ctx: Context,
  target: Target,
  signal?: AbortSignal,
  scope?: Element,
  locateOnly = false,
): Promise<Acquired> {
  const deadline = ctx.clock.now() + (ctx.options.waitForTargetMs ?? 3000);
  await settle(ctx, signal);
  for (;;) {
    throwIfAborted(signal);
    const found = locateOnly
      ? ctx.options.resolver.locate(target, scope ? { scope } : {})
      : ctx.options.resolver.resolve(target, scope ? { scope } : {});
    if (found.ok) {
      if (locateOnly || !found.needsScroll) return { ok: true, element: found.element };
      (found.element as HTMLElement).scrollIntoView?.({ block: 'center', inline: 'center' });
      await settle(ctx, signal);
      const again = ctx.options.resolver.check(found.element);
      if (again.ok) return { ok: true, element: found.element };
      return {
        ok: false,
        outcome: fail('NOT_INTERACTABLE', 'L’élément n’est pas actionnable après défilement', {
          reason: again.reason,
          coveredBy: again.coveredBy,
        }),
      };
    }
    const remaining = deadline - ctx.clock.now();
    if (!waitable(found) || remaining <= 0) return { ok: false, outcome: targetFailure(found) };
    await ctx.clock.sleep(Math.min(100, remaining), signal);
  }
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const rectOf = (element: Element): Rect => {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
};

export const centerOf = (element: Element): { x: number; y: number } => {
  const rect = rectOf(element);
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
};

/**
 * Déroulé commun d'un geste sur une cible : obtenir, faire juger par la garde, présenter, émettre
 * le `change` en attente d'un champ qu'on quitte, exécuter, laisser l'écran se stabiliser.
 */
export async function perform(
  ctx: Context,
  kind: GestureKind,
  target: Target,
  signal: AbortSignal | undefined,
  extras: Omit<GuardRequest, 'kind' | 'element'>,
  run: (element: Element) => Promise<Outcome> | Outcome,
): Promise<ActionResult> {
  const started = ctx.clock.now();
  try {
    const got = await acquire(ctx, target, signal);
    if (!got.ok) return toResult(ctx, started, got.outcome);
    const refusal = ctx.options.guard.check({ kind, element: got.element, ...extras });
    if (refusal) return toResult(ctx, started, fail(refusal.code, refusal.message));
    await present(ctx, kind, got.element, signal);
    commitPendingChange(ctx, got.element);
    const outcome = await run(got.element);
    await settle(ctx, signal);
    return toResult(ctx, started, outcome);
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    // Le détail d'une exception reste dans la page : il peut contenir des données de l'écran.
    return toResult(ctx, started, fail('VERIFICATION_FAILED', 'Le geste a échoué'));
  }
}

export async function present(ctx: Context, kind: GestureKind, element: Element, signal?: AbortSignal): Promise<void> {
  await ctx.options.presenter?.beforeGesture({ kind, element, rect: rectOf(element) });
  throwIfAborted(signal);
}

/** Émet le `change` d'un champ saisi quand on passe à autre chose, comme le ferait le navigateur. */
export function commitPendingChange(ctx: Context, next?: Element): void {
  const pending = ctx.pendingChange;
  if (!pending || pending === next) return;
  ctx.pendingChange = undefined;
  if (pending.isConnected) ctx.kit.plain('change', pending, { cancelable: false });
}
