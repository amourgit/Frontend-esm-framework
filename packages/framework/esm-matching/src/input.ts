/** Copie défensive des données et lecture sûre des chemins. */

export const FORBIDDEN_KEYS: ReadonlySet<string> = new Set(['__proto__', 'prototype', 'constructor']);

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Copie gelée : objets simples, listes, primitives et dates sont copiés ; les autres objets (File, Blob, instances de
 * classes) sont conservés par référence. Les clés interdites sont ignorées. Cycle ou taille excessive : erreur.
 */
export function snapshot<T>(value: T, maxNodes: number): T {
  let count = 0;
  const open = new Set<object>();
  const visit = (current: unknown, depth: number): unknown => {
    if (++count > maxNodes || depth > 64) throw new Error('donnée trop grande ou trop profonde');
    if (current instanceof Date) return new Date(current.getTime());
    if (!Array.isArray(current) && !isPlainObject(current)) return current;
    if (open.has(current)) throw new Error('donnée cyclique');
    open.add(current);
    let copy: unknown;
    if (Array.isArray(current)) {
      if (current.length > maxNodes) throw new Error('donnée trop grande ou trop profonde');
      copy = current.map((item) => visit(item, depth + 1));
    } else {
      const target: Record<string, unknown> = {};
      for (const key of Object.keys(current)) {
        if (!FORBIDDEN_KEYS.has(key)) target[key] = visit(current[key], depth + 1);
      }
      copy = target;
    }
    open.delete(current);
    return Object.freeze(copy);
  };
  return visit(value, 0) as T;
}

export function toSegments(path: string | ReadonlyArray<string | number>): string[] {
  const segments = typeof path === 'string' ? path.split('.') : path.map(String);
  if (!segments.length || segments.some((s) => s === '' || FORBIDDEN_KEYS.has(s))) {
    throw new Error(`chemin invalide « ${segments.join('.')} »`);
  }
  return segments;
}

/** Lit uniquement les propriétés propres. `undefined` si le chemin n'existe pas. */
export function readPath(source: unknown, segments: ReadonlyArray<string>): unknown {
  let current = source;
  for (const segment of segments) {
    if (current === null || typeof current !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(current, segment)) return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]))
  );
}
