import { useEffect } from 'react';
import { getPageHostStore } from '@egen-civitas/esm-extensions';
import type { RegionSystem } from '../system.js';

/** Les nœuds permanents des pages deviennent des éléments plaçables ; une région les adopte sans les démonter. */
export function usePageHosts(system: RegionSystem): void {
  useEffect(() => {
    const store = getPageHostStore();
    const sync = () =>
      system.setElements(
        Object.values(store.getState().hosts).map((h) => ({ id: h.id, label: h.label, app: h.app })),
        'pages',
      );
    sync();
    return store.subscribe(sync);
  }, [system]);
}

/** L'adresse suit la navigation (single-spa et historique) : les règles de route se réévaluent. */
export function useLocationRules(system: RegionSystem): void {
  useEffect(() => {
    const update = () => system.setLocation(window.location.pathname);
    update();
    window.addEventListener('single-spa:routing-event', update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener('single-spa:routing-event', update);
      window.removeEventListener('popstate', update);
    };
  }, [system]);
}
