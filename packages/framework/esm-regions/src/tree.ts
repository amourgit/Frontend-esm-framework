/** @module @category Regions */
import type { PresentElement, RegionsDocument, Settings, TreeNode } from './types.js';

export interface ResolveOptions {
  elements?: readonly PresentElement[];
  /** Région qui accueille les éléments sans place définie. */
  defaultRegion?: string;
  dimension?: string;
  now?: number;
  /** Évalue `visibility.rule`. Absent : la règle ne masque pas. */
  matches?: (rule: unknown) => boolean;
  /** En édition : garde TOUS les nœuds non affichés (même hors dimension ou règle) pour pouvoir les réafficher. */
  includeHidden?: boolean;
  /**
   * Garde les nœuds masqués explicitement (`visibility.hidden`), marqués `hidden` : ils restent montés, avec leur
   * état et leurs enfants. Une dimension ou une règle qui ne correspond pas retire toujours le nœud.
   */
  keepHidden?: boolean;
  /**
   * Arbre précédent : un nœud inchangé (mêmes réglages, même place, mêmes enfants) en garde l'identité. Les composants
   * mémoïsés par nœud ne se redessinent alors que pour ce qui a réellement changé.
   */
  previous?: ResolvedTree;
}

export interface ResolvedTree {
  /** Régions sans parent (ou dont le parent a disparu). */
  roots: TreeNode[];
  index: Map<string, TreeNode>;
  /** Registre : éléments masqués en attente d'une région. */
  orphans: string[];
  /** Prochaine expiration d'une région éphémère. */
  nextExpiry?: number;
}

export const nodeKey = (kind: TreeNode['kind'], id: string) => `${kind}:${id}`;

/** La dimension et la règle du nœud correspondent au contexte (indépendamment du masquage explicite). */
export function isApplicable(settings: Settings, options: ResolveOptions): boolean {
  const v = settings.visibility;
  if (!v) return true;
  if (v.dimensions?.length && !v.dimensions.includes(options.dimension ?? '')) return false;
  return v.rule === undefined || !options.matches || options.matches(v.rule);
}

export function isVisible(settings: Settings, options: ResolveOptions): boolean {
  return !settings.visibility?.hidden && isApplicable(settings, options);
}

/** Construit l'arbre d'un document déjà aplati pour un écran. Un réglage d'élément absent reste dans le document. */
export function resolveTree(document: RegionsDocument, options: ResolveOptions = {}): ResolvedTree {
  const { now = Date.now() } = options;
  const index = new Map<string, TreeNode>();
  // Régions retirées (supprimées par une couche, expirées) -> leur parent : leur contenu remonte chez le plus proche
  // ancêtre qui existe encore, de grand-parent en grand-parent (et non à la racine).
  const removed = new Map<string, string | null>();
  const alive = (id: string | null | undefined): string | null => {
    const seen = new Set<string>();
    let current = id ?? null;
    while (current && !index.has(nodeKey('region', current)) && removed.has(current) && !seen.has(current)) {
      seen.add(current);
      current = removed.get(current) ?? null;
    }
    return current && index.has(nodeKey('region', current)) ? current : (id ?? null);
  };
  let nextExpiry: number | undefined;

  const toNode = (kind: TreeNode['kind'], id: string, order: number, parent: string | null): TreeNode => {
    const raw = document[kind === 'region' ? 'regions' : 'elements'][id] ?? {};
    const { parent: _parent, order: _order, deleted: _deleted, responsive: _responsive, ...settings } = raw;
    return { kind, id, parent, order: raw.order ?? order, settings, children: [] };
  };

  for (const [id, region] of Object.entries(document.regions)) {
    if (region.deleted) {
      removed.set(id, region.parent ?? null);
      continue;
    }
    const expiry = region.lifetime?.expiresAt ? Date.parse(region.lifetime.expiresAt) : undefined;
    if (expiry !== undefined) {
      if (expiry <= now) {
        removed.set(id, region.parent ?? null);
        continue;
      }
      nextExpiry = Math.min(nextExpiry ?? expiry, expiry);
    }
    index.set(nodeKey('region', id), toNode('region', id, 0, region.parent ?? null));
  }

  // Parent retiré : on remonte à l'ancêtre vivant. Parent inconnu ou boucle : la région est détachée.
  for (const node of index.values()) {
    if (node.parent && !index.has(nodeKey('region', node.parent))) node.parent = alive(node.parent);
  }
  for (const node of index.values()) {
    const seen = new Set([node.id]);
    let current: string | null = node.parent;
    while (current) {
      const above = index.get(nodeKey('region', current));
      if (!above || seen.has(current)) {
        if (!above ? current === node.parent : current === node.id) node.parent = null;
        break;
      }
      seen.add(current);
      current = above.parent;
    }
  }

  const orphans: string[] = [];
  for (const element of options.elements ?? []) {
    const placed = document.elements[element.id]?.parent;
    // `null` explicite : renvoyé au registre, la proposition de l'app ne s'applique plus.
    const wanted = placed === null ? [] : [placed, element.region, options.defaultRegion];
    const parent = wanted.map(alive).find((id) => !!id && index.has(nodeKey('region', id)));
    if (!parent) {
      orphans.push(element.id);
      continue;
    }
    index.set(nodeKey('element', element.id), toNode('element', element.id, element.order ?? 0, parent));
  }

  const roots: TreeNode[] = [];
  for (const node of index.values()) {
    if (node.settings.visibility?.hidden) node.hidden = true;
    if (!options.includeHidden) {
      if (!isApplicable(node.settings, options)) continue;
      if (node.hidden && !options.keepHidden) continue;
    }
    if (node.parent) index.get(nodeKey('region', node.parent))!.children.push(node);
    else if (node.kind === 'region') roots.push(node);
  }
  const sort = (nodes: TreeNode[]) =>
    nodes.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  sort(roots);
  index.forEach((node) => sort(node.children));

  const { previous } = options;
  if (!previous) return { roots, index, orphans, nextExpiry };
  // Du bas vers le haut : un parent n'est identique que si ses enfants le sont déjà.
  const settle = (node: TreeNode): TreeNode => {
    node.children = node.children.map(settle);
    const before = previous.index.get(nodeKey(node.kind, node.id));
    const kept = before && sameNode(node, before) ? before : node;
    index.set(nodeKey(node.kind, node.id), kept);
    return kept;
  };
  const settled = roots.map(settle);
  const sameRoots = settled.length === previous.roots.length && settled.every((node, i) => node === previous.roots[i]);
  return { roots: sameRoots ? previous.roots : settled, index, orphans, nextExpiry };
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const left = Object.entries(a);
  return (
    left.length === Object.keys(b).length &&
    left.every(([key, value]) => key in b && sameValue(value, (b as Record<string, unknown>)[key]))
  );
}

function sameNode(a: TreeNode, b: TreeNode): boolean {
  return (
    a.kind === b.kind &&
    a.parent === b.parent &&
    a.order === b.order &&
    !!a.hidden === !!b.hidden &&
    a.children.length === b.children.length &&
    a.children.every((child, i) => child === b.children[i]) &&
    sameValue(a.settings, b.settings)
  );
}

/** Chemin des parents, du plus haut jusqu'au nœud. */
export function pathTo(tree: ResolvedTree, kind: TreeNode['kind'], id: string): TreeNode[] {
  const path: TreeNode[] = [];
  let node = tree.index.get(nodeKey(kind, id));
  while (node && !path.includes(node)) {
    path.unshift(node);
    node = node.parent ? tree.index.get(nodeKey('region', node.parent)) : undefined;
  }
  return path;
}
