/**
 * Séquences de pointeur d'un humain : survol (avec entrées et sorties), pression, relâchement,
 * clic. Les événements sont ceux d'une vraie souris ; le focus suit la pression comme dans un
 * navigateur (un événement synthétique ne le déplace pas de lui-même).
 */
import type { Context } from './context.js';
import { centerOf, commitPendingChange } from './context.js';
import type { ClickButton } from './types.js';

export const FOCUSABLE =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';

const BUTTONS: Record<ClickButton, { button: number; buttons: number }> = {
  left: { button: 0, buttons: 1 },
  middle: { button: 1, buttons: 4 },
  right: { button: 2, buttons: 2 },
};

/** L'élément puis ses ancêtres, en traversant les arbres d'ombre. */
export function ancestry(element: Element): Element[] {
  const chain: Element[] = [];
  let node: Node | null = element;
  while (node) {
    if (node.nodeType === 1) chain.push(node as Element);
    node = node.parentNode ?? (node as ShadowRoot).host ?? null;
  }
  return chain;
}

const flags = (ctx: Context) => ({ ...ctx.modifiers });

function pointInit(ctx: Context, x: number, y: number, extra: Record<string, unknown> = {}) {
  return { clientX: x, clientY: y, screenX: x, screenY: y, ...flags(ctx), ...extra };
}

/** Amène le pointeur sur l'élément : sorties de l'ancien, entrées du nouveau, puis un déplacement. */
export function hoverOn(ctx: Context, element: Element, point = centerOf(element)): void {
  const { kit, pointer } = ctx;
  const previous = pointer.over;
  const init = (related: Element | null | undefined) =>
    pointInit(ctx, point.x, point.y, { relatedTarget: related ?? null });
  if (previous !== element) {
    const entered = ancestry(element);
    const left = previous ? ancestry(previous) : [];
    if (previous?.isConnected) {
      kit.pointer('pointerout', previous, init(element));
      kit.mouse('mouseout', previous, init(element));
      for (const node of left.filter((n) => !entered.includes(n))) {
        kit.pointer('pointerleave', node, { ...init(element), bubbles: false });
        kit.mouse('mouseleave', node, { ...init(element), bubbles: false });
      }
    }
    kit.pointer('pointerover', element, init(previous));
    kit.mouse('mouseover', element, init(previous));
    for (const node of entered.filter((n) => !left.includes(n)).reverse()) {
      kit.pointer('pointerenter', node, { ...init(previous), bubbles: false });
      kit.mouse('mouseenter', node, { ...init(previous), bubbles: false });
    }
  }
  kit.pointer('pointermove', element, pointInit(ctx, point.x, point.y));
  kit.mouse('mousemove', element, pointInit(ctx, point.x, point.y));
  pointer.over = element;
  pointer.x = point.x;
  pointer.y = point.y;
}

/** Met le focus là où une pression le mettrait : le contrôle focalisable le plus proche, sinon nulle part. */
export function focusAt(ctx: Context, element: Element): void {
  const focusable = element.closest(FOCUSABLE) as HTMLElement | null;
  if (focusable) {
    if (ctx.doc.activeElement !== focusable) {
      commitPendingChange(ctx, focusable);
      focusable.focus({ preventScroll: true });
    }
  } else {
    commitPendingChange(ctx);
    (ctx.doc.activeElement as HTMLElement | null)?.blur?.();
  }
}

/** Pression puis relâchement du pointeur. Renvoie vrai si la pression n'a pas été annulée. */
export function press(
  ctx: Context,
  element: Element,
  button: ClickButton,
  detail: number,
  point = centerOf(element),
): boolean {
  const { kit } = ctx;
  const { button: code, buttons } = BUTTONS[button];
  const down = pointInit(ctx, point.x, point.y, { button: code, buttons, detail });
  kit.pointer('pointerdown', element, down);
  const allowed = kit.mouse('mousedown', element, down);
  if (button === 'right') kit.mouse('contextmenu', element, down);
  if (allowed) focusAt(ctx, element);
  const up = pointInit(ctx, point.x, point.y, { button: code, buttons: 0, detail });
  kit.pointer('pointerup', element, up);
  kit.mouse('mouseup', element, up);
  return allowed;
}

export function clickOn(
  ctx: Context,
  element: Element,
  options: { button: ClickButton; clicks: 1 | 2 },
): { defaultPrevented: boolean } {
  const point = centerOf(element);
  hoverOn(ctx, element, point);
  let prevented = false;
  for (let detail = 1; detail <= options.clicks; detail++) {
    press(ctx, element, options.button, detail, point);
    const init = pointInit(ctx, point.x, point.y, { button: BUTTONS[options.button].button, buttons: 0, detail });
    const kept = ctx.kit.mouse(options.button === 'left' ? 'click' : 'auxclick', element, init);
    prevented ||= !kept;
  }
  if (options.clicks === 2 && options.button === 'left') {
    ctx.kit.mouse('dblclick', element, pointInit(ctx, point.x, point.y, { button: 0, buttons: 0, detail: 2 }));
  }
  return { defaultPrevented: prevented };
}
