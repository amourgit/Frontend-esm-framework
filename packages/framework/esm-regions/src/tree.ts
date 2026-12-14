/** @module @category Regions */
import { mergeNode } from './layers.js';
import type { Device, PresentElement, RegionsDocument, Settings, TreeNode } from './types.js';

export interface ResolveOptions {
  elements?: readonly PresentElement[];
  /** Région qui accueille les éléments sans place définie. */
  defaultRegion?: string;
  device?: Device;
  roles?: readonly string[];
  dimension?: string;
  now?: number;
  /** Évalue `visibility.rule`. Absent : la règle ne masque pas. */
  matches?: (rule: unknown) => boolean;
  /** En édition : garde les nœuds masqués pour pouvoir les réafficher. */
  includeHidden?: boolean;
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

export function isVisible(settings: Settings, options: ResolveOptions): boolean {
  const v = settings.visibility;
  if (!v) return true;
  if (v.hidden) return false;
  if (options.device && v.hideOn?.includes(options.device)) return false;
  if (v.roles?.length && !v.roles.some((role) => options.roles?.includes(role))) return false;
  if (v.dimensions?.length && !v.dimensions.includes(options.dimension ?? '')) return false;
  return v.rule === undefined || !options.matches || options.matches(v.rule);
}

/** Construit l'arbre affiché. Rien n'est perdu : un réglage d'élément absent reste dans le document. */
export function resolveTree(document: RegionsDocument, options: ResolveOptions = {}): ResolvedTree {
  const { device = 'desktop', now = Date.now() } = options;
  const index = new Map<string, TreeNode>();
  let nextExpiry: number | undefined;

  const toNode = (kind: TreeNode['kind'], id: string, order: number, parent: string | null): TreeNode => {
    const raw = document[kind === 'region' ? 'regions' : 'elements'][id] ?? {};
    const { parent: _parent, order: _order, responsive, ...base } = raw;
    const override = device !== 'desktop' ? responsive?.[device] : undefined;
    const settings = override ? mergeNode(base, override) : base;
    return { kind, id, parent, order: raw.order ?? order, settings, children: [] };
  };

  for (const [id, region] of Object.entries(document.regions)) {
    const expiry = region.lifetime?.expiresAt ? Date.parse(region.lifetime.expiresAt) : undefined;
    if (expiry !== undefined) {
      if (expiry <= now) continue;
      nextExpiry = Math.min(nextExpiry ?? expiry, expiry);
    }
    index.set(nodeKey('region', id), toNode('region', id, 0, region.parent ?? null));
  }

  // Parent disparu ou boucle : la région est détachée.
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
    const parent = wanted.find((id) => !!id && index.has(nodeKey('region', id)));
    if (!parent) {
      orphans.push(element.id);
      continue;
    }
    index.set(nodeKey('element', element.id), toNode('element', element.id, element.order ?? 0, parent));
  }

  const roots: TreeNode[] = [];
  for (const node of index.values()) {
    if (!options.includeHidden && !isVisible(node.settings, options)) continue;
    if (node.parent) index.get(nodeKey('region', node.parent))!.children.push(node);
    else if (node.kind === 'region') roots.push(node);
  }
  const sort = (nodes: TreeNode[]) =>
    nodes.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  sort(roots);
  index.forEach((node) => sort(node.children));

  return { roots, index, orphans, nextExpiry };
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
