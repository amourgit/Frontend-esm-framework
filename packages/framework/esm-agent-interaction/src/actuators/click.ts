import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { fail, perform, toResult } from './context.js';
import type { Context } from './context.js';
import { FOCUSABLE, ancestry, clickOn, hoverOn } from './pointer.js';
import type { ClickParams, FocusParams, GestureOptions, HoverParams, Modifier } from './types.js';

const MODIFIERS: readonly Modifier[] = ['Control', 'Shift', 'Alt', 'Meta'];
const BUTTONS = ['left', 'middle', 'right'];

export const invalid = (ctx: Context, message: string): ActionResult =>
  toResult(ctx, ctx.clock.now(), fail('INPUT_INVALID', message));

export function modifierFlags(modifiers: Modifier[] | undefined) {
  const set = new Set(modifiers ?? []);
  return { ctrlKey: set.has('Control'), shiftKey: set.has('Shift'), altKey: set.has('Alt'), metaKey: set.has('Meta') };
}

export const validModifiers = (modifiers: unknown): modifiers is Modifier[] | undefined =>
  modifiers === undefined || (Array.isArray(modifiers) && modifiers.every((m) => MODIFIERS.includes(m)));

export async function click(ctx: Context, params: ClickParams, options: GestureOptions = {}): Promise<ActionResult> {
  const button = params.button ?? 'left';
  const clicks = params.clicks ?? 1;
  if (!BUTTONS.includes(button)) return invalid(ctx, 'button : left, middle ou right');
  if (clicks !== 1 && clicks !== 2) return invalid(ctx, 'clicks : 1 ou 2');
  if (clicks === 2 && button !== 'left') return invalid(ctx, 'Le double clic ne se fait qu’avec le bouton gauche');
  if (!validModifiers(params.modifiers)) return invalid(ctx, 'modifiers : Control, Shift, Alt, Meta');
  return perform(ctx, 'click', params.target, options.signal, {}, (element) => {
    ctx.modifiers = modifierFlags(params.modifiers);
    try {
      const { defaultPrevented } = clickOn(ctx, element, { button, clicks });
      return { ok: true, data: { button, clicks, defaultPrevented } };
    } finally {
      ctx.modifiers = modifierFlags(undefined);
    }
  });
}

export async function hover(ctx: Context, params: HoverParams, options: GestureOptions = {}): Promise<ActionResult> {
  return perform(ctx, 'hover', params.target, options.signal, {}, (element) => {
    hoverOn(ctx, element);
    return { ok: true };
  });
}

export async function focus(ctx: Context, params: FocusParams, options: GestureOptions = {}): Promise<ActionResult> {
  return perform(ctx, 'focus', params.target, options.signal, {}, (element) => {
    if (!element.matches(FOCUSABLE)) return fail('INPUT_INVALID', 'Cet élément ne peut pas recevoir le focus');
    (element as HTMLElement).focus();
    const active = ctx.doc.activeElement;
    // Un champ dans un arbre d'ombre a pour « actif » son hôte : on regarde la chaîne.
    const focused = active !== null && (active === element || ancestry(element).includes(active));
    return focused ? { ok: true } : fail('VERIFICATION_FAILED', 'Le focus n’a pas été pris');
  });
}
