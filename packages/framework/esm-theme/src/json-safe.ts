/** Contrôle de « JSON pur » pour les données conservées mais jamais rendues (métadonnées, extensions). */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_KEY_LENGTH = 128;
const MAX_STRING_LENGTH = 16384;

/** null si la valeur est du JSON pur et sans danger (profondeur, clés, nombres, chaînes bornés), sinon le motif. */
export function jsonProblem(value: unknown, maxDepth = 8, path = ''): string | null {
  if (value === null || typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? null : `${path || 'valeur'} : nombre fini attendu`;
  if (typeof value === 'string')
    return value.length <= MAX_STRING_LENGTH
      ? null
      : `${path || 'valeur'} : chaîne trop longue (${MAX_STRING_LENGTH} max)`;
  if (maxDepth <= 0) return `${path || 'valeur'} : trop profond`;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const p = jsonProblem(value[i], maxDepth - 1, `${path}[${i}]`);
      if (p) return p;
    }
    return null;
  }
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k) || k.length === 0 || k.length > MAX_KEY_LENGTH)
        return `${path ? `${path}.` : ''}${k.slice(0, 40)} : nom de clé refusé`;
      const p = jsonProblem(v, maxDepth - 1, path ? `${path}.${k}` : k);
      if (p) return p;
    }
    return null;
  }
  return `${path || 'valeur'} : type non JSON`;
}
