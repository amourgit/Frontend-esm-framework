import { builtInActions } from './actions.js';
import {
  byPriority,
  compileActions,
  compileCategory,
  compileMatcher,
  type CompiledMatcher,
  type Registry,
} from './compile.js';
import { builtInDataTypes } from './data-types.js';
import { MatchingConfigError } from './errors.js';
import { builtInOperators } from './operators.js';
import { frameworkPorts } from './ports.js';
import { createRun } from './run.js';
import { testPlan } from './test-sync.js';
import type {
  ActionHandler,
  CategorySpec,
  DataType,
  InvalidPolicy,
  MatcherSpec,
  MatchingLimits,
  MatchingPolicy,
  MatchingPorts,
  MatchResult,
  MatchRun,
  MatchTestResult,
  MissingPolicy,
  Operator,
  OutcomeActions,
  RunOptions,
} from './types.js';

export const DEFAULT_MATCHING_LIMITS: Readonly<MatchingLimits> = Object.freeze({
  maxDepth: 12,
  maxNodes: 500,
  maxMatchers: 200,
  maxInputNodes: 20_000,
  maxRegexPatternLength: 512,
  maxRegexInputLength: 10_000,
  allowUnsafeRegex: false,
  runTimeoutMs: 30_000,
  ruleTimeoutMs: 5_000,
  concurrency: 6,
});

export interface MatchingEngineOptions {
  matchers?: ReadonlyArray<MatcherSpec>;
  categories?: Record<string, CategorySpec>;
  operators?: ReadonlyArray<Operator>;
  dataTypes?: ReadonlyArray<DataType>;
  actions?: ReadonlyArray<ActionHandler>;
  ports?: MatchingPorts;
  policy?: MatchingPolicy;
  limits?: Partial<MatchingLimits>;
  defaults?: { onMissing?: MissingPolicy; onInvalid?: InvalidPolicy };
  /** Actions au niveau du run entier. */
  runActions?: OutcomeActions;
  actionTiming?: RunOptions['actionTiming'];
}

export interface MatchingEngine {
  /** Ajoute des matchers (tous ou aucun). Retourne la fonction qui les retire. */
  register(matchers: MatcherSpec | ReadonlyArray<MatcherSpec>): () => void;
  list(): ReadonlyArray<{ id: string; category: string; priority: number }>;
  run(input: unknown, options?: RunOptions): MatchRun;
  match(input: unknown, options?: RunOptions): Promise<MatchResult>;
  /**
   * Réponse immédiate, pour filtrer pendant un rendu : aucune action, aucun événement, aucun délai. La donnée n'est pas
   * copiée. Lève une erreur si un opérateur est asynchrone.
   */
  test(input: unknown, options?: Pick<RunOptions, 'categories' | 'matchers' | 'context'>): MatchTestResult;
}

function named<T extends { name: string }>(builtIn: ReadonlyArray<T>, added: ReadonlyArray<T>, kind: string) {
  const map = new Map(builtIn.map((item) => [item.name, item]));
  for (const item of added) {
    // Pas de remplacement silencieux d'un comportement fourni.
    if (map.has(item.name)) throw new MatchingConfigError(`nom déjà pris : « ${item.name} »`, kind);
    map.set(item.name, item);
  }
  return map;
}

let sequence = 0;
const createRunId = () => `match-${Date.now().toString(36)}-${(++sequence).toString(36)}`;

export function createMatchingEngine(options: MatchingEngineOptions = {}): MatchingEngine {
  const policy = Object.freeze({ ...options.policy });
  const registry: Registry = {
    operators: named(builtInOperators, options.operators ?? [], 'operators'),
    dataTypes: named(builtInDataTypes, options.dataTypes ?? [], 'dataTypes'),
    actions: named(builtInActions(policy), options.actions ?? [], 'actions'),
    ports: Object.freeze({ ...frameworkPorts, ...options.ports }),
    policy,
    limits: Object.freeze({ ...DEFAULT_MATCHING_LIMITS, ...options.limits }),
  };
  const defaults = {
    onMissing: options.defaults?.onMissing ?? 'error',
    onInvalid: options.defaults?.onInvalid ?? 'error',
  };
  const categories = new Map(
    Object.entries(options.categories ?? {}).map(([name, spec]) => [
      name,
      compileCategory(spec, registry, `catégorie « ${name} »`),
    ]),
  );
  const defaultCategory = compileCategory({}, registry, 'catégorie');
  const runActions = compileActions(options.runActions, registry, 'runActions');
  const matchers = new Map<string, CompiledMatcher>();

  /** Plan complet, réutilisé par `test` (appelé une fois par élément filtré). Invalidé à chaque enregistrement. */
  let fullPlan: ReturnType<typeof select> | undefined;

  const register: MatchingEngine['register'] = (input) => {
    const list = Array.isArray(input) ? input : [input as MatcherSpec];
    const compiled = list.map((spec) => compileMatcher(spec, registry)).filter((m): m is CompiledMatcher => m !== null);
    const ids = new Set(matchers.keys());
    for (const { id } of compiled) {
      if (ids.has(id)) throw new MatchingConfigError('identifiant de matcher déjà enregistré', `matcher « ${id} »`);
      ids.add(id);
    }
    if (ids.size > registry.limits.maxMatchers) {
      throw new MatchingConfigError('nombre maximal de matchers dépassé', 'register');
    }
    for (const matcher of compiled) matchers.set(matcher.id, matcher);
    fullPlan = undefined;
    return () => {
      fullPlan = undefined;
      for (const matcher of compiled) if (matchers.get(matcher.id) === matcher) matchers.delete(matcher.id);
    };
  };

  /** Matchers retenus, rangés par catégorie et par priorité. */
  const select = (runOptions: Pick<RunOptions, 'categories' | 'matchers'>) => {
    const all = [...matchers.values()];
    // Un filtre inconnu est une erreur : il ne doit pas produire un faux « ne correspond pas ».
    for (const id of runOptions.matchers ?? []) {
      if (!matchers.has(id)) throw new MatchingConfigError('matcher inconnu', `matcher « ${id} »`);
    }
    for (const name of runOptions.categories ?? []) {
      if (!all.some((m) => m.category === name)) {
        throw new MatchingConfigError('catégorie sans matcher', `catégorie « ${name} »`);
      }
    }
    const selected = all.filter(
      (m) =>
        (!runOptions.matchers || runOptions.matchers.includes(m.id)) &&
        (!runOptions.categories || runOptions.categories.includes(m.category)),
    );
    const groups = byPriority(
      [...new Set(selected.map((m) => m.category))].map((name) => {
        const config = categories.get(name) ?? defaultCategory;
        return { name, config, priority: config.priority };
      }),
    ).map(({ name, config }) => ({
      name,
      config,
      matchers: byPriority(selected.filter((m) => m.category === name)),
    }));

    return groups;
  };

  const run: MatchingEngine['run'] = (input, runOptions = {}) =>
    createRun({
      runId: createRunId(),
      input,
      registry,
      categories: select(runOptions),
      runActions: runOptions.actions ? compileActions(runOptions.actions, registry, 'run.actions') : runActions,
      defaults,
      options: { ...runOptions, actionTiming: runOptions.actionTiming ?? options.actionTiming },
    });

  register(options.matchers ?? []);

  return {
    register,
    list: () => [...matchers.values()].map(({ id, category, priority }) => ({ id, category, priority })),
    run,
    test: (input, testOptions = {}) =>
      testPlan(
        {
          categories:
            testOptions.matchers || testOptions.categories ? select(testOptions) : (fullPlan ??= select(testOptions)),
          defaults,
          registry,
        },
        input,
        testOptions.context,
      ),
    match: (input, runOptions) => run(input, runOptions).result,
  };
}
