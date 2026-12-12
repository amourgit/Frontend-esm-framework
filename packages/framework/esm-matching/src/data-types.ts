import { isPlainObject } from './input.js';
import type { DataType, DataTypeResult } from './types.js';

const ok = (value: unknown): DataTypeResult => ({ ok: true, value });
const fail: DataTypeResult = { ok: false };

const strict = (name: string, test: (value: unknown) => boolean): DataType => ({
  name,
  parse: (value) => (test(value) ? ok(value) : fail),
});

const toNumber = (value: unknown, coerce: boolean): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (!coerce || typeof value !== 'string' || !/^\s*-?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?\s*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})([T ]\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** Date valide à partir d'une `Date` ou d'une chaîne ISO 8601 ; refuse les jours inexistants (31 février). */
export function parseDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string') return null;
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const builtInDataTypes: ReadonlyArray<DataType> = [
  strict('unknown', () => true),
  {
    name: 'string',
    parse: (value, { coerce }) => {
      if (typeof value === 'string') return ok(value);
      return coerce && (typeof value === 'number' || typeof value === 'boolean') ? ok(String(value)) : fail;
    },
  },
  {
    name: 'number',
    parse: (value, { coerce }) => {
      const parsed = toNumber(value, coerce);
      return parsed === null ? fail : ok(parsed);
    },
  },
  {
    name: 'integer',
    parse: (value, { coerce }) => {
      const parsed = toNumber(value, coerce);
      return parsed === null || !Number.isSafeInteger(parsed) ? fail : ok(parsed);
    },
  },
  {
    name: 'boolean',
    parse: (value, { coerce }) => {
      if (typeof value === 'boolean') return ok(value);
      if (coerce && (value === 'true' || value === 'false')) return ok(value === 'true');
      return fail;
    },
  },
  {
    name: 'date',
    parse: (value) => {
      const date = parseDate(value);
      return date ? ok(date) : fail;
    },
  },
  strict('array', Array.isArray),
  strict('object', isPlainObject),
  strict('email', (v) => typeof v === 'string' && v.length <= 254 && /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/.test(v)),
  strict('url', (v) => {
    if (typeof v !== 'string') return false;
    try {
      return ['http:', 'https:'].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }),
  strict(
    'uuid',
    (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),
  ),
];
