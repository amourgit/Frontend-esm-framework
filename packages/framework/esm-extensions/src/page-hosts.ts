/** @module @category Extension */
import { createGlobalStore, getGlobalStore } from '@egen-civitas/esm-state';

/** Nœud racine permanent d'une page : créé une fois, adopté par une région, déplacé sans jamais être démonté. */
export interface PageHost {
  id: string;
  node: HTMLElement;
  app: string;
  label: string;
}

export interface PageHostStore {
  hosts: Record<string, PageHost>;
}

createGlobalStore<PageHostStore>('pageHosts', { hosts: {} });
export const getPageHostStore = () => getGlobalStore<PageHostStore>('pageHosts', { hosts: {} });

export function registerPageHost(host: PageHost): () => void {
  const store = getPageHostStore();
  store.setState({ hosts: { ...store.getState().hosts, [host.id]: host } });
  return () => {
    const { [host.id]: _removed, ...rest } = store.getState().hosts;
    store.setState({ hosts: rest });
  };
}

export const getPageHost = (id: string): PageHost | undefined => getPageHostStore().getState().hosts[id];
