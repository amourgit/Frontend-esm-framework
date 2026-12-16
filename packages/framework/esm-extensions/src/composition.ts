/** @module @category Extension */
import { createGlobalStore, getGlobalStore } from '@egen-civitas/esm-state';

/**
 * Le seul conduit des contributions à l'arbre de régions. Une extension qui déclare `meta.region` ou `meta.regions`
 * sans nommer de slot y est attachée d'office : l'app décrit où elle se place, pas dans quel slot.
 */
export const COMPOSITION_SLOT = 'region-slot';

/** Fragments de composition bruts, par source (app). Le moteur de régions les nettoie et les applique. */
export interface CompositionStore {
  sources: Record<string, unknown>;
}

createGlobalStore<CompositionStore>('compositions', { sources: {} });
const store = () => getGlobalStore<CompositionStore>('compositions', { sources: {} });

export const getCompositionStore = store;

/**
 * Enregistre la sous-arborescence proposée par une source (document de régions : `screens`, `regions`, `elements`).
 * Rend la fonction qui la retire. Une source qui se ré-enregistre remplace sa proposition.
 */
export function registerComposition(source: string, document: unknown): () => void {
  store().setState({ sources: { ...store().getState().sources, [source]: document } });
  return () => {
    const { [source]: _removed, ...rest } = store().getState().sources;
    store().setState({ sources: rest });
  };
}

/** Une extension sans slot qui déclare `meta.region(s)` est posée dans l'arbre de régions. */
export function declaresComposition(meta: unknown): boolean {
  return !!meta && typeof meta === 'object' && ('region' in meta || 'regions' in meta);
}
