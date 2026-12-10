/**
 * Registre de services remplaçables (ports), niveau 2 de la configurabilité (règle C2, FW-24).
 *
 * Un service est un OBJET (jamais une fonction) défini par le framework avec une implémentation par défaut. Le Core peut :
 *  - la **remplacer** : `overrideService(token, { ... })` ;
 *  - l'**envelopper** : `overrideService(token, (previous) => ({ ... }))`, en gardant le comportement par défaut.
 *
 * Interdire les fonctions comme implémentation lève l'ambiguïté « remplacer ou envelopper » : une fonction passée à
 * `overrideService` est toujours une enveloppe. Les surcharges s'empilent dans l'ordre des appels ; chacune retourne son
 * annulation, qui reconstruit la chaîne. Les services sont consultés à chaque appel (`getService`), jamais mis en cache
 * par le consommateur, pour que une surcharge tardive s'applique.
 */

export interface ServiceToken<T> {
  readonly id: string;
  /** Marqueur de type uniquement ; jamais défini à l'exécution. */
  readonly _type?: T;
}

export interface ServiceInfo {
  readonly id: string;
  readonly overridden: boolean;
  /** Auteur déclaré de la surcharge la plus récente. */
  readonly by?: string;
}

export interface OverrideOptions {
  /** Nom de l'auteur de la surcharge, affiché par `listServices()`. */
  by?: string;
}

export interface ServiceRegistry {
  define<T extends object>(id: string, defaultImpl: T): ServiceToken<T>;
  get<T>(token: ServiceToken<T> | string): T;
  override<T>(token: ServiceToken<T> | string, impl: T | ((previous: T) => T), options?: OverrideOptions): () => void;
  list(): ReadonlyArray<ServiceInfo>;
}

interface Layer {
  readonly impl: unknown;
  readonly by?: string;
}

interface Entry {
  readonly id: string;
  readonly defaultImpl: object;
  readonly layers: Layer[];
  resolved?: object;
}

const isServiceObject = (v: unknown): v is object => typeof v === 'object' && v !== null;

export function createServiceRegistry(): ServiceRegistry {
  const entries = new Map<string, Entry>();

  const knownIds = () => [...entries.keys()].sort().join(', ') || '(aucun)';
  const unknownService = (id: string) =>
    new Error(`[egen] Service inconnu « ${id} ». Services définis : ${knownIds()}`);
  const requireObject: (id: string, value: unknown, what: string) => asserts value is object = (id, value, what) => {
    if (!isServiceObject(value)) {
      throw new Error(
        `[egen] ${what} du service « ${id} » doit être un objet (pas une fonction ni une valeur simple).`,
      );
    }
  };

  const entryOf = (token: ServiceToken<unknown> | string): Entry => {
    const id = typeof token === 'string' ? token : token.id;
    const entry = entries.get(id);
    if (!entry) throw unknownService(id);
    return entry;
  };

  /**
   * Calcule l'implémentation effective. `strict` : une couche en échec lève (au moment d'une surcharge, l'appelant doit le
   * savoir). Sinon (reconstruction après annulation) la couche est ignorée et l'erreur journalisée : un service ne doit
   * jamais devenir indisponible.
   */
  const resolve = (entry: Entry, strict: boolean): object => {
    let value: object = entry.defaultImpl;
    for (const layer of entry.layers) {
      try {
        const next = typeof layer.impl === 'function' ? (layer.impl as (p: object) => unknown)(value) : layer.impl;
        requireObject(entry.id, next, 'L’implémentation retournée par la surcharge');
        value = next;
      } catch (error) {
        if (strict) throw error;
        console.error(`[egen] Surcharge ignorée pour le service « ${entry.id} »`, error);
      }
    }
    return value;
  };

  return {
    define<T extends object>(id: string, defaultImpl: T): ServiceToken<T> {
      if (typeof id !== 'string' || !id.trim()) throw new Error('[egen] Un service exige un identifiant non vide.');
      requireObject(id, defaultImpl, 'L’implémentation par défaut');
      const existing = entries.get(id);
      if (existing) {
        if (existing.defaultImpl === defaultImpl) return { id };
        throw new Error(`[egen] Service « ${id} » déjà défini avec une autre implémentation par défaut.`);
      }
      entries.set(id, { id, defaultImpl, layers: [] });
      return { id };
    },

    get<T>(token: ServiceToken<T> | string): T {
      const entry = entryOf(token);
      return (entry.resolved ??= resolve(entry, false)) as T;
    },

    override<T>(
      token: ServiceToken<T> | string,
      impl: T | ((previous: T) => T),
      options?: OverrideOptions,
    ): () => void {
      const entry = entryOf(token);
      if (typeof impl !== 'function') requireObject(entry.id, impl, 'La surcharge');
      const layer: Layer = { impl, by: options?.by };
      entry.layers.push(layer);
      try {
        entry.resolved = resolve(entry, true);
      } catch (error) {
        entry.layers.pop();
        entry.resolved = undefined;
        throw error;
      }
      return () => {
        const index = entry.layers.indexOf(layer);
        if (index === -1) return;
        entry.layers.splice(index, 1);
        entry.resolved = undefined; // recalculé au prochain `get`
      };
    },

    list(): ReadonlyArray<ServiceInfo> {
      return [...entries.values()]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((entry) => {
          const top = entry.layers[entry.layers.length - 1];
          return top
            ? { id: entry.id, overridden: true, ...(top.by ? { by: top.by } : {}) }
            : { id: entry.id, overridden: false };
        });
    },
  };
}
