/** @module @category Regions */
import { mergeDocuments, mergeNode } from './layers.js';
import { can, isAdmin, matchesPattern, type RegionAction, type RightsPolicy } from './rights.js';
import { isSafeId, sanitizeNode } from './schema.js';
import { nodeKey, pathTo, type ResolveOptions, resolveTree } from './tree.js';
import type { LayerScope } from './layers.js';
import type { NodeKind, PresentElement, RegionsDocument, RegionsNode, TreeNode } from './types.js';

// Commandes pures : elles produisent la nouvelle couche éditée. Aucune ne supprime un élément.

export type Command =
  /** `null` retire la surcharge d'un réglage. Avec `device`, surcharge de cette taille d'écran. */
  | { type: 'set'; kind: NodeKind; id: string; patch: object; device?: 'mobile' | 'tablet' }
  | { type: 'move'; kind: NodeKind; id: string; parent: string | null; index?: number }
  | { type: 'create'; id: string; parent: string | null; settings?: RegionsNode }
  /** Région créée par un utilisateur seulement ; son contenu remonte dans le parent. */
  | { type: 'remove'; id: string }
  /** Sans cible : retire toute la couche. */
  | { type: 'reset'; kind?: NodeKind; id?: string };

export type CommandError = 'INVALID' | 'NOT_FOUND' | 'FORBIDDEN' | 'CYCLE' | 'REFUSED' | 'KEPT' | 'PROPOSED' | 'EXISTS';

export interface CommandContext {
  /** Propositions des apps. */
  proposal: RegionsDocument;
  /** Couches sous la couche éditée (propositions comprises). */
  below: RegionsDocument;
  layer: RegionsDocument;
  scope: LayerScope;
  roles: readonly string[];
  policy: RightsPolicy;
  elements?: readonly PresentElement[];
  defaultRegion?: string;
}

export type CommandResult = { ok: true; layer: RegionsDocument } | { ok: false; error: CommandError };

const BUCKET = { region: 'regions', element: 'elements' } as const;
const ACTION_BY_FAMILY: Record<string, RegionAction> = { appearance: 'style', rules: 'delegate' };

export function applyCommand(command: Command, context: CommandContext): CommandResult {
  const { policy, roles, scope } = context;
  const layer = JSON.parse(JSON.stringify(context.layer)) as RegionsDocument;
  const fail = (error: CommandError): CommandResult => ({ ok: false, error });
  const done = (): CommandResult => ({ ok: true, layer });
  const allowed = (action: RegionAction, kind: NodeKind, id: string) => can(policy, roles, action, scope, { kind, id });
  const write = (kind: NodeKind, id: string, patch: object) => {
    // `null` doit survivre dans la couche : il annule un réglage d'une couche inférieure.
    const current = (layer[BUCKET[kind]][id] ?? {}) as Record<string, any>;
    const next: Record<string, any> = { ...current };
    for (const [key, value] of Object.entries(patch)) {
      next[key] =
        value && typeof value === 'object' && !Array.isArray(value) && key !== 'props'
          ? { ...current[key], ...value }
          : value;
    }
    layer[BUCKET[kind]][id] = next as RegionsNode;
  };

  const document = mergeDocuments(context.below, context.layer);
  const options: ResolveOptions = {
    elements: context.elements,
    defaultRegion: context.defaultRegion,
    includeHidden: true,
  };
  const tree = resolveTree(document, options);
  const find = (kind: NodeKind, id: string) => tree.index.get(nodeKey(kind, id));
  const childrenOf = (parent: string | null): TreeNode[] =>
    parent ? (find('region', parent)?.children ?? []) : tree.roots;

  /** Réécrit les rangs d'un conteneur, sans toucher ceux qui n'ont pas bougé. */
  const place = (parent: string | null, nodes: Array<Pick<TreeNode, 'kind' | 'id'>>) =>
    nodes.forEach(({ kind, id }, i) => {
      const node = find(kind, id);
      const order = (i + 1) * 10;
      if (!node || node.parent !== parent || node.order !== order) write(kind, id, { parent, order });
    });

  if (command.type === 'reset') {
    if (!command.kind || !command.id) {
      if (!can(policy, roles, 'arrange', scope)) return fail('FORBIDDEN');
      return { ok: true, layer: { regions: {}, elements: {} } };
    }
    if (!allowed('arrange', command.kind, command.id)) return fail('FORBIDDEN');
    delete layer[BUCKET[command.kind]][command.id];
    return done();
  }

  if (command.type === 'create') {
    const { id, parent } = command;
    if (!isSafeId(id)) return fail('INVALID');
    if (document.regions[id]) return fail('EXISTS');
    if (!allowed('add', 'region', parent ?? id)) return fail('FORBIDDEN');
    if (parent && !find('region', parent)) return fail('NOT_FOUND');
    const siblings = childrenOf(parent);
    const order = Math.max(0, ...siblings.map((s) => s.order)) + 10;
    layer.regions[id] = { ...sanitizeNode(command.settings ?? {}), parent, order };
    return done();
  }

  if (command.type === 'remove') {
    const node = find('region', command.id);
    if (!node) return fail('NOT_FOUND');
    if (!allowed('add', 'region', node.id)) return fail('FORBIDDEN');
    // Une région proposée par une app ou posée par une couche inférieure se masque, elle ne se retire pas.
    if (context.below.regions[node.id] || context.proposal.regions[node.id]) return fail('PROPOSED');
    const siblings = childrenOf(node.parent);
    const at = siblings.indexOf(node);
    delete layer.regions[node.id];
    if (node.parent) {
      place(node.parent, [...siblings.slice(0, at), ...node.children, ...siblings.slice(at + 1)]);
    } else {
      node.children.forEach((child) => write(child.kind, child.id, { parent: null }));
    }
    return done();
  }

  const { kind, id } = command;
  const unplaced = kind === 'element' && tree.orphans.includes(id);
  const node: TreeNode | undefined =
    find(kind, id) ??
    (unplaced ? { kind, id, parent: null, order: 0, settings: document.elements[id] ?? {}, children: [] } : undefined);
  if (!node) return fail('NOT_FOUND');

  if (command.type === 'set') {
    const patch = command.patch as Record<string, unknown>;
    const clean = sanitizeNode(patch) as Record<string, any>;
    const rejected = Object.entries(patch).some(
      ([key, value]) =>
        !(key in clean) ||
        (value && typeof value === 'object' && key !== 'props'
          ? Object.keys(value).some((field) => !(field in clean[key]))
          : false),
    );
    if (!clean || rejected || 'parent' in patch || 'order' in patch || 'responsive' in patch) return fail('INVALID');
    if (!Object.keys(clean).every((family) => allowed(ACTION_BY_FAMILY[family] ?? 'arrange', kind, id)))
      return fail('FORBIDDEN');
    if (command.device) {
      const current = layer[BUCKET[kind]][id]?.responsive ?? {};
      write(kind, id, { responsive: { ...current, [command.device]: mergeNode(current[command.device], clean) } });
    } else write(kind, id, clean);
    return done();
  }

  const { parent } = command;
  const changesParent = parent !== node.parent;
  if (!allowed(changesParent ? 'move' : 'arrange', kind, id)) return fail('FORBIDDEN');
  if (kind === 'element' && !parent) {
    // Retour au registre.
    if (!isAdmin(policy, roles) && node.settings.rules?.keep) return fail('KEPT');
    write(kind, id, { parent: null });
    return done();
  }
  const target = parent ? find('region', parent) : undefined;
  if (parent && !target) return fail('NOT_FOUND');
  if (kind === 'region' && parent && pathTo(tree, 'region', parent).some((n) => n.id === id)) return fail('CYCLE');
  if (changesParent && !isAdmin(policy, roles)) {
    if (node.settings.rules?.keep) return fail('KEPT');
    const accepts = target?.settings.rules?.accepts;
    if (accepts && !accepts.some((pattern) => matchesPattern(pattern, id))) return fail('REFUSED');
  }
  const others = childrenOf(parent).filter((c) => c !== node);
  const at = Math.max(0, Math.min(command.index ?? others.length, others.length));
  place(parent, [...others.slice(0, at), node, ...others.slice(at)]);
  return done();
}

/** Résumé d'une couche modifiée, pour la confirmation avant enregistrement. */
export function summarizeChanges(before: RegionsDocument, after: RegionsDocument) {
  return (['region', 'element'] as const).flatMap((kind) => {
    const a = before[BUCKET[kind]];
    const b = after[BUCKET[kind]];
    return [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter((id) => JSON.stringify(a[id]) !== JSON.stringify(b[id]))
      .map((id) => ({
        kind,
        id,
        change: !a[id] ? ('added' as const) : !b[id] ? ('removed' as const) : ('changed' as const),
      }));
  });
}
