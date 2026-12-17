/** Saisie de caractères comme au clavier : touche enfoncée, `beforeinput`, valeur, `input`, touche relâchée. */
import type { Context } from './context.js';
import { keyInfo } from './keys.js';
import type { KeyInfo } from './keys.js';
import { readValue, setNativeValue } from '../fields.js';
import type { TextKind } from '../fields.js';

const modifierInit = (ctx: Context) => ({ ...ctx.modifiers });

export function keyInit(ctx: Context, info: KeyInfo, extra: Record<string, unknown> = {}) {
  return { key: info.key, code: info.code, keyCode: info.keyCode, which: info.keyCode, ...modifierInit(ctx), ...extra };
}

const maxLengthOf = (element: Element): number => {
  const max = (element as HTMLInputElement).maxLength;
  return typeof max === 'number' && max >= 0 ? max : -1;
};

function moveCaretToEnd(element: Element): void {
  try {
    const length = readValue(element).length;
    (element as HTMLInputElement).setSelectionRange?.(length, length);
  } catch {
    // certains types (email, number) n'ont pas de sélection
  }
}

/** Insère du texte (après la touche) : `beforeinput`, valeur, `input`. Respecte la longueur maximale. */
export function insertText(
  ctx: Context,
  element: Element,
  text: string,
  kind: TextKind,
  inputType = 'insertText',
): void {
  const { kit } = ctx;
  if (!kit.input('beforeinput', element, { inputType, data: inputType === 'insertText' ? text : null })) return;
  const before = readValue(element);
  const max = maxLengthOf(element);
  if (max >= 0 && before.length >= max) return;
  setNativeValue(element, before + text);
  if (kind === 'text') moveCaretToEnd(element);
  kit.input('input', element, { inputType, data: inputType === 'insertText' ? text : null, cancelable: false });
  ctx.pendingChange = element;
}

/** Efface (après la touche) le dernier caractère, ou tout le contenu. */
export function eraseBackward(ctx: Context, element: Element, all: boolean): void {
  const before = readValue(element);
  if (before === '' || !ctx.kit.input('beforeinput', element, { inputType: 'deleteContentBackward' })) return;
  setNativeValue(element, all ? '' : before.slice(0, -1));
  ctx.kit.input('input', element, { inputType: 'deleteContentBackward', cancelable: false });
  ctx.pendingChange = element;
}

/** Ajoute un caractère comme au clavier. Renvoie faux si la page a refusé la touche. */
export function typeCharacter(ctx: Context, element: Element, char: string, kind: TextKind): boolean {
  const info = keyInfo(char);
  if (!info) return true;
  const init = keyInit(ctx, info);
  if (!ctx.kit.key('keydown', element, init)) {
    ctx.kit.key('keyup', element, init);
    return false;
  }
  ctx.kit.key('keypress', element, { ...init, charCode: char.codePointAt(0) });
  insertText(ctx, element, char, kind);
  ctx.kit.key('keyup', element, init);
  return true;
}

/** Retour arrière comme au clavier. */
export function deleteBackward(ctx: Context, element: Element, all: boolean): void {
  const init = keyInit(ctx, keyInfo('Backspace') as KeyInfo);
  if (ctx.kit.key('keydown', element, init)) eraseBackward(ctx, element, all);
  ctx.kit.key('keyup', element, init);
}

/** Entrée dans un champ multiligne comme au clavier. */
export function typeLineBreak(ctx: Context, element: Element, kind: TextKind): void {
  const init = keyInit(ctx, keyInfo('Enter') as KeyInfo);
  if (ctx.kit.key('keydown', element, init)) insertText(ctx, element, '\n', kind, 'insertLineBreak');
  ctx.kit.key('keyup', element, init);
}

/** Ce que le champ doit contenir après la saisie, selon la longueur maximale qu'il impose. */
export function expectedValue(element: Element, base: string, text: string, multiline: boolean): string {
  const max = maxLengthOf(element);
  let value = base;
  for (const char of Array.from(text)) {
    if (char === '\n' && !multiline) continue;
    if (max >= 0 && value.length >= max) break;
    value += char;
  }
  return value;
}
