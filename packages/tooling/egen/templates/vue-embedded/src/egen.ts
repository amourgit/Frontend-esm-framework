import type { ConnectOptions } from '@egen-civitas/sdk';

/**
 * Connexion à EGEN. `hostOrigins` : origines EXACTES du Shell (jamais `*`). Hors Shell (page ouverte seule), l'app passe
 * automatiquement en mode autonome : le même code fonctionne avec ou sans EGEN.
 */
export const egenOptions: ConnectOptions = {
  moduleName: '__NAME__',
  hostOrigins: [import.meta.env.VITE_EGEN_SHELL_ORIGIN ?? 'http://localhost:8081'],
  capabilities: ['tenant', 'locale', 'navigation', 'lifecycle', 'notifications'],
  required: ['navigation'],
};
