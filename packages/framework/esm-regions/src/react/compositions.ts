import { useEffect } from 'react';
import { getCompositionStore } from '@egen-civitas/esm-extensions';
import type { RegionSystem } from '../system.js';

/**
 * Branche le registre de compositions sur le système : la sous-arborescence de chaque app enrichit l'arbre global,
 * à toute profondeur, et suit ses ajouts et retraits. Un seul abonnement par système, quel que soit le nombre de
 * fournisseurs.
 */
const attached = new WeakMap<RegionSystem, { count: number; stop: () => void }>();

export function useCompositions(system: RegionSystem): void {
  useEffect(() => {
    let entry = attached.get(system);
    if (!entry) {
      const store = getCompositionStore();
      const proposed = new Map<string, () => void>();
      const sync = (sources: Record<string, unknown>, ranks: Record<string, number>) => {
        for (const [source, remove] of proposed) {
          if (!(source in sources)) {
            remove();
            proposed.delete(source);
          }
        }
        for (const [source, document] of Object.entries(sources)) {
          proposed.get(source)?.();
          proposed.set(source, system.propose(`composition:${source}`, document, ranks[source] ?? 0));
        }
      };
      sync(store.getState().sources, store.getState().ranks);
      const unsubscribe = store.subscribe((state, previous) => {
        if (state.sources !== previous.sources || state.ranks !== previous.ranks) sync(state.sources, state.ranks);
      });
      entry = {
        count: 0,
        stop: () => {
          unsubscribe();
          proposed.forEach((remove) => remove());
          proposed.clear();
        },
      };
      attached.set(system, entry);
    }
    entry.count += 1;
    const current = entry;
    return () => {
      current.count -= 1;
      if (current.count === 0) {
        current.stop();
        attached.delete(system);
      }
    };
  }, [system]);
}
