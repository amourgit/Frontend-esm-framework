/** Touches : noms, codes physiques et codes historiques que les composants lisent encore. */

export interface KeyInfo {
  key: string;
  code: string;
  keyCode: number;
}

const NAMED: Record<string, { code: string; keyCode: number }> = {
  Enter: { code: 'Enter', keyCode: 13 },
  Escape: { code: 'Escape', keyCode: 27 },
  Tab: { code: 'Tab', keyCode: 9 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  Delete: { code: 'Delete', keyCode: 46 },
  ArrowUp: { code: 'ArrowUp', keyCode: 38 },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  ArrowLeft: { code: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  Home: { code: 'Home', keyCode: 36 },
  End: { code: 'End', keyCode: 35 },
  PageUp: { code: 'PageUp', keyCode: 33 },
  PageDown: { code: 'PageDown', keyCode: 34 },
  Insert: { code: 'Insert', keyCode: 45 },
  Control: { code: 'ControlLeft', keyCode: 17 },
  Shift: { code: 'ShiftLeft', keyCode: 16 },
  Alt: { code: 'AltLeft', keyCode: 18 },
  Meta: { code: 'MetaLeft', keyCode: 91 },
  ' ': { code: 'Space', keyCode: 32 },
};
for (let n = 1; n <= 12; n++) NAMED[`F${n}`] = { code: `F${n}`, keyCode: 111 + n };

/** Informations d'une touche, ou `undefined` si ce n'est ni un caractère ni une touche connue. */
export function keyInfo(input: string): KeyInfo | undefined {
  const key = input === 'Space' ? ' ' : input;
  const named = NAMED[key];
  if (named) return { key, ...named };
  const chars = Array.from(key);
  if (chars.length !== 1) return undefined;
  const char = chars[0];
  if (/[a-z]/i.test(char))
    return { key: char, code: `Key${char.toUpperCase()}`, keyCode: char.toUpperCase().charCodeAt(0) };
  if (/[0-9]/.test(char)) return { key: char, code: `Digit${char}`, keyCode: char.charCodeAt(0) };
  return { key: char, code: '', keyCode: char.codePointAt(0) ?? 0 };
}

/** Une touche qui produit un caractère à l'écran. */
export const isPrintable = (info: KeyInfo): boolean => Array.from(info.key).length === 1;
