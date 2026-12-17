/**
 * Glisser-déposer. Deux mécanismes existent dans les pages : le **glisser natif** (`draggable`,
 * événements `dragstart`…`drop`, qui ne déposent que si la zone accepte) et le glisser **au
 * pointeur** (bibliothèques qui suivent `pointermove`). On joue celui que l'élément déclare.
 */
import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { acquire, centerOf, commitPendingChange, fail, present, settle, throwIfAborted, toResult } from './context.js';
import type { Context, Outcome } from './context.js';
import { hoverOn } from './pointer.js';
import type { DragParams, GestureOptions } from './types.js';

const STEPS = 8;

const pointInit = (ctx: Context, x: number, y: number, extra: Record<string, unknown> = {}) => ({
  clientX: x,
  clientY: y,
  screenX: x,
  screenY: y,
  ...ctx.modifiers,
  ...extra,
});

async function dragWithPointer(ctx: Context, from: Element, to: Element, signal?: AbortSignal): Promise<Outcome> {
  const start = centerOf(from);
  const end = centerOf(to);
  hoverOn(ctx, from, start);
  const down = pointInit(ctx, start.x, start.y, { button: 0, buttons: 1, detail: 1 });
  ctx.kit.pointer('pointerdown', from, down);
  ctx.kit.mouse('mousedown', from, down);
  for (let step = 1; step <= STEPS; step++) {
    throwIfAborted(signal);
    const at = { x: start.x + ((end.x - start.x) * step) / STEPS, y: start.y + ((end.y - start.y) * step) / STEPS };
    hoverOn(ctx, step <= STEPS / 2 ? from : to, at);
    await ctx.clock.nextFrame();
  }
  const up = pointInit(ctx, end.x, end.y, { button: 0, buttons: 0, detail: 1 });
  ctx.kit.pointer('pointerup', to, up);
  ctx.kit.mouse('mouseup', to, up);
  return { ok: true, data: { mode: 'pointer' } };
}

function dragNatively(ctx: Context, from: Element, to: Element): Outcome {
  const Transfer = (ctx.view as unknown as { DataTransfer?: new () => DataTransfer }).DataTransfer;
  const dataTransfer = Transfer ? new Transfer() : undefined;
  const start = centerOf(from);
  const end = centerOf(to);
  hoverOn(ctx, from, start);
  const down = pointInit(ctx, start.x, start.y, { button: 0, buttons: 1, detail: 1 });
  ctx.kit.pointer('pointerdown', from, down);
  ctx.kit.mouse('mousedown', from, down);
  const init = (x: number, y: number, extra: Record<string, unknown> = {}) =>
    pointInit(ctx, x, y, { dataTransfer, ...extra });

  if (!ctx.kit.drag('dragstart', from, init(start.x, start.y))) {
    return fail('NOT_INTERACTABLE', 'La page a refusé de démarrer le glisser', { reason: 'drag-refused' });
  }
  ctx.kit.drag('drag', from, init(start.x, start.y));
  ctx.kit.drag('dragenter', to, init(end.x, end.y, { relatedTarget: from }));
  // Une zone accepte le dépôt en annulant `dragover`.
  const accepted = !ctx.kit.drag('dragover', to, init(end.x, end.y));
  if (accepted) ctx.kit.drag('drop', to, init(end.x, end.y));
  else ctx.kit.drag('dragleave', to, init(end.x, end.y));
  ctx.kit.drag('dragend', from, init(end.x, end.y));
  const up = pointInit(ctx, end.x, end.y, { button: 0, buttons: 0, detail: 1 });
  ctx.kit.pointer('pointerup', to, up);
  ctx.kit.mouse('mouseup', to, up);
  return accepted
    ? { ok: true, data: { mode: 'native', dropped: true } }
    : fail('NOT_INTERACTABLE', 'La zone n’accepte pas ce dépôt', { reason: 'drop-refused' });
}

export async function drag(ctx: Context, params: DragParams, options: GestureOptions = {}): Promise<ActionResult> {
  const started = ctx.clock.now();
  try {
    const from = await acquire(ctx, params.from, options.signal);
    if (!from.ok) return toResult(ctx, started, from.outcome);
    const to = await acquire(ctx, params.to, options.signal);
    if (!to.ok) return toResult(ctx, started, to.outcome);
    const refusal = ctx.options.guard.check({ kind: 'drag', element: from.element, to: to.element });
    if (refusal) return toResult(ctx, started, fail(refusal.code, refusal.message));
    await present(ctx, 'drag', from.element, options.signal);
    commitPendingChange(ctx, from.element);
    const native =
      from.element.getAttribute('draggable') === 'true' || (from.element as HTMLElement).draggable === true;
    const outcome = native
      ? dragNatively(ctx, from.element, to.element)
      : await dragWithPointer(ctx, from.element, to.element, options.signal);
    await settle(ctx, options.signal);
    return toResult(ctx, started, outcome);
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    return toResult(ctx, started, fail('VERIFICATION_FAILED', 'Le geste a échoué'));
  }
}
