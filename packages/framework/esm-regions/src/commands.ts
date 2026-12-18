/** @module @category Regions */
import { enforceFirmRules, flattenLayers, mergeDocuments, mergeNode } from './layers.js';
import { matchesPattern } from './patterns.js';
import { isSafeId, sanitizeNode, sanitizeScreen } from './schema.js';
import { nodeKey, pathTo, resolveTree } from './tree.js';
import type {
  NodeKind,
  PresentElement,
  RegionsDocument,
  RegionsNode,
  ScreenRange,
  TreeNode,
  Viewport,
} from './types.js';

// Commandes pures : elles produisent la nouvelle couche éditée. Aucune ne supprime un élément.
// `screen` : la modification ne vaut que sur cet écran. Les droits relèvent d'un service métier, pas du moteur.

export type Command =
  /** `null` force la valeur par défaut. */
  | { type: 'set'; kind: NodeKind; id: string; patch: object; screen?: string }
  /** Retire la surcharge de la couche éditée : la valeur est de nouveau héritée. */
  | { type: 'unset'; kind: NodeKind; id: string; path: string[]; screen?: string }
  /** `parent: null` : la région n'a plus de parent ; un élément retourne au registre. */
  | {
      type: 'move';
      kind: NodeKind;
      id: string;
      parent: string | null;
      index?: number;
      /** Insère avant ou après ce voisin ; l'emporte sur `index`. */
      anchor?: { kind: NodeKind; id: string; side: 'before' | 'after' };
      screen?: string;
    }
  | { type: 'create'; id: string; parent: string | null; settings?: RegionsNode }
  /** Son contenu remonte dans le parent. */
  | { type: 'remove'; id: string }
  /** Définit un écran ; `null` le retire. */
  | { type: 'screen'; name: string; range: ScreenRange | null }
  /** Sans cible : retire toute la couche. */
  | { type: 'reset'; kind?: NodeKind; id?: string };

export type CommandError =
  | 'INVALID'
  | 'NOT_FOUND'
  | 'CYCLE'
  | 'REFUSED'
  | 'KEPT'
  | 'EXISTS'
  /** Sortirait d'une région en bloc (`rules.block`). */
  | 'BLOCKED'
  /** Toucherait à la structure d'une région gelée (`rules.lock`). */
  | 'LOCKED'
  /** Désactiverait une règle ferme déclarée par une app. */
  | 'PROTECTED';

export interface CommandContext {
  /** Couches sous la couche éditée (propositions comprises). */
  below: readonly RegionsDocument[];
  layer: RegionsDocument;
  viewport: Viewport;
  elements?: readonly PresentElement[];
  defaultRegion?: string;
  /** Propositions des apps : leurs règles `block` et `lock` sont fermes. */
  firm?: readonly RegionsDocument[];
}

export type CommandResult = { ok: true; layer: RegionsDocument } | { ok: false; error: CommandError };

const BUCKET = { region: 'regions', element: 'elements' } as const;
type Plain = Record<string, any>;
const isFamily = (key: string, value: unknown) =>
  !!value && typeof value === 'object' && !Array.isArray(value) && key !== 'props' && key !== 'rule';

export function applyCommand(command: Command, context: CommandContext): CommandResult {
  const layer = JSON.parse(JSON.stringify(context.layer)) as RegionsDocument;
  const fail = (error: CommandError): CommandResult => ({ ok: false, error });
  const done = (): CommandResult => ({ ok: true, layer });

  /** `null` doit survivre dans la couche : il annule un réglage d'une couche inférieure. */
  const write = (kind: NodeKind, id: string, patch: object, screen?: string) => {
    const node = (layer[BUCKET[kind]][id] ?? {}) as Plain;
    const current: Plain = screen ? (node.responsive?.[screen] ?? {}) : node;
    const next: Plain = { ...current };
    for (const [key, value] of Object.entries(patch)) {
      next[key] = isFamily(key, value) ? { ...current[key], ...(value as object) } : value;
    }
    layer[BUCKET[kind]][id] = screen ? { ...node, responsive: { ...node.responsive, [screen]: next } } : next;
  };

  const document = enforceFirmRules(flattenLayers([...context.below, context.layer], context.viewport), context.firm ?? []);
  const tree = resolveTree(document, {
    elements: context.elements,
    defaultRegion: context.defaultRegion,
    includeHidden: true,
  });
  const find = (kind: NodeKind, id: string) => tree.index.get(nodeKey(kind, id));
  /** Les régions au-dessus d'un nœud, de la plus haute à la plus proche. */
  const above = (kind: NodeKind, id: string) => pathTo(tree, kind, id).slice(0, -1);
  const inside = (region: string | null, ancestor: string) =>
    !!region && pathTo(tree, 'region', region).some((n) => n.id === ancestor);
  /** Une région gelée contient `region` (ou l'est elle-même). */
  const frozen = (region: string | null) =>
    !!region && pathTo(tree, 'region', region).some((n) => n.settings.rules?.lock);
  const childrenOf = (parent: string | null): TreeNode[] =>
    parent ? (find('region', parent)?.children ?? []) : tree.roots;

  /** Réécrit les rangs d'un conteneur, sans toucher ceux qui n'ont pas bougé. */
  const place = (parent: string | null, nodes: Array<Pick<TreeNode, 'kind' | 'id'>>, screen?: string) =>
    nodes.forEach(({ kind, id }, i) => {
      const node = find(kind, id);
      const order = (i + 1) * 10;
      if (!node || node.parent !== parent || node.order !== order) write(kind, id, { parent, order }, screen);
    });

  if (command.type === 'screen') {
    const range = command.range === null ? null : sanitizeScreen(command.range);
    if (!isSafeId(command.name) || (command.range !== null && !range)) return fail('INVALID');
    layer.screens[command.name] = range;
    return done();
  }

  if (command.type === 'reset') {
    if (!command.kind || !command.id) return { ok: true, layer: { screens: {}, regions: {}, elements: {} } };
    delete layer[BUCKET[command.kind]][command.id];
    return done();
  }

  if (command.type === 'create') {
    const { id, parent } = command;
    if (!isSafeId(id)) return fail('INVALID');
    if (document.regions[id]) return fail('EXISTS');
    if (parent && !find('region', parent)) return fail('NOT_FOUND');
    if (frozen(parent)) return fail('LOCKED');
    const accepts = parent ? find('region', parent)!.settings.rules?.accepts : undefined;
    if (accepts && !accepts.some((pattern) => matchesPattern(pattern, id))) return fail('REFUSED');
    const order = Math.max(0, ...childrenOf(parent).map((s) => s.order)) + 10;
    layer.regions[id] = { ...sanitizeNode(command.settings ?? {}), parent, order };
    return done();
  }

  if (command.type === 'remove') {
    const node = find('region', command.id);
    if (!node) return fail('NOT_FOUND');
    if (above('region', node.id).some((a) => a.settings.rules?.lock)) return fail('LOCKED');
    // `keep` : la région ne disparaît pas, et ne fait pas sortir de sa région ce qu'elle contient (le contenu remonte).
    if (node.settings.rules?.keep || node.children.some((child) => child.settings.rules?.keep)) return fail('KEPT');
    const siblings = childrenOf(node.parent);
    const at = siblings.indexOf(node);
    // Définie plus bas (app, couche inférieure) : on la marque retirée ; sinon on l'efface.
    if (context.below.some((below) => below.regions[node.id])) layer.regions[node.id] = { deleted: true };
    else delete layer.regions[node.id];
    if (node.parent) place(node.parent, [...siblings.slice(0, at), ...node.children, ...siblings.slice(at + 1)]);
    else node.children.forEach((child) => write(child.kind, child.id, { parent: null }));
    return done();
  }

  const { kind, id, screen } = command;
  if (screen !== undefined && !isSafeId(screen)) return fail('INVALID');

  if (command.type === 'unset') {
    const node = layer[BUCKET[kind]][id] as Plain | undefined;
    let target: Plain | undefined = screen ? node?.responsive?.[screen] : node;
    for (const key of command.path.slice(0, -1)) target = target?.[key];
    const last = command.path[command.path.length - 1];
    if (!target || !Object.prototype.hasOwnProperty.call(target, last)) return { ok: true, layer: context.layer };
    delete target[last];
    return done();
  }

  const node: TreeNode | undefined =
    find(kind, id) ??
    (kind === 'element' && tree.orphans.includes(id)
      ? { kind, id, parent: null, order: 0, settings: document.elements[id] ?? {}, children: [] }
      : undefined);
  if (!node) return fail('NOT_FOUND');

  if (command.type === 'set') {
    const patch = command.patch as Plain;
    const firm = mergeDocuments(...(context.firm ?? []))[BUCKET[kind]][id]?.rules;
    const weakens =
      !!firm &&
      !!patch.rules &&
      typeof patch.rules === 'object' &&
      (['block', 'lock'] as const).some((key) => key in patch.rules && firm[key] === true && patch.rules[key] !== true);
    if (weakens) return fail('PROTECTED');
    const clean = sanitizeNode(patch) as Plain | null;
    const rejected =
      !clean ||
      ['parent', 'order', 'responsive', 'deleted'].some((key) => key in patch) ||
      Object.entries(patch).some(
        ([key, value]) =>
          !(key in clean) || (isFamily(key, value) && Object.keys(value).some((field) => !(field in clean[key]))),
      );
    if (rejected) return fail('INVALID');
    write(kind, id, clean!, screen);
    return done();
  }

  const { parent } = command;
  const changesParent = parent !== node.parent;
  if (changesParent && node.settings.rules?.keep) return fail('KEPT');
  // Chaque région applique sa règle sur ce qu'elle contient : on ne regarde que les régions au-dessus du nœud.
  const parents = above(kind, id);
  if (parents.some((a) => a.settings.rules?.lock) || (parent !== null && frozen(parent))) return fail('LOCKED');
  if (parents.some((a) => a.settings.rules?.block && !inside(parent, a.id))) return fail('BLOCKED');
  if (kind === 'element' && !parent) {
    write(kind, id, { parent: null }, screen);
    return done();
  }
  const target = parent ? find('region', parent) : undefined;
  if (parent && !target) return fail('NOT_FOUND');
  if (kind === 'region' && parent && pathTo(tree, 'region', parent).some((n) => n.id === id)) return fail('CYCLE');
  const accepts = target?.settings.rules?.accepts;
  if (changesParent && accepts && !accepts.some((pattern) => matchesPattern(pattern, id))) return fail('REFUSED');
  const others = childrenOf(parent).filter((c) => c !== node);
  const { anchor } = command;
  const beside = anchor ? others.findIndex((c) => c.kind === anchor.kind && c.id === anchor.id) : -1;
  const at =
    beside >= 0
      ? beside + (anchor!.side === 'after' ? 1 : 0)
      : Math.max(0, Math.min(command.index ?? others.length, others.length));
  place(parent, [...others.slice(0, at), node, ...others.slice(at)], screen);
  return done();
}

/** Résumé d'une couche modifiée, pour la confirmation avant enregistrement. */
export function summarizeChanges(before: RegionsDocument, after: RegionsDocument) {
  return (['screen', 'region', 'element'] as const).flatMap((kind) => {
    const bucket = kind === 'screen' ? 'screens' : BUCKET[kind];
    const a: Plain = before[bucket];
    const b: Plain = after[bucket];
    return [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .filter((id) => JSON.stringify(a[id]) !== JSON.stringify(b[id]))
      .map((id) => ({
        kind,
        id,
        change: !(id in a) ? ('added' as const) : !(id in b) ? ('removed' as const) : ('changed' as const),
      }));
  });
}
