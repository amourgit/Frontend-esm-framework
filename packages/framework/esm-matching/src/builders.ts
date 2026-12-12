/** Aides à l'écriture : elles ne font que produire des objets de configuration. */
import type { GroupSpec, NodeSpec, RuleSpec } from './types.js';

type RuleExtra = Omit<RuleSpec, 'field' | 'operator' | 'params'>;
type GroupExtra = Omit<GroupSpec, 'mode' | 'rules'>;

export const matchRule = (
  field: RuleSpec['field'],
  operator: string,
  params?: unknown,
  extra: RuleExtra = {},
): RuleSpec => ({ ...extra, field, operator, params });

/** ET */
export const matchAll = (rules: NodeSpec[], extra: GroupExtra = {}): GroupSpec => ({ ...extra, mode: 'all', rules });
/** OU */
export const matchAny = (rules: NodeSpec[], extra: GroupExtra = {}): GroupSpec => ({ ...extra, mode: 'any', rules });
export const matchNone = (rules: NodeSpec[], extra: GroupExtra = {}): GroupSpec => ({ ...extra, mode: 'none', rules });
export const matchAtLeast = (count: number, rules: NodeSpec[], extra: GroupExtra = {}): GroupSpec => ({
  ...extra,
  mode: { atLeast: count },
  rules,
});
export const matchExactly = (count: number, rules: NodeSpec[], extra: GroupExtra = {}): GroupSpec => ({
  ...extra,
  mode: { exactly: count },
  rules,
});
