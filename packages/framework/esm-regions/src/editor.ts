/** @module @category Regions */
// Logique d'édition, sans interface : sélection (modèle Figma / Penpot), clavier et tri.
import type { Command } from './commands.js';
import { nodeKey, type ResolvedTree } from './tree.js';
import type { NodeKind } from './types.js';

export interface Target {
  kind: NodeKind;
  id: string;
}

/** L'élément le plus profond sous le curseur ; sinon la région qui le contient. */
export function pickAt(node: EventTarget | null): Target | null {
  const hit = node instanceof Element ? node.closest<HTMLElement>('[data-element-id],[data-region-id]') : null;
  if (!hit) return null;
  const { elementId, regionId } = hit.dataset;
  return elementId ? { kind: 'element', id: elementId } : { kind: 'region', id: regionId! };
}

export const sameTarget = (a: Target | null, b: Target | null) => a?.kind === b?.kind && a?.id === b?.id;

/** Sélection multiple : `additive` ajoute ou retire. */
export function select(selection: Target[], target: Target | null, additive = false): Target[] {
  if (!target) return additive ? selection : [];
  if (!additive) return [target];
  return selection.some((s) => sameTarget(s, target))
    ? selection.filter((s) => !sameTarget(s, target))
    : [...selection, target];
}

export type Direction = 'parent' | 'child' | 'next' | 'previous';

export function navigate(tree: ResolvedTree, from: Target, direction: Direction): Target {
  const node = tree.index.get(nodeKey(from.kind, from.id));
  if (!node) return from;
  const parent = node.parent ? tree.index.get(nodeKey('region', node.parent)) : undefined;
  let to = node;
  if (direction === 'parent') to = parent ?? node;
  else if (direction === 'child') to = node.children[0] ?? node;
  else {
    const siblings = parent?.children ?? tree.roots;
    const step = direction === 'next' ? 1 : -1;
    to = siblings[(siblings.indexOf(node) + step + siblings.length) % siblings.length] ?? node;
  }
  return { kind: to.kind, id: to.id };
}

/** Rang d'insertion du pointeur parmi des voisins (rectangles SANS le nœud déplacé). */
export function insertionIndex(
  rects: ReadonlyArray<{ left: number; top: number; width: number; height: number }>,
  point: { x: number; y: number },
  axis: 'x' | 'y',
): number {
  const at = rects.findIndex((r) => (axis === 'x' ? point.x < r.left + r.width / 2 : point.y < r.top + r.height / 2));
  return at < 0 ? rects.length : at;
}

export const newRegionId = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Dépose un nœud : dans une région (`into`), au registre (`registry`) ou dans une région créée pour l'occasion
 * (`new`, sous `parent` ou sans parent).
 */
export type Drop =
  { to: 'into'; region: string; index?: number } | { to: 'registry' } | { to: 'new'; parent: string | null };

export function dropCommands(target: Target, drop: Drop, prefix: string, screen?: string): Command[] {
  const move = (parent: string | null, index?: number): Command => ({ type: 'move', ...target, parent, index, screen });
  if (drop.to === 'registry') return target.kind === 'element' ? [move(null)] : [];
  if (drop.to === 'into') return [move(drop.region, drop.index)];
  const id = newRegionId(prefix);
  return [{ type: 'create', id, parent: drop.parent }, move(id)];
}

/** Raccourci maintenu, ex. `Control+AltLeft` : un nom sans côté accepte la gauche comme la droite. */
export function isChordHeld(pressed: ReadonlySet<string>, chord: string): boolean {
  return chord.split('+').every((key) => pressed.has(key) || pressed.has(`${key}Left`) || pressed.has(`${key}Right`));
}
