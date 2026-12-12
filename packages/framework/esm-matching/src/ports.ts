/** Branchement par défaut des effets sur le framework. L'application peut remplacer chaque port. */
import { navigate } from '@egen-civitas/esm-navigation';
import { getGlobalStore } from '@egen-civitas/esm-state';
import type { MatchingPorts } from './types.js';

export type MatchingStoreState = Record<string, unknown>;

/** Store alimenté par l'action `store`. Préfixé : une configuration ne peut pas écraser un store de la plateforme. */
export function getMatchingStore(name: string) {
  return getGlobalStore<MatchingStoreState>(`egen-matching:${name}`, {});
}

/** `navigate`, `store` et `emit`. `toast` et `notify` dépendent de l'interface : l'application les fournit. */
export const frameworkPorts: MatchingPorts = {
  navigate: (to) => navigate({ to }),
  store: ({ name, key, value, mode }) => {
    getMatchingStore(name).setState((state) => {
      const previous = Object.prototype.hasOwnProperty.call(state, key) ? state[key] : undefined;
      return { [key]: mode === 'append' ? [...(Array.isArray(previous) ? previous : []), value] : value };
    });
  },
  emit: (event, detail) => {
    globalThis.dispatchEvent?.(new CustomEvent(`egen-matching:${event}`, { detail }));
  },
};
