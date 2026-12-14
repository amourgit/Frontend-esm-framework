/** @module @category Regions */
import type { ScreenRange, Viewport } from './types.js';

/** Un nom défini, ou un intervalle écrit directement : `390`, `0-639`, `1024-`. */
export function screenRange(key: string, screens: Record<string, ScreenRange | null>): ScreenRange | null {
  if (screens[key]) return screens[key];
  const literal = /^(\d+)?(-)?(\d+)?$/.exec(key);
  if (!literal || (!literal[1] && !literal[3])) return null;
  const [, min, dash, max] = literal;
  if (!dash) return { width: Number(min) };
  return { ...(min && { minWidth: Number(min) }), ...(max && { maxWidth: Number(max) }) };
}

const bounds = (range: ScreenRange, axis: 'Width' | 'Height'): [number, number] => {
  const exact = range[axis === 'Width' ? 'width' : 'height'];
  return exact !== undefined ? [exact, exact] : [range[`min${axis}`] ?? 0, range[`max${axis}`] ?? Infinity];
};

export function matchesScreen(range: ScreenRange, viewport: Viewport): boolean {
  const [minW, maxW] = bounds(range, 'Width');
  const [minH, maxH] = bounds(range, 'Height');
  return viewport.width >= minW && viewport.width <= maxW && viewport.height >= minH && viewport.height <= maxH;
}

const span = (range: ScreenRange, axis: 'Width' | 'Height') => {
  const [min, max] = bounds(range, axis);
  return max - min;
};
const compare = (a: number, b: number) => (a === b ? 0 : a > b ? -1 : 1);

/** Les clés qui correspondent, de la moins à la plus précise (la dernière appliquée l'emporte). */
export function matchingScreens(
  keys: string[],
  screens: Record<string, ScreenRange | null>,
  viewport: Viewport,
): string[] {
  return keys
    .map((key) => ({ key, range: screenRange(key, screens) }))
    .filter((s): s is { key: string; range: ScreenRange } => !!s.range && matchesScreen(s.range, viewport))
    .sort(
      (a, b) =>
        (a.range.priority ?? 0) - (b.range.priority ?? 0) ||
        compare(span(a.range, 'Width'), span(b.range, 'Width')) ||
        compare(span(a.range, 'Height'), span(b.range, 'Height')) ||
        a.key.localeCompare(b.key),
    )
    .map((s) => s.key);
}

/** Taille qui représente un écran, pour le prévisualiser. */
export function screenViewport(range: ScreenRange, current: Viewport): Viewport {
  const pick = (axis: 'Width' | 'Height', value: number) => {
    const [min, max] = bounds(range, axis);
    return Math.min(Math.max(value, min), max);
  };
  return { width: pick('Width', current.width), height: pick('Height', current.height) };
}
