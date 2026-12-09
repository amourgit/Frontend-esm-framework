/**
 * Pont d'environnement (ADR-14) : les globales `window` posées au démarrage par le shell deviennent la source
 * « env-bridge » des clés qui les déclarent (`bridge` dans `keys.ts`). Elles restent donc fonctionnelles, mais ne sont
 * plus lues directement : les paquets passent par `getFrameworkConfig()`.
 *
 * La synchronisation est paresseuse et idempotente : elle compare chaque globale à la dernière valeur vue et ne
 * réapplique que ce qui a changé. Une globale qui disparaît fait retomber la clé sur son défaut. Le pont ne lève jamais :
 * une valeur inconvertible est journalisée et la clé garde sa valeur.
 */
import type { BridgeTransform, ConfigKeyDefinition, ConfigStore } from './types.js';

/** Une transformation retourne la valeur de la clé, ou `undefined` pour dire « absente » (la clé retombe sur son défaut). */
export const BRIDGE_TRANSFORMS: Readonly<Record<BridgeTransform, (raw: unknown) => unknown>> = {
  truthy: (raw) => Boolean(raw),
  'strict-true': (raw) => raw === true,
  environment: (raw) => (raw === 'development' ? 'development' : 'production'),
  string: (raw) => (typeof raw === 'string' ? raw : undefined),
  target: (raw) => (raw === 'android' || raw === 'ios' ? raw : 'web'),
};

export interface EnvBridge {
  /** Relit les globales et applique les changements depuis la dernière synchronisation. */
  sync(): void;
}

export function createEnvBridge(
  store: ConfigStore<any>,
  definitions: ReadonlyArray<ConfigKeyDefinition>,
  getTarget: () => Record<string, unknown> | undefined,
): EnvBridge {
  const bridged = definitions.filter((d) => d.bridge);
  const seen = new Set<string>();
  for (const def of bridged) {
    const { global, transform } = def.bridge!;
    if (!(transform in BRIDGE_TRANSFORMS))
      throw new Error(`[egen] Transformation de pont inconnue « ${transform} » (${def.path})`);
    if (seen.has(global)) throw new Error(`[egen] Globale de pont en doublon : « ${global} » (${def.path})`);
    seen.add(global);
  }

  const last = new Map<string, unknown>();
  let first = true;

  return {
    sync() {
      const target = getTarget();
      if (!target) return;
      for (const def of bridged) {
        const { global, transform } = def.bridge!;
        const raw = target[global];
        if (!first && Object.is(last.get(global), raw)) continue;
        if (!first || raw !== undefined) {
          // Première passe : une globale absente n'a rien à retirer. Ensuite : absente = retour au défaut.
          try {
            const value = raw === undefined ? undefined : BRIDGE_TRANSFORMS[transform](raw);
            if (value === undefined) store.unset(def.path, 'env-bridge');
            else store.set(def.path, value, { source: 'env-bridge' });
          } catch (error) {
            console.error(`[egen] Globale « ${global} » inutilisable pour la clé « ${def.path} »`, error);
          }
        }
        last.set(global, raw);
      }
      first = false;
    },
  };
}
