/** Exécution d'un run : évaluation, progression observable, puis actions. */
import type {
  CompiledAction,
  CompiledActions,
  CompiledCategory,
  CompiledGroup,
  CompiledMatcher,
  CompiledNode,
  CompiledRule,
  Registry,
} from './compile.js';
import { isPlainObject, readPath, snapshot, toSegments } from './input.js';
import type {
  ActionContext,
  ActionReport,
  ActionScope,
  CategoryResult,
  InvalidPolicy,
  MatcherResult,
  MatchEvent,
  MatchOutcome,
  MatchResult,
  MatchRun,
  MatchSnapshot,
  MissingPolicy,
  NodeSnapshot,
  NodeStatus,
  Normalizer,
  ReasonCode,
  RunOptions,
} from './types.js';

export interface RunPlan {
  runId: string;
  input: unknown;
  registry: Registry;
  categories: Array<{ name: string; config: CompiledCategory; matchers: CompiledMatcher[] }>;
  runActions: CompiledActions;
  defaults: { onMissing: MissingPolicy; onInvalid: InvalidPolicy };
  options: RunOptions;
}

interface Verdict {
  outcome: MatchOutcome;
  reason?: ReasonCode;
  /** Décidé par une politique (absence, mauvais type, erreur) : `negate` ne s'applique pas. */
  fixed?: boolean;
}

type Listener<T> = (value: T) => void;
const ABORTED = Symbol('aborted');
const TIMEOUT = Symbol('timeout');
const isSettled = (status: NodeStatus) => status !== 'pending' && status !== 'running';

/** Résout `value`, ou `ABORTED` / `TIMEOUT` s'ils surviennent avant. */
function bounded<T>(value: T | Promise<T>, signal: AbortSignal, timeoutMs?: number) {
  return new Promise<T | typeof ABORTED | typeof TIMEOUT>((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      done();
      resolve(ABORTED);
    };
    Promise.resolve(value).then(
      (result) => {
        done();
        resolve(result);
      },
      (error) => {
        done();
        reject(error);
      },
    );
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort);
    if (timeoutMs) {
      timer = setTimeout(() => {
        done();
        resolve(TIMEOUT);
      }, timeoutMs);
    }
  });
}

/** Contrôleur qui suit l'annulation de son parent. */
function childController(parent: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (parent.aborted) abort();
  else parent.addEventListener('abort', abort);
  return { controller, release: () => parent.removeEventListener('abort', abort) };
}

function semaphore(size: number) {
  let free = Math.max(1, size);
  const waiting: Array<() => void> = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (free > 0) free--;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else free++;
    }
  };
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

const aggregate = (outcomes: ReadonlyArray<MatchOutcome>): MatchOutcome => {
  if (outcomes.includes('matched')) return 'matched';
  if (outcomes.includes('error')) return 'error';
  return outcomes.includes('mismatched') ? 'mismatched' : 'skipped';
};

export function createRun(plan: RunPlan): MatchRun {
  const { registry, options, runId } = plan;
  const { limits, ports, policy } = registry;
  const timing = options.actionTiming ?? 'after-run';
  const snapshotListeners = new Set<Listener<MatchSnapshot>>();
  const eventListeners = new Set<Listener<MatchEvent>>(options.onEvent ? [options.onEvent] : []);
  const controller = new AbortController();
  const gate = semaphore(limits.concurrency);
  const matcherResults: Record<string, MatcherResult> = {};
  const categoryResults: Record<string, CategoryResult> = {};
  let interrupted: 'cancelled' | 'timed-out' | undefined;
  let stopActions = false;
  let actionQueue: Promise<void> = Promise.resolve();
  let input: unknown;
  let context: unknown;
  let seq = 0;

  const infos = plan.categories.flatMap((c) => c.matchers.flatMap((m) => m.nodeInfos));
  let state: MatchSnapshot = Object.freeze({
    runId,
    status: 'running',
    progress: { total: infos.length, done: 0, ratio: 0 },
    nodes: Object.fromEntries(infos.map((info) => [info.key, { ...info, status: 'pending' as NodeStatus }])),
    matchers: Object.fromEntries(
      plan.categories.flatMap((c) => c.matchers.map((m) => [m.id, 'pending' as NodeStatus])),
    ),
    categories: Object.fromEntries(plan.categories.map((c) => [c.name, 'pending' as NodeStatus])),
    actions: [],
  });

  /** Une erreur chez un abonné ne doit jamais modifier le résultat. */
  const notify = <T>(listeners: Set<Listener<T>>, value: T) => {
    for (const listener of listeners) {
      try {
        listener(value);
      } catch (error) {
        console.error('[matching] erreur dans un abonné', error);
      }
    }
  };
  const update = (patch: Partial<MatchSnapshot>) => {
    state = Object.freeze({ ...state, ...patch });
    notify(snapshotListeners, state);
  };
  type EventBody = MatchEvent extends infer E ? (E extends MatchEvent ? Omit<E, 'runId' | 'seq'> : never) : never;
  const emit = (body: EventBody) => notify(eventListeners, { ...body, runId, seq: seq++ } as MatchEvent);

  const setNode = (key: string, status: NodeStatus, reason?: ReasonCode) => {
    const current = state.nodes[key];
    if (isSettled(current.status)) return;
    const node: NodeSnapshot = Object.freeze({ ...current, status, reason });
    const done = state.progress.done + (isSettled(status) ? 1 : 0);
    const progress = {
      total: state.progress.total,
      done,
      ratio: state.progress.total ? done / state.progress.total : 1,
    };
    update({ nodes: { ...state.nodes, [key]: node }, progress });
    if (isSettled(status)) emit({ type: 'node:end', node, progress });
    else emit({ type: 'node:start', node });
  };

  const actionContext = (
    scope: ActionScope,
    outcome: MatchOutcome,
    ids: { category?: string; matcherId?: string; nodeId?: string },
  ): ActionContext => ({ runId, scope, outcome, ...ids, input, context, signal: controller.signal, ports });

  async function runAction(action: CompiledAction, ctx: ActionContext) {
    if (stopActions || controller.signal.aborted) return;
    const { scope, outcome, category, matcherId, nodeId } = ctx;
    const base = { type: action.spec.type, scope, outcome, category, matcherId, nodeId };
    let report: ActionReport;
    if (options.dryRun) {
      report = { ...base, status: 'planned' };
    } else {
      let allowed = true;
      if (policy.authorize) {
        try {
          allowed = (await bounded(policy.authorize(action.spec, ctx), controller.signal)) === true;
        } catch {
          allowed = false;
        }
      }
      if (controller.signal.aborted) return;
      if (!allowed) {
        report = { ...base, status: 'denied' };
      } else {
        try {
          const ended = await bounded(action.handler.run(action.params, ctx), controller.signal);
          report =
            ended === ABORTED ? { ...base, status: 'failed', error: 'interrompue' } : { ...base, status: 'done' };
        } catch (error) {
          report = { ...base, status: 'failed', error: (error as Error)?.message ?? String(error) };
          if (action.spec.onFailure === 'stop') stopActions = true;
        }
      }
    }
    update({ actions: [...state.actions, report] });
    emit({ type: 'action:end', action: report });
  }

  async function fire(
    actions: CompiledActions,
    scope: ActionScope,
    outcome: NodeStatus,
    ids: { category?: string; matcherId?: string; nodeId?: string } = {},
  ) {
    const list =
      outcome === 'matched'
        ? actions.onMatch
        : outcome === 'mismatched'
          ? actions.onMismatch
          : outcome === 'error'
            ? actions.onError
            : [];
    for (const action of list) await runAction(action, actionContext(scope, outcome as MatchOutcome, ids));
  }

  /** En mode immédiat les actions sont mises en file : jamais deux en même temps. */
  const fireNow = (...args: Parameters<typeof fire>) => {
    if (timing !== 'immediate') return Promise.resolve();
    actionQueue = actionQueue.then(() => fire(...args));
    return actionQueue;
  };

  function resolveReferences(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(resolveReferences);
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
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolveReferences(v)]));
  }

  async function evaluateRule(rule: CompiledRule, signal: AbortSignal): Promise<Verdict> {
    const { spec, operator, dataType } = rule;
    const raw = rule.segments ? readPath(input, rule.segments) : input;
    const onMissing = spec.onMissing ?? plan.defaults.onMissing;
    const onInvalid = spec.onInvalid ?? plan.defaults.onInvalid;
    const missing = raw === undefined || raw === null;
    if (missing && !operator.acceptsMissing) {
      const outcomes = { error: 'error', mismatch: 'mismatched', match: 'matched', skip: 'skipped' } as const;
      return { outcome: outcomes[onMissing], reason: 'missing', fixed: true };
    }
    const invalid: Verdict = {
      outcome: onInvalid === 'mismatch' ? 'mismatched' : 'error',
      reason: 'type-mismatch',
      fixed: true,
    };
    const parse = (value: unknown) =>
      dataType.parse(normalize(value, spec.normalize), { coerce: spec.coerce ?? false });

    let values: unknown[];
    try {
      if (missing) values = [undefined];
      else {
        if (spec.each && !Array.isArray(raw)) return invalid;
        const parsed = (spec.each ? (raw as unknown[]) : [raw]).map(parse);
        if (parsed.some((p) => !p.ok)) return invalid;
        values = parsed.map((p) => (p as { value: unknown }).value);
      }
    } catch {
      return { outcome: 'error', reason: 'operator-error', fixed: true };
    }
    // Liste vide : `every` ne réussit pas « par défaut » (choix de sécurité).
    if (spec.each && !values.length) {
      return { outcome: spec.each === 'none' ? 'matched' : 'mismatched', fixed: true };
    }

    let params: unknown;
    try {
      params = rule.dynamic ? resolveReferences(rule.params) : rule.params;
      if (operator.normalizeParams) params = normalize(params, spec.normalize);
      if (rule.dynamic && operator.prepare) params = operator.prepare(params, limits);
    } catch (error) {
      const reason = (error as Error).message === 'reference-missing' ? 'reference-missing' : 'invalid-params';
      return { outcome: 'error', reason, fixed: true };
    }

    return gate(async (): Promise<Verdict> => {
      const { controller: local, release } = childController(signal);
      const evaluateAll = async () => {
        let matched = 0;
        for (const value of values) {
          if (local.signal.aborted) break;
          const result = await operator.evaluate(value, params, { input, context, signal: local.signal });
          if (typeof result !== 'boolean') throw new Error('un opérateur doit retourner un booléen');
          if (result) matched++;
        }
        if (spec.each === 'some') return matched > 0;
        if (spec.each === 'none') return matched === 0;
        return matched === values.length;
      };
      try {
        if (signal.aborted) return { outcome: 'skipped', reason: 'aborted', fixed: true };
        const result = await bounded(evaluateAll(), signal, spec.timeoutMs ?? limits.ruleTimeoutMs);
        if (result === ABORTED) return { outcome: 'skipped', reason: 'aborted', fixed: true };
        if (result === TIMEOUT) return { outcome: 'error', reason: 'timeout', fixed: true };
        return { outcome: result ? 'matched' : 'mismatched' };
      } catch {
        return { outcome: 'error', reason: 'operator-error', fixed: true };
      } finally {
        local.abort();
        release();
      }
    });
  }

  async function evaluateGroup(group: CompiledGroup, signal: AbortSignal): Promise<Verdict> {
    const { controller: local, release } = childController(signal);
    const count = { matched: 0, mismatched: 0, error: 0 };
    const shortCircuit = group.spec.shortCircuit ?? true;
    let pending = group.children.length;
    let verdict: MatchOutcome | null = null;
    const tally = (outcome: MatchOutcome) => {
      pending--;
      if (outcome !== 'skipped') count[outcome]++;
      verdict = groupVerdict(group.mode, count, pending);
    };
    try {
      if (group.spec.execution === 'parallel') {
        await Promise.all(
          group.children.map(async (child) => {
            const outcome = await evaluateNode(child, local.signal);
            if (local.signal.aborted) return;
            tally(outcome);
            if (verdict && shortCircuit) local.abort();
          }),
        );
      } else {
        for (const child of group.children) {
          if (signal.aborted) break;
          tally(await evaluateNode(child, local.signal));
          if (verdict && shortCircuit) break;
        }
      }
    } finally {
      release();
    }
    return { outcome: verdict ?? 'skipped' };
  }

  async function evaluateNode(node: CompiledNode, signal: AbortSignal): Promise<MatchOutcome> {
    const skip = (reason: ReasonCode): MatchOutcome => {
      setNode(node.key, 'skipped', reason);
      return 'skipped';
    };
    const settle = async (outcome: MatchOutcome, reason?: ReasonCode) => {
      setNode(node.key, outcome, reason);
      const { matcherId, category, id } = node.info;
      await fireNow(node.actions, node.kind, outcome, { category, matcherId, nodeId: id });
      return outcome;
    };
    if (signal.aborted) return skip('aborted');
    setNode(node.key, 'running');
    if (node.gate) {
      const opened = await evaluateNode(node.gate, signal);
      if (signal.aborted) return skip('aborted');
      if (opened === 'error') return settle('error', 'gate-error');
      if (opened !== 'matched') return skip('gate');
    }
    const verdict = node.kind === 'rule' ? await evaluateRule(node, signal) : await evaluateGroup(node, signal);
    if (signal.aborted) return skip('aborted');
    let { outcome } = verdict;
    if (node.negate && !verdict.fixed) {
      if (outcome === 'matched') outcome = 'mismatched';
      else if (outcome === 'mismatched') outcome = 'matched';
    }
    return settle(outcome, verdict.reason);
  }

  const setMatcher = (matcher: CompiledMatcher, outcome: MatchOutcome) => {
    for (const info of matcher.nodeInfos) setNode(info.key, 'skipped', 'not-evaluated');
    const result = Object.freeze({ id: matcher.id, category: matcher.category, outcome, meta: matcher.meta });
    matcherResults[matcher.id] = result;
    update({ matchers: { ...state.matchers, [matcher.id]: outcome } });
    emit({ type: 'matcher:end', matcher: result });
  };

  async function evaluateMatcher(matcher: CompiledMatcher): Promise<MatchOutcome> {
    if (controller.signal.aborted) {
      setMatcher(matcher, 'skipped');
      return 'skipped';
    }
    update({ matchers: { ...state.matchers, [matcher.id]: 'running' } });
    const evaluated = await evaluateNode(matcher.root, controller.signal);
    const outcome = controller.signal.aborted ? 'error' : evaluated;
    setMatcher(matcher, outcome);
    await fireNow(matcher.actions, 'matcher', outcome, { category: matcher.category, matcherId: matcher.id });
    return outcome;
  }

  async function evaluateCategory({ name, config, matchers }: RunPlan['categories'][number]) {
    update({ categories: { ...state.categories, [name]: 'running' } });
    if (config.strategy === 'all' && config.execution === 'parallel') {
      await Promise.all(matchers.map(evaluateMatcher));
    } else {
      let halted = false;
      for (const matcher of matchers) {
        if (halted) {
          setMatcher(matcher, 'skipped');
          continue;
        }
        const outcome = await evaluateMatcher(matcher);
        if (config.strategy === 'first-match') {
          halted = outcome === 'matched' || (outcome === 'error' && config.onError === 'stop');
        }
      }
    }
    const ids = (wanted: MatchOutcome) =>
      matchers.filter((m) => matcherResults[m.id].outcome === wanted).map((m) => m.id);
    let outcome = aggregate(matchers.map((m) => matcherResults[m.id].outcome));
    // Run interrompu : le verdict d'une catégorie n'est jamais un succès.
    if (controller.signal.aborted) outcome = 'error';
    const result = Object.freeze({
      name,
      outcome,
      matched: ids('matched'),
      mismatched: ids('mismatched'),
      errored: ids('error'),
      skipped: ids('skipped'),
    });
    categoryResults[name] = result;
    update({ categories: { ...state.categories, [name]: outcome } });
    emit({ type: 'category:end', category: result });
    await fireNow(config.actions, 'category', outcome, { category: name });
  }

  /** Actions différées : ordre du plan (porte, enfants, nœud, matcher, catégorie, run), indépendant des délais. */
  async function fireDeferred(outcome: MatchOutcome) {
    const walk = async (node: CompiledNode) => {
      if (node.gate) await walk(node.gate);
      if (node.kind === 'group') for (const child of node.children) await walk(child);
      const { matcherId, category, id } = node.info;
      await fire(node.actions, node.kind, state.nodes[node.key].status, { category, matcherId, nodeId: id });
    };
    for (const { name, config, matchers } of plan.categories) {
      for (const matcher of matchers) {
        await walk(matcher.root);
        const ids = { category: name, matcherId: matcher.id };
        await fire(matcher.actions, 'matcher', matcherResults[matcher.id].outcome, ids);
      }
      await fire(config.actions, 'category', categoryResults[name].outcome, { category: name });
    }
    await fire(plan.runActions, 'run', outcome);
  }

  const interrupt = (kind: 'cancelled' | 'timed-out') => {
    if (controller.signal.aborted || isFinished) return;
    interrupted = kind;
    controller.abort();
  };
  let isFinished = false;

  async function execute(): Promise<MatchResult> {
    // Laisse à l'appelant le temps de s'abonner avant le premier événement.
    await Promise.resolve();
    const onExternalAbort = () => interrupt('cancelled');
    if (options.signal?.aborted) onExternalAbort();
    options.signal?.addEventListener('abort', onExternalAbort);
    const timer = setTimeout(() => interrupt('timed-out'), options.timeoutMs ?? limits.runTimeoutMs);
    let outcome: MatchOutcome = 'error';
    let failure: string | undefined;
    try {
      emit({ type: 'run:start', total: state.progress.total });
      input = snapshot(plan.input, limits.maxInputNodes);
      context = snapshot(options.context, limits.maxInputNodes);
      for (const category of plan.categories) await evaluateCategory(category);
      outcome = controller.signal.aborted ? 'error' : aggregate(Object.values(categoryResults).map((c) => c.outcome));
      await fireNow(plan.runActions, 'run', outcome);
      if (timing === 'after-run' && !controller.signal.aborted) {
        update({ status: 'applying-actions' });
        await fireDeferred(outcome);
      }
    } catch (error) {
      failure = (error as Error).message;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onExternalAbort);
      isFinished = true;
    }
    const status: MatchResult['status'] = failure ? 'failed' : (interrupted ?? 'completed');
    if (status !== 'completed') outcome = 'error';
    if (failure) {
      // Rien ne doit rester « en attente » après un échec.
      for (const info of infos) setNode(info.key, 'skipped', 'invalid-input');
      const skipped = (names: object) =>
        Object.fromEntries(Object.keys(names).map((n) => [n, 'skipped' as NodeStatus]));
      update({ matchers: skipped(state.matchers), categories: skipped(state.categories) });
    }
    update({ status, outcome });
    emit({ type: 'run:end', status, outcome });
    return Object.freeze({
      runId,
      status,
      outcome,
      matchers: matcherResults,
      categories: categoryResults,
      nodes: state.nodes,
      actions: state.actions,
      error: failure,
    });
  }

  const result = execute();
  return {
    id: runId,
    result,
    getSnapshot: () => state,
    subscribe: (listener) => {
      snapshotListeners.add(listener);
      return () => snapshotListeners.delete(listener);
    },
    onEvent: (listener) => {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
    cancel: () => interrupt('cancelled'),
  };
}
