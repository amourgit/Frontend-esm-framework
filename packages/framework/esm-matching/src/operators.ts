import { parseDate } from './data-types.js';
import { deepEqual, isPlainObject } from './input.js';
import { compileRegex } from './regex.js';
import type { Operator } from './types.js';

const requireArray = (params: unknown): unknown[] => {
  if (!Array.isArray(params)) throw new Error('une liste est attendue');
  return params;
};
const requireString = (params: unknown): string => {
  if (typeof params !== 'string') throw new Error('une chaîne est attendue');
  return params;
};
const requireDefined = (params: unknown): unknown => {
  if (params === undefined) throw new Error('paramètre obligatoire');
  return params;
};

/** Ramène une valeur et une borne à deux nombres comparables. Types incompatibles : erreur (donc `error`). */
function compare(value: unknown, bound: unknown): number {
  if (value instanceof Date) {
    const date = parseDate(bound);
    if (date) return value.getTime() - date.getTime();
  } else if (typeof value === 'number' && typeof bound === 'number' && Number.isFinite(bound)) {
    return value - bound;
  }
  throw new Error('comparaison impossible entre ces deux types');
}

/** Égalité ; une valeur de type date se compare aussi à une chaîne ISO. */
const same = (value: unknown, expected: unknown): boolean =>
  deepEqual(value, value instanceof Date ? parseDate(expected) : expected);

const ordered = (name: string, accept: (difference: number) => boolean): Operator => ({
  name,
  prepare: requireDefined,
  evaluate: (value, bound) => accept(compare(value, bound)),
});

const includes = (value: unknown, item: unknown): boolean => {
  if (typeof value === 'string') return value.includes(requireString(item));
  if (Array.isArray(value)) return value.some((entry) => deepEqual(entry, item));
  throw new Error('la valeur doit être une chaîne ou une liste');
};

const text = (name: string, test: (value: string, params: string) => boolean): Operator => ({
  name,
  normalizeParams: true,
  prepare: requireString,
  evaluate: (value, params) => test(requireString(value), params),
});

export const builtInOperators: ReadonlyArray<Operator> = [
  { name: 'exists', acceptsMissing: true, evaluate: (value) => value !== undefined && value !== null },
  {
    name: 'empty',
    acceptsMissing: true,
    evaluate: (value) =>
      value === undefined ||
      value === null ||
      value === '' ||
      (Array.isArray(value) && value.length === 0) ||
      (isPlainObject(value) && Object.keys(value).length === 0),
  },
  {
    name: 'equals',
    normalizeParams: true,
    prepare: requireDefined,
    evaluate: (value, expected) => same(value, expected),
  },
  {
    name: 'oneOf',
    normalizeParams: true,
    prepare: requireArray,
    evaluate: (value, list: unknown[]) => list.some((item) => same(value, item)),
  },
  { name: 'contains', normalizeParams: true, prepare: requireDefined, evaluate: includes },
  {
    name: 'containsAll',
    normalizeParams: true,
    prepare: requireArray,
    evaluate: (v, list: unknown[]) => list.every((i) => includes(v, i)),
  },
  {
    name: 'containsAny',
    normalizeParams: true,
    prepare: requireArray,
    evaluate: (v, list: unknown[]) => list.some((i) => includes(v, i)),
  },
  text('startsWith', (value, prefix) => value.startsWith(prefix)),
  text('endsWith', (value, suffix) => value.endsWith(suffix)),
  {
    name: 'regex',
    staticParams: true,
    prepare: (params, limits) => ({ regex: compileRegex(params, limits), maxLength: limits.maxRegexInputLength }),
    evaluate: (value, { regex, maxLength }: { regex: RegExp; maxLength: number }) => {
      const subject = requireString(value);
      if (subject.length > maxLength) throw new Error('texte trop long pour une expression régulière');
      return regex.test(subject);
    },
  },
  {
    name: 'length',
    prepare: (params) => {
      const { min, max, equals } = (params ?? {}) as Record<string, unknown>;
      const bounds = [min, max, equals].filter((b) => b !== undefined);
      if (!bounds.length || bounds.some((b) => !Number.isInteger(b) || (b as number) < 0)) {
        throw new Error('attendu : { min?, max?, equals? } avec des entiers positifs');
      }
      return params;
    },
    evaluate: (value, { min, max, equals }: { min?: number; max?: number; equals?: number }) => {
      if (typeof value !== 'string' && !Array.isArray(value)) throw new Error('la valeur n’a pas de longueur');
      const size = value.length;
      return (
        (min === undefined || size >= min) &&
        (max === undefined || size <= max) &&
        (equals === undefined || size === equals)
      );
    },
  },
  ordered('gt', (d) => d > 0),
  ordered('gte', (d) => d >= 0),
  ordered('lt', (d) => d < 0),
  ordered('lte', (d) => d <= 0),
  {
    name: 'between',
    prepare: (params) => {
      const { min, max } = (params ?? {}) as Record<string, unknown>;
      if (min === undefined || max === undefined) throw new Error('attendu : { min, max, exclusive? }');
      return params;
    },
    evaluate: (value, { min, max, exclusive }: { min: unknown; max: unknown; exclusive?: boolean }) => {
      const low = compare(value, min);
      const high = compare(value, max);
      return exclusive ? low > 0 && high < 0 : low >= 0 && high <= 0;
    },
  },
  {
    name: 'hasKeys',
    types: ['object', 'unknown'],
    prepare: requireArray,
    evaluate: (value, keys: string[]) => {
      if (!isPlainObject(value)) throw new Error('la valeur doit être un objet');
      return keys.every((key) => Object.prototype.hasOwnProperty.call(value, key));
    },
  },
];
