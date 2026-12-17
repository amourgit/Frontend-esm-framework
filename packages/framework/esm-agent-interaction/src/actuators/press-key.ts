/**
 * Appui sur une touche ou un raccourci, sur l'élément qui a le focus. Un navigateur n'exécute pas
 * les effets d'une touche **synthétique** (Tab ne déplace pas le focus, Entrée ne clique pas, une
 * lettre ne s'écrit pas) : on les rejoue pour les cas courants, une fois la page servie.
 */
import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { fail, present, settle, toResult } from './context.js';
import type { Context } from './context.js';
import { invalid, modifierFlags, validModifiers } from './click.js';
import { isPrintable, keyInfo } from './keys.js';
import { FOCUSABLE } from './pointer.js';
import { implicitSubmit } from './type.js';
import { eraseBackward, insertText, keyInit } from './typing.js';
import { isDisabled, hidesBranch } from '../perception/dom.js';
import { textKindOf } from '../fields.js';
import type { GestureOptions, PressKeyParams } from './types.js';

const TABBABLE =
  'a[href], area[href], button, input:not([type="hidden"]), select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]';

const ACTIVATES_ON_ENTER =
  'a[href], button, summary, [role="button"], [role="link"], input[type="button"], input[type="submit"], input[type="reset"]';
const ACTIVATES_ON_SPACE =
  'button, summary, [role="button"], input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"]';

function deepActive(doc: Document): Element {
  let active: Element | null = doc.activeElement;
  while (active && (active as Element & { shadowRoot: ShadowRoot | null }).shadowRoot?.activeElement) {
    active = (active as Element & { shadowRoot: ShadowRoot }).shadowRoot.activeElement;
  }
  return active ?? doc.body;
}

function isShown(element: Element, view: Window): boolean {
  for (let node: Element | null = element; node; node = node.parentElement) {
    if (hidesBranch(node, view)) return false;
  }
  return true;
}

/** Éléments où la tabulation s'arrête : ordre `tabindex` positif d'abord, puis ordre du document. */
function tabbables(ctx: Context): Element[] {
  const all = Array.from(ctx.doc.querySelectorAll(TABBABLE)).filter((el) => {
    const index = el.getAttribute('tabindex');
    return (index === null || Number(index) >= 0) && !isDisabled(el) && isShown(el, ctx.view);
  });
  const positive = all.filter((el) => Number(el.getAttribute('tabindex') ?? 0) > 0);
  positive.sort((a, b) => Number(a.getAttribute('tabindex')) - Number(b.getAttribute('tabindex')));
  return [...positive, ...all.filter((el) => !positive.includes(el))];
}

function moveFocus(ctx: Context, from: Element, backwards: boolean): void {
  const list = tabbables(ctx);
  if (!list.length) return;
  const at = list.indexOf(from.closest(FOCUSABLE) ?? from);
  const next = backwards ? list[(at <= 0 ? list.length : at) - 1] : list[(at + 1) % list.length];
  (next as HTMLElement).focus();
}

function click(ctx: Context, element: Element): void {
  ctx.kit.mouse('click', element, { button: 0, detail: 0, ...ctx.modifiers });
}

export async function pressKey(
  ctx: Context,
  params: PressKeyParams,
  options: GestureOptions = {},
): Promise<ActionResult> {
  const started = ctx.clock.now();
  if (typeof params.key !== 'string') return invalid(ctx, 'key : texte attendu');
  const info = keyInfo(params.key);
  if (!info) return invalid(ctx, `key : touche inconnue « ${String(params.key).slice(0, 20)} »`);
  if (!validModifiers(params.modifiers)) return invalid(ctx, 'modifiers : Control, Shift, Alt, Meta');
  try {
    const target = deepActive(ctx.doc);
    const refusal = ctx.options.guard.check({ kind: 'press_key', element: target, key: params.key });
    if (refusal) return toResult(ctx, started, fail(refusal.code, refusal.message));
    await present(ctx, 'press_key', target, options.signal);

    const flags = modifierFlags(params.modifiers);
    const names = (params.modifiers ?? []) as Array<'Control' | 'Shift' | 'Alt' | 'Meta'>;
    const pressed: typeof names = [];
    const press = (name: (typeof names)[number], down: boolean): void => {
      const mod = keyInfo(name)!;
      const key = { Control: 'ctrlKey', Shift: 'shiftKey', Alt: 'altKey', Meta: 'metaKey' }[name] as keyof typeof flags;
      ctx.modifiers = { ...ctx.modifiers, [key]: down };
      ctx.kit.key(down ? 'keydown' : 'keyup', target, keyInit(ctx, mod));
    };
    for (const name of names) {
      press(name, true);
      pressed.push(name);
    }
    const init = keyInit(ctx, info);
    const allowed = ctx.kit.key('keydown', target, init);
    const shortcut = flags.ctrlKey || flags.metaKey || flags.altKey;
    const kind = textKindOf(target);
    const typing = kind !== null && kind !== 'atomic';
    if (allowed) {
      if (info.key === 'Tab') moveFocus(ctx, target, flags.shiftKey);
      else if (info.key === 'Enter' && !shortcut) {
        if (target.matches(ACTIVATES_ON_ENTER)) click(ctx, target);
        else if (target.tagName.toLowerCase() === 'input') implicitSubmit(target);
        else if (typing && target.tagName.toLowerCase() !== 'input')
          insertText(ctx, target, '\n', kind, 'insertLineBreak');
      } else if (info.key === 'Backspace' && typing && !shortcut) eraseBackward(ctx, target, false);
      else if (isPrintable(info) && !shortcut && typing && info.key !== ' ') {
        ctx.kit.key('keypress', target, { ...init, charCode: info.key.codePointAt(0) });
        insertText(ctx, target, info.key, kind);
      }
    }
    ctx.kit.key('keyup', target, init);
    if (allowed && info.key === ' ' && !shortcut) {
      if (target.matches(ACTIVATES_ON_SPACE)) click(ctx, target);
      else if (typing) insertText(ctx, target, ' ', kind);
    }
    for (const name of pressed.reverse()) press(name, false);
    await settle(ctx, options.signal);
    return toResult(ctx, started, { ok: true, data: { key: params.key } });
  } catch (error) {
    ctx.modifiers = modifierFlags(undefined);
    if ((error as Error)?.name === 'AbortError') throw error;
    return toResult(ctx, started, fail('VERIFICATION_FAILED', 'Le geste a échoué'));
  }
}
