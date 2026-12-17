import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { acquire, fail, settle, toResult } from './context.js';
import type { Context } from './context.js';
import { invalid } from './click.js';
import { ancestry } from './pointer.js';
import type { GestureOptions, ScrollParams } from './types.js';

const DIRECTIONS = ['up', 'down', 'left', 'right'];
const SHARE = 0.8;

const canScroll = (element: Element, view: Window, vertical: boolean): boolean => {
  const style = view.getComputedStyle(element);
  const overflow = vertical ? style.overflowY : style.overflowX;
  if (overflow !== 'auto' && overflow !== 'scroll') return false;
  return vertical ? element.scrollHeight > element.clientHeight : element.scrollWidth > element.clientWidth;
};

/** La zone qui défile : celle de l'élément survolé ou ayant le focus, sinon la page. */
function containerFor(ctx: Context, vertical: boolean): Element {
  const origin = ctx.pointer.over ?? (ctx.doc.activeElement !== ctx.doc.body ? ctx.doc.activeElement : null);
  const found = origin && ancestry(origin).find((el) => canScroll(el, ctx.view, vertical));
  return found ?? ctx.doc.scrollingElement ?? ctx.doc.documentElement;
}

export async function scroll(ctx: Context, params: ScrollParams, options: GestureOptions = {}): Promise<ActionResult> {
  const started = ctx.clock.now();
  const hasDirection = params.direction !== undefined;
  if (hasDirection === (params.toTarget !== undefined))
    return invalid(ctx, 'Donner soit « direction », soit « toTarget »');
  if (hasDirection && !DIRECTIONS.includes(params.direction as string))
    return invalid(ctx, 'direction : up, down, left ou right');
  if (params.amount !== undefined && !(Number.isFinite(params.amount) && params.amount > 0)) {
    return invalid(ctx, 'amount : nombre de pixels positif attendu');
  }
  try {
    if (params.toTarget) {
      const got = await acquire(ctx, params.toTarget, options.signal, undefined, true);
      if (!got.ok) return toResult(ctx, started, got.outcome);
      const refusal = ctx.options.guard.check({ kind: 'scroll', element: got.element });
      if (refusal) return toResult(ctx, started, fail(refusal.code, refusal.message));
      (got.element as HTMLElement).scrollIntoView({ block: 'center', inline: 'nearest' });
      await settle(ctx, options.signal);
      return toResult(ctx, started, { ok: true, data: { actionable: ctx.options.resolver.check(got.element).ok } });
    }

    const direction = params.direction as string;
    const vertical = direction === 'up' || direction === 'down';
    const container = containerFor(ctx, vertical);
    const refusal = ctx.options.guard.check({ kind: 'scroll', element: container });
    if (refusal) return toResult(ctx, started, fail(refusal.code, refusal.message));
    const base = params.amount ?? Math.round((vertical ? ctx.view.innerHeight : ctx.view.innerWidth) * SHARE);
    const sign = direction === 'up' || direction === 'left' ? -1 : 1;
    const dx = vertical ? 0 : sign * base;
    const dy = vertical ? sign * base : 0;
    const before = { left: container.scrollLeft, top: container.scrollTop };
    if (
      ctx.kit.wheel(container, { deltaX: dx, deltaY: dy, deltaMode: 0, clientX: ctx.pointer.x, clientY: ctx.pointer.y })
    ) {
      const scrollable = container as HTMLElement;
      if (typeof scrollable.scrollBy === 'function') scrollable.scrollBy({ left: dx, top: dy, behavior: 'instant' });
      else {
        scrollable.scrollLeft += dx;
        scrollable.scrollTop += dy;
      }
    }
    await settle(ctx, options.signal);
    const left = container.scrollLeft;
    const top = container.scrollTop;
    const atEnd = vertical
      ? top + container.clientHeight >= container.scrollHeight - 1
      : left + container.clientWidth >= container.scrollWidth - 1;
    return toResult(ctx, started, {
      ok: true,
      data: {
        moved: left !== before.left || top !== before.top,
        scrollTop: top,
        scrollLeft: left,
        atEnd: sign > 0 ? atEnd : (vertical ? top : left) <= 0,
      },
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    return toResult(ctx, started, fail('VERIFICATION_FAILED', 'Le geste a échoué'));
  }
}
