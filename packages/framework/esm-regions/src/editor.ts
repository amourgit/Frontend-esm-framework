/** @module @category Regions */
// Logique d'édition, sans interface : sélection (modèle Figma / Penpot), clavier et tri.
import type { Command } from './commands.js';
import { nodeKey, type ResolvedTree } from './tree.js';
import type { NodeKind, RegionsNode } from './types.js';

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

/** Voisin par rapport auquel on insère : plus sûr qu'un rang quand des voisins sont masqués. */
export interface Anchor extends Target {
  side: 'before' | 'after';
}

/** Coordonnées d'un nœud dans une région à placement libre. */
export interface Point {
  x: string;
  y: string;
}

/**
 * Dépose un nœud : dans une région (`into`, `region: null` = sans parent), au registre (`registry`) ou dans une
 * région créée pour l'occasion (`new`, sous `parent` ou sans parent).
 */
export type Drop = { index?: number; anchor?: Anchor; position?: Point } & (
  { to: 'into'; region: string | null } | { to: 'registry' } | { to: 'new'; parent: string | null }
);

/** Réglages de départ d'une région créée à l'écran : visible et saisissable même vide. */
export const newRegionSettings = (parent: string | null): RegionsNode => ({
  layout: { mode: 'flex', direction: 'row', align: 'center', gap: '0.5rem' },
  size: parent ? { minWidth: '3rem', minHeight: '1.5rem' } : { width: '100%', minHeight: '2rem' },
});

/**
 * Où se trouve le pointeur dans un nœud, le long de l'axe de son parent : près d'un bord on insère à côté, au
 * milieu on range dedans (comme un dossier).
 */
export function edgeZone(
  rect: { left: number; top: number; width: number; height: number },
  point: { x: number; y: number },
  axis: 'x' | 'y',
): 'before' | 'after' | 'inside' {
  const size = axis === 'x' ? rect.width : rect.height;
  const at = axis === 'x' ? point.x - rect.left : point.y - rect.top;
  const edge = Math.min(8, size / 4);
  return at < edge ? 'before' : at > size - edge ? 'after' : 'inside';
}

/** `target` absent : on crée une région vide à l'endroit visé. La première commande `create` porte son identifiant. */
export function dropCommands(target: Target | null, drop: Drop, prefix: string, screen?: string): Command[] {
  const move = (node: Target, parent: string | null): Command => ({
    type: 'move',
    ...node,
    parent,
    index: drop.index,
    anchor: drop.anchor,
    screen,
  });
  const at = (node: Target): Command[] =>
    drop.position ? [{ type: 'set', ...node, patch: { position: drop.position }, screen }] : [];
  if (drop.to === 'registry') return target?.kind === 'element' ? [{ ...move(target, null) } as Command] : [];
  if (drop.to === 'into') return target ? [move(target, drop.region), ...at(target)] : [];
  const id = newRegionId(prefix);
  const created: Target = { kind: 'region', id };
  const create: Command = { type: 'create', id, parent: drop.parent, settings: newRegionSettings(drop.parent) };
  // La nouvelle région prend la place visée ; ce qu'on dépose sur « nouvelle région » va ensuite dedans.
  return [
    create,
    move(created, drop.parent),
    ...at(created),
    ...(target ? [{ type: 'move', ...target, parent: id, screen } as Command] : []),
  ];
}

/** Raccourci maintenu, ex. `Control+AltLeft` : un nom sans côté accepte la gauche comme la droite. */
export function isChordHeld(pressed: ReadonlySet<string>, chord: string): boolean {
  return chord.split('+').every((key) => pressed.has(key) || pressed.has(`${key}Left`) || pressed.has(`${key}Right`));
}
