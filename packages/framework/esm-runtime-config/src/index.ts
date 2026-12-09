/**
 * @module @category Configuration
 * Configuration d'exécution du framework (ADR-12). Le Core configure, surcharge ou remplace ; le framework ne contient aucune valeur décidable par le Core.
 */
import { createConfigStore } from './config.js';
import { createEnvBridge } from './bridge.js';
import { FRAMEWORK_CONFIG_KEYS } from './keys.js';
import type {
  ConfigureOptions,
  DeepPartial,
  DeepReadonly,
  EffectiveConfigurationEntry,
  FrameworkConfig,
} from './types.js';

const store = createConfigStore<FrameworkConfig>(FRAMEWORK_CONFIG_KEYS);
const envBridge = createEnvBridge(store, FRAMEWORK_CONFIG_KEYS, () =>
  typeof window === 'undefined' ? undefined : (window as unknown as Record<string, unknown>),
);

/**
 * Applique des valeurs de configuration. Atomique : une clé inconnue ou invalide lève une erreur et rien n'est appliqué.
 * Priorité (la plus forte d'abord) : `core-code`, `core-runtime`, `env-bridge`, valeur par défaut.
 * @example configureFramework({ paths: { restBase: '/api/v2' } })
 */
export function configureFramework(partial: DeepPartial<FrameworkConfig>, options?: ConfigureOptions): void {
  store.configure(partial, options);
}

/** Configuration effective, gelée en profondeur. */
export function getFrameworkConfig(): DeepReadonly<FrameworkConfig> {
  envBridge.sync();
  return store.get();
}

/** Pour chaque clé : valeur effective, source et caractère dynamique. */
export function getEffectiveConfiguration(): ReadonlyArray<EffectiveConfigurationEntry> {
  envBridge.sync();
  return store.effective();
}

/** S'abonne aux changements effectifs d'une clé. Retourne la fonction de désabonnement. */
export function onFrameworkConfigChange(path: string, listener: (value: unknown) => void): () => void {
  envBridge.sync();
  return store.onChange(path, listener);
}

/** Verrouille les clés statiques (appelé par le shell au démarrage). Idempotent. */
export function lockFrameworkConfig(): void {
  store.lock();
}

export function isFrameworkConfigLocked(): boolean {
  return store.isLocked();
}

export { createConfigStore } from './config.js';
export { getHostBridgeObject } from './capabilities.js';
export { createEnvBridge, BRIDGE_TRANSFORMS } from './bridge.js';
export type { EnvBridge } from './bridge.js';
export { FRAMEWORK_CONFIG_KEYS } from './keys.js';
export type {
  BridgeTransform,
  ConfigKeyBridge,
  ConfigKeyDefinition,
  ConfigKeyKind,
  ConfigSource,
  ConfigStore,
  ConfigureOptions,
  DeepPartial,
  DeepReadonly,
  EffectiveConfigurationEntry,
  FrameworkConfig,
  WritableConfigSource,
} from './types.js';
