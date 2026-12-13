/** @module @category Regions */
import { emptyDocument, isObject } from './schema.js';
import type { RegionsDocument, RegionsNode } from './types.js';

// Proposition des apps, puis surcharges. Chaque couche n'enregistre que ses différences : une nouveauté livrée par
// une app reste visible chez ceux qui ont personnalisé, et « réinitialiser » = retirer une couche.

export type LayerScope = 'organization' | 'dimension' | 'role' | 'user';
export const DEFAULT_LAYER_ORDER: readonly LayerScope[] = ['organization', 'dimension', 'role', 'user'];

export interface LayerContext {
  organization?: string;
  dimension?: string;
  /** Du moins prioritaire au plus prioritaire. */
  roles?: string[];
  user?: string;
}

export const layerKey = (scope: LayerScope, id: string) => `${scope}:${id}`;

export function layerKeys(context: LayerContext, order: readonly LayerScope[] = DEFAULT_LAYER_ORDER): string[] {
  return order.flatMap((scope) => {
    const ids = scope === 'role' ? (context.roles ?? []) : [context[scope]];
    return ids.filter((id): id is string => !!id).map((id) => layerKey(scope, id));
  });
}

/** Fusion récursive des objets ; les tableaux remplacent ; `null` retire la clé (sauf `parent`, où il détache). */
function mergeValues(base: unknown, top: unknown): unknown {
  if (!isObject(top)) return top;
  const out: Record<string, unknown> = isObject(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(top)) {
    if (value === null && key !== 'parent') delete out[key];
    else out[key] = key === 'rule' || key === 'props' ? value : mergeValues(out[key], value);
  }
  return out;
}

export const mergeNode = (base: RegionsNode | undefined, top: object): RegionsNode =>
  mergeValues(base ?? {}, top) as RegionsNode;

export function mergeDocuments(...documents: RegionsDocument[]): RegionsDocument {
  const out = emptyDocument();
  for (const document of documents) {
    for (const bucket of ['regions', 'elements'] as const) {
      for (const [id, node] of Object.entries(document[bucket])) out[bucket][id] = mergeNode(out[bucket][id], node);
    }
  }
  return out;
}
