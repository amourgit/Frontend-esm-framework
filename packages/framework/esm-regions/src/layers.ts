/** @module @category Regions */
import { matchingScreens } from './screens.js';
import { emptyDocument, isObject } from './schema.js';
import type { RegionsDocument, RegionsNode, Viewport } from './types.js';

// Propositions des apps, puis surcharges. Chaque couche n'enregistre que ses différences. La couche la plus haute
// gagne TOUJOURS : son réglage général l'emporte même sur un réglage par écran d'une couche inférieure.

export type LayerScope = 'organization' | 'dimension' | 'user';
export const DEFAULT_LAYER_ORDER: readonly LayerScope[] = ['organization', 'dimension', 'user'];

export interface LayerContext {
  organization?: string;
  dimension?: string;
  user?: string;
}

export const layerKey = (scope: LayerScope, id: string) => `${scope}:${id}`;

export function layerKeys(context: LayerContext, order: readonly LayerScope[] = DEFAULT_LAYER_ORDER): string[] {
  return order.flatMap((scope) => (context[scope] ? [layerKey(scope, context[scope]!)] : []));
}

/** Clés dont la valeur se remplace en bloc. */
const ATOMIC = new Set(['rule', 'props']);

/** Fusion récursive des objets ; les tableaux remplacent ; `null` retire la clé (sauf `parent`, où il détache). */
function mergeValues(base: unknown, top: unknown): unknown {
  if (!isObject(top)) return top;
  const out: Record<string, unknown> = isObject(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(top)) {
    if (value === null && key !== 'parent') delete out[key];
    else out[key] = ATOMIC.has(key) ? value : mergeValues(out[key], value);
  }
  return out;
}

export const mergeNode = (base: RegionsNode | undefined, top: object): RegionsNode =>
  mergeValues(base ?? {}, top) as RegionsNode;

/** Fusionne des documents sans appliquer les écrans (propositions de plusieurs apps). */
export function mergeDocuments(...documents: RegionsDocument[]): RegionsDocument {
  const out = emptyDocument();
  for (const document of documents) {
    Object.assign(out.screens, document.screens);
    for (const bucket of ['regions', 'elements'] as const) {
      for (const [id, node] of Object.entries(document[bucket])) out[bucket][id] = mergeNode(out[bucket][id], node);
    }
  }
  return out;
}

/** Le document effectif sur un écran : couche par couche, le général puis les écrans qui correspondent. */
export function flattenLayers(layers: readonly RegionsDocument[], viewport: Viewport): RegionsDocument {
  const out = emptyDocument();
  for (const layer of layers) Object.assign(out.screens, layer.screens);
  for (const layer of layers) {
    for (const bucket of ['regions', 'elements'] as const) {
      for (const [id, node] of Object.entries(layer[bucket])) {
        const { responsive = {}, ...general } = node;
        let merged = mergeNode(out[bucket][id], general);
        for (const key of matchingScreens(Object.keys(responsive), out.screens, viewport)) {
          merged = mergeNode(merged, responsive[key]);
        }
        out[bucket][id] = merged;
      }
    }
  }
  return out;
}

/**
 * Règles fermes : `block` et `lock` déclarés par une app (proposition) ne peuvent pas être désactivés par une
 * couche supérieure. L'app fige ainsi sa région en connaissance de cause ; la couche la plus haute garde le
 * dernier mot sur tout le reste.
 */
export function enforceFirmRules(document: RegionsDocument, firm: readonly RegionsDocument[]): RegionsDocument {
  if (!firm.length) return document;
  const wanted = mergeDocuments(...firm).regions;
  let out = document;
  for (const [id, node] of Object.entries(wanted)) {
    const current = out.regions[id];
    if (!current) continue;
    for (const key of ['block', 'lock'] as const) {
      if (node.rules?.[key] === true && current.rules?.[key] !== true) {
        if (out === document) out = { ...document, regions: { ...document.regions } };
        out.regions[id] = { ...out.regions[id], rules: { ...out.regions[id].rules, [key]: true } };
      }
    }
  }
  return out;
}
