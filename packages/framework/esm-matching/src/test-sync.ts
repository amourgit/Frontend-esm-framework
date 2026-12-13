/** Mode immédiat : même décision que `run`, sans attente, sans événement et sans action. */
import type { CompiledNode, CompiledRule } from './compile.js';
import { aggregate, applyNegation, combine, groupVerdict, prepareRule } from './evaluate.js';
import type { EvaluationScope, Verdict } from './evaluate.js';
import { MatchingConfigError } from './errors.js';
import type { RunPlan } from './run.js';
import type { MatchOutcome, MatchTestResult } from './types.js';

function testRule(rule: CompiledRule, scope: EvaluationScope, signal: AbortSignal): Verdict {
  const prepared = prepareRule(rule, scope);
  if ('verdict' in prepared) return prepared.verdict;
  const { values, params } = prepared;
  let matched = 0;
  for (const value of values) {
    let answer: unknown;
    try {
      answer = rule.operator.evaluate(value, params, { input: scope.input, context: scope.context, signal });
    } catch {
      return { outcome: 'error', reason: 'operator-error', fixed: true };
    }
    if (typeof (answer as PromiseLike<boolean> | null)?.then === 'function') {
      // Erreur de programmation : la signaler fort, pas la transformer en « ne correspond pas ».
      (answer as PromiseLike<boolean>).then(undefined, () => {});
      throw new MatchingConfigError(`l’opérateur « ${rule.operator.name} » est asynchrone : utiliser run()`, rule.key);
    }
    if (typeof answer !== 'boolean') return { outcome: 'error', reason: 'operator-error', fixed: true };
    if (answer) matched++;
  }
  return { outcome: combine(rule.spec.each, matched, values.length) ? 'matched' : 'mismatched' };
}

function testNode(node: CompiledNode, scope: EvaluationScope, signal: AbortSignal): MatchOutcome {
  if (node.gate) {
    const opened = testNode(node.gate, scope, signal);
    if (opened === 'error') return 'error';
    if (opened !== 'matched') return 'skipped';
  }
  if (node.kind === 'rule') return applyNegation(node.negate, testRule(node, scope, signal));
  const count = { matched: 0, mismatched: 0, error: 0 };
  const shortCircuit = node.spec.shortCircuit ?? true;
  let pending = node.children.length;
  let verdict: MatchOutcome | null = null;
  for (const child of node.children) {
    const outcome = testNode(child, scope, signal);
    pending--;
    if (outcome !== 'skipped') count[outcome]++;
    verdict = groupVerdict(node.mode, count, pending);
    if (verdict && shortCircuit) break;
  }
  return applyNegation(node.negate, { outcome: verdict ?? 'skipped' });
}

/** Jamais annulé : le mode immédiat n'attend rien. */
const signal = new AbortController().signal;

export function testPlan(
  plan: Pick<RunPlan, 'categories' | 'defaults' | 'registry'>,
  input: unknown,
  context: unknown,
): MatchTestResult {
  const scope: EvaluationScope = { input, context, defaults: plan.defaults, limits: plan.registry.limits };
  const matchers: Record<string, MatchOutcome> = {};
  const categories: Record<string, MatchOutcome> = {};
  for (const { name, config, matchers: list } of plan.categories) {
    let halted = false;
    for (const matcher of list) {
      const outcome = halted ? 'skipped' : testNode(matcher.root, scope, signal);
      matchers[matcher.id] = outcome;
      if (config.strategy === 'first-match') {
        halted ||= outcome === 'matched' || (outcome === 'error' && config.onError === 'stop');
      }
    }
    categories[name] = aggregate(list.map((m) => matchers[m.id]));
  }
  return { outcome: aggregate(Object.values(categories)), matchers, categories };
}
