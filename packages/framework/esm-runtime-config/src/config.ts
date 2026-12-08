import type {
  ConfigKeyDefinition,
  ConfigSource,
  ConfigStore,
  ConfigureOptions,
  DeepPartial,
  DeepReadonly,
  EffectiveConfigurationEntry,
} from './types.js';

const RANK: Record<ConfigSource, number> = { default: 0, 'env-bridge': 1, 'core-runtime': 2, 'core-code': 3 };
const WRITABLE: ReadonlyArray<ConfigSource> = ['env-bridge', 'core-runtime', 'core-code'];
const DESCENDING: ReadonlyArray<ConfigSource> = ['core-code', 'core-runtime', 'env-bridge', 'default'];

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as object)) deepFreeze(v);
  }
  return value;
}

const clone = <T>(v: T): T => (Array.isArray(v) ? (v.slice() as T) : isPlain(v) ? ({ ...v } as T) : v);
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Valide une valeur selon sa définition ; retourne un message d'erreur ou `null`. */
function check(def: ConfigKeyDefinition, v: unknown): string | null {
  if (v === null) return def.nullable ? null : `« ${def.path} » n'accepte pas null (attendu : ${def.kind})`;
  switch (def.kind) {
    case 'string':
      if (typeof v !== 'string') return `« ${def.path} » : attendu string, reçu ${typeof v}`;
      if (def.oneOf && !def.oneOf.includes(v))
        return `« ${def.path} » : valeur « ${v} » invalide, attendu l'une de : ${def.oneOf.join(', ')}`;
      return null;
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v))
        return `« ${def.path} » : attendu number fini, reçu ${String(v)}`;
      if (def.min !== undefined && v < def.min) return `« ${def.path} » : doit être >= ${def.min}`;
      if (def.max !== undefined && v > def.max) return `« ${def.path} » : doit être <= ${def.max}`;
      return null;
    case 'boolean':
      return typeof v === 'boolean' ? null : `« ${def.path} » : attendu boolean, reçu ${typeof v}`;
    case 'string[]':
      return Array.isArray(v) && v.every((x) => typeof x === 'string') ? null : `« ${def.path} » : attendu string[]`;
    case 'record':
      return isPlain(v) && Object.values(v).every((x) => typeof x === 'string')
        ? null
        : `« ${def.path} » : attendu un objet de chaînes (Record<string, string>)`;
  }
}

/**
 * Crée un magasin de configuration à partir de définitions de clés.
 * Le framework en possède un seul (voir `index.ts`) ; la fabrique sert aux tests et aux outils.
 */
export function createConfigStore<T = Record<string, any>>(
  definitions: ReadonlyArray<ConfigKeyDefinition>,
): ConfigStore<T> {
  const byPath = new Map<string, ConfigKeyDefinition>();
  const prefixes = new Set<string>();
  for (const def of definitions) {
    if (byPath.has(def.path)) throw new Error(`[egen] Définition de configuration en doublon : « ${def.path} »`);
    byPath.set(def.path, def);
    const parts = def.path.split('.');
    for (let i = 1; i < parts.length; i++) prefixes.add(parts.slice(0, i).join('.'));
    const problem = check(def, def.default);
    if (problem) throw new Error(`[egen] Défaut invalide : ${problem}`);
  }
  for (const p of prefixes) {
    if (byPath.has(p)) throw new Error(`[egen] Le chemin « ${p} » est à la fois une clé et un préfixe d'une autre clé`);
  }
  const validPaths = [...byPath.keys()].sort();

  const layers: Record<ConfigSource, Map<string, unknown>> = {
    default: new Map(),
    'env-bridge': new Map(),
    'core-runtime': new Map(),
    'core-code': new Map(),
  };
  for (const def of definitions) layers.default.set(def.path, deepFreeze(clone(def.default)));

  let locked = false;
  let snapshot: DeepReadonly<T>;
  const listeners = new Map<string, Set<(value: unknown) => void>>();

  const effectiveOf = (path: string): { value: unknown; source: ConfigSource } => {
    for (const source of DESCENDING) if (layers[source].has(path)) return { value: layers[source].get(path), source };
    throw new Error(`[egen] Configuration interne incohérente : « ${path} »`); // inatteignable : le défaut existe toujours
  };

  const unknownKey = (path: string) =>
    new Error(`[egen] Clé de configuration inconnue « ${path} ». Clés valides : ${validPaths.join(', ')}`);

  const rebuild = () => {
    const root: Plain = {};
    for (const path of validPaths) {
      const parts = path.split('.');
      let node = root;
      for (const part of parts.slice(0, -1)) node = (node[part] ??= {}) as Plain;
      node[parts[parts.length - 1]] = effectiveOf(path).value;
    }
    snapshot = deepFreeze(root) as DeepReadonly<T>;
  };
  rebuild();

  const flatten = (input: unknown, prefix: string, out: Array<[string, unknown]>) => {
    if (!isPlain(input))
      throw new Error(`[egen] La configuration doit être un objet${prefix ? ` (« ${prefix} »)` : ''}`);
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined) continue;
      const path = prefix ? `${prefix}.${key}` : key;
      if (byPath.has(path)) out.push([path, value]);
      else if (prefixes.has(path)) flatten(value, path, out);
      else throw unknownKey(path);
    }
  };

  const resolveSource = (value: ConfigSource | undefined): ConfigSource => {
    const source = value ?? 'core-code';
    if (source === 'default')
      throw new Error("[egen] La source « default » est réservée aux valeurs d'origine du framework");
    if (!WRITABLE.includes(source)) throw new Error(`[egen] Source de configuration inconnue « ${String(source)} »`);
    return source;
  };

  const notify = (changed: string[]) => {
    for (const path of changed) {
      const value = effectiveOf(path).value;
      for (const fn of [...(listeners.get(path) ?? [])]) {
        try {
          fn(value);
        } catch (error) {
          console.error(`[egen] Abonné de configuration « ${path} » en échec`, error);
        }
      }
    }
  };

  const refuseLocked = (path: string) =>
    console.error(
      `[egen] Clé de configuration statique « ${path} » refusée : la configuration est verrouillée (démarrage effectué).`,
    );

  const store: ConfigStore<T> = {
    configure(partial: DeepPartial<T>, options?: ConfigureOptions) {
      const source = resolveSource(options?.source);

      const entries: Array<[string, unknown]> = [];
      flatten(partial, '', entries);
      for (const [path, value] of entries) {
        const problem = check(byPath.get(path)!, value);
        if (problem) throw new Error(`[egen] Configuration invalide : ${problem}`);
      }

      const changed: string[] = [];
      for (const [path, value] of entries) {
        const def = byPath.get(path)!;
        if (locked && !def.dynamic) {
          refuseLocked(path);
          continue;
        }
        const before = effectiveOf(path).value;
        layers[source].set(path, deepFreeze(clone(value)));
        if (!same(before, effectiveOf(path).value)) changed.push(path);
      }
      if (!changed.length) return;
      rebuild();
      notify(changed);
    },
    set(path, value, options) {
      if (!byPath.has(path)) throw unknownKey(path);
      const nested: Plain = {};
      let node = nested;
      const parts = path.split('.');
      for (const part of parts.slice(0, -1)) node = (node[part] = {}) as Plain;
      node[parts[parts.length - 1]] = value;
      store.configure(nested as DeepPartial<T>, options);
    },
    unset(path, source) {
      const resolved = resolveSource(source);
      const def = byPath.get(path);
      if (!def) throw unknownKey(path);
      if (!layers[resolved].has(path)) return;
      if (locked && !def.dynamic) {
        refuseLocked(path);
        return;
      }
      const before = effectiveOf(path).value;
      layers[resolved].delete(path);
      if (same(before, effectiveOf(path).value)) return;
      rebuild();
      notify([path]);
    },
    get: () => snapshot,
    effective(): ReadonlyArray<EffectiveConfigurationEntry> {
      return validPaths.map((path) => ({ path, ...effectiveOf(path), dynamic: byPath.get(path)!.dynamic }));
    },
    onChange(path, listener) {
      if (!byPath.has(path)) throw unknownKey(path);
      let set = listeners.get(path);
      if (!set) listeners.set(path, (set = new Set()));
      set.add(listener);
      return () => void set!.delete(listener);
    },
    lock() {
      locked = true;
    },
    isLocked: () => locked,
  };
  return store;
}

export { RANK as CONFIG_SOURCE_RANK };
