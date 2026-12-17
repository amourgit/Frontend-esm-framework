import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { fail, throwIfAborted, toResult } from './context.js';
import type { Context } from './context.js';
import { invalid } from './click.js';
import { evaluateObservation } from '../observation/evaluate.js';
import type { GestureOptions, WaitForParams } from './types.js';

const DEFAULT_TIMEOUT = 5_000;
const MAX_TIMEOUT = 120_000;
const POLL_MS = 100;

/** Rend la main au prochain changement de la page, de l'adresse, ou au bout de `ms`. */
function wake(ctx: Context, ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const view = ctx.view as Window & { MutationObserver?: typeof MutationObserver };
    const observer = view.MutationObserver ? new view.MutationObserver(() => done()) : undefined;
    const cleanup = (): void => {
      observer?.disconnect();
      view.removeEventListener('popstate', done);
      view.removeEventListener('hashchange', done);
    };
    function done(): void {
      cleanup();
      resolve();
    }
    observer?.observe(ctx.doc.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    view.addEventListener('popstate', done);
    view.addEventListener('hashchange', done);
    ctx.clock.sleep(ms, signal).then(done, (error) => {
      cleanup();
      reject(error);
    });
  });
}

/** Attend qu'une condition observable soit vraie, au plus `timeoutMs`. Lecture seule : aucune garde. */
export async function waitFor(
  ctx: Context,
  params: WaitForParams,
  options: GestureOptions = {},
): Promise<ActionResult> {
  const started = ctx.clock.now();
  const timeout = params.timeoutMs ?? DEFAULT_TIMEOUT;
  if (!Number.isFinite(timeout) || timeout < 0 || timeout > MAX_TIMEOUT) {
    return invalid(ctx, `timeoutMs : entre 0 et ${MAX_TIMEOUT}`);
  }
  if (!params.condition || typeof params.condition !== 'object' || typeof params.condition.observe !== 'string') {
    return invalid(ctx, 'condition : observation attendue');
  }
  const deps = { resolver: ctx.options.resolver, perception: ctx.options.perception, document: ctx.doc };
  const deadline = started + timeout;
  try {
    for (;;) {
      throwIfAborted(options.signal);
      const outcome = evaluateObservation(params.condition, deps);
      if ('unsupported' in outcome) return toResult(ctx, started, fail('INPUT_INVALID', outcome.unsupported));
      const waited = Math.round(ctx.clock.now() - started);
      if (outcome.ok)
        return toResult(ctx, started, { ok: true, data: { observed: outcome.observed, waitedMs: waited } });
      const remaining = deadline - ctx.clock.now();
      if (remaining <= 0) {
        return toResult(
          ctx,
          started,
          fail('TIMEOUT', 'La condition n’est pas remplie à l’échéance', { observed: outcome.observed }),
        );
      }
      await wake(ctx, Math.min(POLL_MS, remaining), options.signal);
    }
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    return toResult(ctx, started, fail('VERIFICATION_FAILED', 'L’attente a échoué'));
  }
}
