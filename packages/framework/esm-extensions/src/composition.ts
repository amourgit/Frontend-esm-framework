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
  /** Rang de chaque source : le plus haut l'emporte en cas de réglage contradictoire (défaut 0, au niveau des apps). */
  ranks: Record<string, number>;
}

const initial = (): CompositionStore => ({ sources: {}, ranks: {} });
createGlobalStore<CompositionStore>('compositions', initial());
const store = () => getGlobalStore<CompositionStore>('compositions', initial());

export const getCompositionStore = store;

/**
 * Enregistre la sous-arborescence proposée par une source (document de régions : `screens`, `regions`, `elements`).
 * Rend la fonction qui la retire. Une source qui se ré-enregistre remplace sa proposition. `rank` : une disposition par
 * défaut se pose à un rang négatif pour que toute app, déploiement ou utilisateur puisse la surcharger.
 */
export function registerComposition(source: string, document: unknown, rank = 0): () => void {
  const state = store().getState();
  store().setState({ sources: { ...state.sources, [source]: document }, ranks: { ...state.ranks, [source]: rank } });
  return () => {
    const { sources, ranks } = store().getState();
    const { [source]: _removed, ...rest } = sources;
    const { [source]: _rank, ...restRanks } = ranks;
    store().setState({ sources: rest, ranks: restRanks });
  };
}

/** Une extension sans slot qui déclare `meta.region(s)` est posée dans l'arbre de régions. */
export function declaresComposition(meta: unknown): boolean {
  return !!meta && typeof meta === 'object' && ('region' in meta || 'regions' in meta);
}
