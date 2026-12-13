/** Décision commune aux deux modes : politiques, types, références, puis agrégation. */
import type { CompiledGroup, CompiledRule } from './compile.js';
import { isPlainObject, readPath, toSegments } from './input.js';
import type { InvalidPolicy, MatchingLimits, MatchOutcome, MissingPolicy, Normalizer, ReasonCode } from './types.js';

export interface Verdict {
  outcome: MatchOutcome;
  reason?: ReasonCode;
  /** Décidé par une politique (absence, mauvais type, erreur) : `negate` ne s'applique pas. */
  fixed?: boolean;
}

export interface EvaluationScope {
  input: unknown;
  context: unknown;
  defaults: { onMissing: MissingPolicy; onInvalid: InvalidPolicy };
  limits: MatchingLimits;
}

const NORMALIZERS: Record<Normalizer, (value: string) => string> = {
  trim: (v) => v.trim(),
  lowercase: (v) => v.toLowerCase(),
  'collapse-spaces': (v) => v.replace(/\s+/g, ' '),
  'strip-accents': (v) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
};

function normalize(value: unknown, list: ReadonlyArray<Normalizer> | undefined): unknown {
  if (!list?.length) return value;
  if (typeof value === 'string') return list.reduce((v, name) => NORMALIZERS[name](v), value);
  if (Array.isArray(value)) return value.map((item) => normalize(item, list));
  return value;
}

/** Verdict d'un groupe, ou `null` tant qu'il n'est pas certain. Logique à trois valeurs, « fail-closed ». */
export function groupVerdict(
  mode: CompiledGroup['mode'],
  count: { matched: number; mismatched: number; error: number },
  pending: number,
): MatchOutcome | null {
  const { matched, mismatched, error } = count;
  if (pending === 0 && matched + mismatched + error === 0) return 'skipped';
  const rest = (otherwise: MatchOutcome) => (pending > 0 ? null : error > 0 ? 'error' : otherwise);
  if (mode === 'all') return mismatched > 0 ? 'mismatched' : rest('matched');
  if (mode === 'any') return matched > 0 ? 'matched' : rest('mismatched');
  if (mode === 'none') return matched > 0 ? 'mismatched' : rest('matched');
  if ('atLeast' in mode) {
    if (matched >= mode.atLeast) return 'matched';
    return matched + error + pending < mode.atLeast ? 'mismatched' : rest('mismatched');
  }
  if (matched > mode.exactly || matched + error + pending < mode.exactly) return 'mismatched';
  return rest(matched === mode.exactly ? 'matched' : 'mismatched');
}

function resolveReferences(value: unknown, input: unknown, context: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => resolveReferences(item, input, context));
  if (!isPlainObject(value)) return value;
  for (const [marker, source] of [
    ['$ref', input],
    ['$context', context],
  ] as const) {
    if (marker in value) {
      const found = readPath(source, toSegments(value[marker] as string));
      if (found === undefined) throw new Error('reference-missing');
      return found;
    }
  }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveReferences(v, input, context)]));
}

/** Tout ce qui précède l'opérateur : soit un verdict déjà connu, soit les valeurs et paramètres à lui passer. */
export function prepareRule(
  rule: CompiledRule,
  { input, context, defaults, limits }: EvaluationScope,
): { verdict: Verdict } | { values: unknown[]; params: unknown } {
  const { spec, operator, dataType } = rule;
  const raw = rule.segments ? readPath(input, rule.segments) : input;
  const onMissing = spec.onMissing ?? defaults.onMissing;
  const onInvalid = spec.onInvalid ?? defaults.onInvalid;
  const missing = raw === undefined || raw === null;
  if (missing && !operator.acceptsMissing) {
    const outcomes = { error: 'error', mismatch: 'mismatched', match: 'matched', skip: 'skipped' } as const;
    return { verdict: { outcome: outcomes[onMissing], reason: 'missing', fixed: true } };
  }
  const invalid: Verdict = {
    outcome: onInvalid === 'mismatch' ? 'mismatched' : 'error',
    reason: 'type-mismatch',
    fixed: true,
  };
  const parse = (value: unknown) => dataType.parse(normalize(value, spec.normalize), { coerce: spec.coerce ?? false });

  let values: unknown[];
  try {
    if (missing) values = [undefined];
    else {
      if (spec.each && !Array.isArray(raw)) return { verdict: invalid };
      const parsed = (spec.each ? (raw as unknown[]) : [raw]).map(parse);
      if (parsed.some((p) => !p.ok)) return { verdict: invalid };
      values = parsed.map((p) => (p as { value: unknown }).value);
    }
  } catch {
    return { verdict: { outcome: 'error', reason: 'operator-error', fixed: true } };
  }
  // Liste vide : `every` ne réussit pas « par défaut » (choix de sécurité).
  if (spec.each && !values.length) {
    return { verdict: { outcome: spec.each === 'none' ? 'matched' : 'mismatched', fixed: true } };
  }

  let params: unknown;
  try {
    params = rule.dynamic ? resolveReferences(rule.params, input, context) : rule.params;
    if (operator.normalizeParams) params = normalize(params, spec.normalize);
    if (rule.dynamic && operator.prepare) params = operator.prepare(params, limits);
  } catch (error) {
    const reason = (error as Error).message === 'reference-missing' ? 'reference-missing' : 'invalid-params';
    return { verdict: { outcome: 'error', reason, fixed: true } };
  }

  return { values, params };
}

/** Combine les réponses de l'opérateur selon `each`. */
export function combine(each: CompiledRule['spec']['each'], matched: number, total: number): boolean {
  if (each === 'some') return matched > 0;
  if (each === 'none') return matched === 0;
  return matched === total;
}

export function applyNegation(negate: boolean, { outcome, fixed }: Verdict): MatchOutcome {
  if (!negate || fixed) return outcome;
  if (outcome === 'matched') return 'mismatched';
  return outcome === 'mismatched' ? 'matched' : outcome;
}

export const aggregate = (outcomes: ReadonlyArray<MatchOutcome>): MatchOutcome => {
  if (outcomes.includes('matched')) return 'matched';
  if (outcomes.includes('error')) return 'error';
  return outcomes.includes('mismatched') ? 'mismatched' : 'skipped';
};
