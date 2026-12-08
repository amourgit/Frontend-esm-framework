import type { ConfigKeyDefinition } from './types.js';

/**
 * Clés de configuration du framework. Chaque défaut reproduit la valeur historique en dur
 * (voir `singleton.test.ts`, test `defaults-unchanged`). Ajouter une clé = ajouter une ligne ici (règle C1).
 */
export const FRAMEWORK_CONFIG_KEYS: ReadonlyArray<ConfigKeyDefinition> = [
  { path: 'paths.restBase', kind: 'string', default: '/ws/rest/v1', dynamic: false, owner: 'esm-api', since: '0.1.0' },
  {
    path: 'paths.themeEndpoint',
    kind: 'string',
    default: '/api/theme',
    dynamic: false,
    owner: 'esm-theme',
    since: '0.1.0',
  },
  {
    path: 'paths.themeAppliedEndpoint',
    kind: 'string',
    default: '/api/theme/applied',
    dynamic: false,
    owner: 'esm-theme',
    since: '0.1.0',
  },
  {
    path: 'http.suppressAuthChallengeHeader',
    kind: 'string',
    nullable: true,
    default: 'Disable-WWW-Authenticate',
    dynamic: false,
    owner: 'esm-api',
    since: '0.1.0',
  },
  {
    path: 'offline.enabled',
    kind: 'boolean',
    default: false,
    dynamic: false,
    owner: 'esm-globals',
    since: '0.3.0',
    bridge: { global: 'offlineEnabled', transform: 'truthy' },
  },
  {
    path: 'offline.serviceWorker.enabled',
    kind: 'boolean',
    default: false,
    dynamic: false,
    owner: 'esm-app-shell',
    since: '0.3.0',
    bridge: { global: 'serviceWorkerEnabled', transform: 'truthy' },
  },
  {
    path: 'dev.authBypass',
    kind: 'boolean',
    default: false,
    dynamic: false,
    owner: 'esm-api',
    since: '0.3.0',
    bridge: { global: 'egenDevNoAuth', transform: 'strict-true' },
  },
  {
    path: 'dev.environment',
    kind: 'string',
    oneOf: ['development', 'production'],
    default: 'production',
    dynamic: false,
    owner: 'esm-api',
    since: '0.3.0',
    bridge: { global: 'spaEnv', transform: 'environment' },
  },
];
