/** Validation et transformation d'une configuration en plan d'exécution figé. */
import { MatchingConfigError } from './errors.js';
import { isPlainObject, toSegments } from './input.js';
import type {
  ActionHandler,
  ActionSpec,
  CategorySpec,
  DataType,
  GroupMode,
  MatcherSpec,
  MatchingLimits,
  MatchingPolicy,
  MatchingPorts,
  NodeSnapshot,
  NodeSpec,
  Operator,
  OutcomeActions,
  RuleSpec,
  GroupSpec,
} from './types.js';

export interface Registry {
  operators: ReadonlyMap<string, Operator>;
  dataTypes: ReadonlyMap<string, DataType>;
  actions: ReadonlyMap<string, ActionHandler>;
  ports: MatchingPorts;
  policy: MatchingPolicy;
  limits: MatchingLimits;
}

export interface CompiledAction {
  spec: ActionSpec;
  handler: ActionHandler;
  params: Record<string, unknown>;
}

export interface CompiledActions {
  onMatch: CompiledAction[];
  onMismatch: CompiledAction[];
  onError: CompiledAction[];
}

interface CompiledBase {
  key: string;
  info: Omit<NodeSnapshot, 'status' | 'reason'>;
  negate: boolean;
  priority: number;
  gate?: CompiledNode;
  actions: CompiledActions;
}

export interface CompiledRule extends CompiledBase {
  kind: 'rule';
  spec: RuleSpec;
  segments?: string[];
  operator: Operator;
  dataType: DataType;
  dynamic: boolean;
  params: unknown;
}

export interface CompiledGroup extends CompiledBase {
  kind: 'group';
  spec: GroupSpec;
  mode: GroupMode;
  children: CompiledNode[];
}

export type CompiledNode = CompiledRule | CompiledGroup;

export interface CompiledMatcher {
  id: string;
  category: string;
  priority: number;
  root: CompiledNode;
  actions: CompiledActions;
  meta?: Readonly<Record<string, unknown>>;
  /** Tous les nœuds, portes comprises. */
  nodeInfos: Array<Omit<NodeSnapshot, 'status' | 'reason'>>;
}

const COMMON = ['id', 'label', 'negate', 'enabled', 'priority', 'when', 'actions', 'meta'];
const RULE_KEYS = [
  ...COMMON,
  'field',
  'type',
  'coerce',
  'operator',
  'params',
  'normalize',
  'each',
  'timeoutMs',
  'onMissing',
  'onInvalid',
];
const GROUP_KEYS = [...COMMON, 'mode', 'rules', 'execution', 'shortCircuit'];
const MATCHER_KEYS = ['id', 'category', 'label', 'priority', 'enabled', 'match', 'actions', 'meta'];
const CATEGORY_KEYS = ['strategy', 'execution', 'onError', 'priority', 'actions'];

function checkKeys(value: unknown, allowed: ReadonlyArray<string>, path: string): asserts value is object {
  if (!isPlainObject(value)) throw new MatchingConfigError('un objet simple est attendu', path);
  const unknown = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unknown.length) throw new MatchingConfigError(`clé(s) inconnue(s) : ${unknown.join(', ')}`, path);
}

function checkEnum(value: unknown, allowed: ReadonlyArray<unknown>, name: string, path: string): void {
  if (value !== undefined && !allowed.includes(value)) {
    throw new MatchingConfigError(`${name} invalide : ${String(value)}`, path);
  }
}

/** Copie une configuration : données pures seulement (les fonctions sont refusées), protégée contre les modifications. */
function cloneConfig<T>(value: T, path: string, depth = 0): T {
  if (depth > 64) throw new MatchingConfigError('structure trop profonde ou cyclique', path);
  if (typeof value === 'function') {
    throw new MatchingConfigError('fonction interdite : enregistrer un opérateur ou une action et le nommer', path);
  }
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (value instanceof RegExp) return new RegExp(value.source, value.flags) as T;
  if (Array.isArray(value)) return Object.freeze(value.map((v) => cloneConfig(v, path, depth + 1))) as T;
  if (isPlainObject(value)) {
    const entries = Object.entries(value).map(([k, v]) => [k, cloneConfig(v, path, depth + 1)]);
    return Object.freeze(Object.fromEntries(entries)) as T;
  }
  if (value !== null && typeof value === 'object') {
    throw new MatchingConfigError('seules des données simples sont acceptées', path);
  }
  return value;
}

const hasReference = (value: unknown): boolean => {
  if (Array.isArray(value)) return value.some(hasReference);
  if (!isPlainObject(value)) return false;
  return '$ref' in value || '$context' in value || Object.values(value).some(hasReference);
};

export function compileActions(actions: OutcomeActions | undefined, registry: Registry, path: string): CompiledActions {
  const compiled: CompiledActions = { onMatch: [], onMismatch: [], onError: [] };
  if (actions === undefined) return compiled;
  checkKeys(actions, ['onMatch', 'onMismatch', 'onError'], path);
  for (const key of ['onMatch', 'onMismatch', 'onError'] as const) {
    const list = actions[key];
    if (list === undefined) continue;
    if (!Array.isArray(list)) throw new MatchingConfigError('une liste d’actions est attendue', `${path}.${key}`);
    compiled[key] = list.map((raw: ActionSpec, index) => {
      const where = `${path}.${key}[${index}]`;
      checkKeys(raw, ['type', 'params', 'onFailure'], where);
      const spec = cloneConfig(raw, where);
      checkEnum(spec.onFailure, ['continue', 'stop'], 'onFailure', where);
      const handler = registry.actions.get(spec.type);
      if (!handler) throw new MatchingConfigError(`action inconnue « ${spec.type} »`, where);
      if (registry.policy.allowedActions && !registry.policy.allowedActions.includes(spec.type)) {
        throw new MatchingConfigError(`action « ${spec.type} » interdite par la politique`, where);
      }
      for (const port of handler.requires ?? []) {
        if (!registry.ports[port]) {
          throw new MatchingConfigError(`l’action « ${spec.type} » exige le port « ${port} »`, where);
        }
      }
      try {
        const params = { ...(spec.params ?? {}) };
        return { spec, handler, params: handler.prepare ? handler.prepare(params) : params };
      } catch (error) {
        throw new MatchingConfigError((error as Error).message, where);
      }
    });
  }
  return compiled;
}

export function compileCategory(spec: CategorySpec, registry: Registry, path: string) {
  checkKeys(spec, CATEGORY_KEYS, path);
  checkEnum(spec.strategy, ['all', 'first-match'], 'strategy', path);
  checkEnum(spec.execution, ['sequential', 'parallel'], 'execution', path);
  checkEnum(spec.onError, ['stop', 'continue'], 'onError', path);
  return {
    strategy: spec.strategy ?? 'all',
    execution: spec.execution ?? 'sequential',
    onError: spec.onError ?? 'stop',
    priority: spec.priority ?? 0,
    actions: compileActions(spec.actions, registry, `${path}.actions`),
  } as const;
}

export type CompiledCategory = ReturnType<typeof compileCategory>;

/** Tri stable par priorité décroissante. */
export const byPriority = <T extends { priority: number }>(list: ReadonlyArray<T>): T[] =>
  [...list].sort((a, b) => b.priority - a.priority);

export function compileMatcher(raw: MatcherSpec, registry: Registry): CompiledMatcher | null {
  const path = `matcher « ${raw?.id} »`;
  checkKeys(raw, MATCHER_KEYS, path);
  if (typeof raw.id !== 'string' || !raw.id || raw.id.includes('/')) {
    throw new MatchingConfigError('id obligatoire, sans « / »', path);
  }
  if (raw.enabled === false) return null;
  const spec = cloneConfig(raw, path);
  const category = spec.category ?? 'default';
  const ids = new Set<string>();
  const nodeInfos: CompiledMatcher['nodeInfos'] = [];
  const { limits } = registry;

  const visit = (
    node: NodeSpec,
    autoId: string,
    parentKey: string | null,
    role: NodeSnapshot['role'],
    depth: number,
  ): CompiledNode | null => {
    const where = `${path} › ${node?.id ?? autoId}`;
    if (depth > limits.maxDepth) throw new MatchingConfigError('profondeur maximale dépassée', where);
    const isGroup = isPlainObject(node) && 'rules' in node;
    checkKeys(node, isGroup ? GROUP_KEYS : RULE_KEYS, where);
    if (node.enabled === false) return null;
    const id = node.id ?? autoId;
    if (ids.has(id)) throw new MatchingConfigError(`identifiant en double « ${id} »`, where);
    ids.add(id);
    if (ids.size > limits.maxNodes) throw new MatchingConfigError('nombre maximal de nœuds dépassé', where);

    const key = `${spec.id}/${id}`;
    const info = Object.freeze({
      key,
      id,
      matcherId: spec.id,
      category,
      parentKey,
      kind: isGroup ? ('group' as const) : ('rule' as const),
      role,
      label: node.label,
      meta: node.meta,
    });
    nodeInfos.push(info);
    let gate: CompiledNode | undefined;
    if (node.when) {
      const compiledGate = visit(node.when, `${autoId}.when`, key, 'gate', depth + 1);
      // Une porte désactivée ne doit pas « ouvrir » le nœud en silence.
      if (!compiledGate) throw new MatchingConfigError('une porte `when` ne peut pas être désactivée', where);
      gate = compiledGate;
    }
    const base = {
      key,
      info,
      negate: node.negate ?? false,
      priority: node.priority ?? 0,
      gate,
      actions: compileActions(node.actions, registry, `${where}.actions`),
    };

    if (isGroup) {
      const group = node as GroupSpec;
      if (!Array.isArray(group.rules) || !group.rules.length) {
        throw new MatchingConfigError('un groupe doit contenir au moins un élément', where);
      }
      checkEnum(group.execution, ['sequential', 'parallel'], 'execution', where);
      const children = group.rules
        .map((child, i) => visit(child, `${autoId}.${i}`, key, 'child', depth + 1))
        .filter((child): child is CompiledNode => child !== null);
      if (!children.length) throw new MatchingConfigError('tous les éléments du groupe sont désactivés', where);
      const mode = group.mode ?? 'all';
      if (typeof mode === 'string') {
        checkEnum(mode, ['all', 'any', 'none'], 'mode', where);
      } else {
        checkKeys(mode, ['atLeast', 'exactly'], where);
        const counts = Object.values(mode);
        const n = counts[0] as number;
        if (counts.length !== 1 || !Number.isInteger(n) || n < 1 || n > children.length) {
          throw new MatchingConfigError(`atLeast / exactly : un entier entre 1 et ${children.length}`, where);
        }
      }
      return { ...base, kind: 'group', spec: group, mode, children: byPriority(children) };
    }

    const rule = node as RuleSpec;
    const operator = registry.operators.get(rule.operator);
    if (!operator) throw new MatchingConfigError(`opérateur inconnu « ${rule.operator} »`, where);
    const dataType = registry.dataTypes.get(rule.type ?? 'unknown');
    if (!dataType) throw new MatchingConfigError(`type de donnée inconnu « ${rule.type} »`, where);
    if (operator.types && !operator.types.includes(dataType.name)) {
      throw new MatchingConfigError(`« ${operator.name} » n’accepte pas le type « ${dataType.name} »`, where);
    }
    checkEnum(rule.each, ['some', 'every', 'none'], 'each', where);
    checkEnum(rule.onMissing, ['error', 'mismatch', 'match', 'skip'], 'onMissing', where);
    checkEnum(rule.onInvalid, ['error', 'mismatch'], 'onInvalid', where);
    if (rule.timeoutMs !== undefined && !(rule.timeoutMs > 0)) {
      throw new MatchingConfigError('timeoutMs doit être positif', where);
    }
    for (const normalizer of rule.normalize ?? []) {
      checkEnum(normalizer, ['trim', 'lowercase', 'collapse-spaces', 'strip-accents'], 'normalize', where);
    }
    const dynamic = hasReference(rule.params);
    if (dynamic && operator.staticParams) {
      throw new MatchingConfigError(`« ${operator.name} » n’accepte pas de référence $ref / $context`, where);
    }
    try {
      const segments = rule.field === undefined ? undefined : toSegments(rule.field);
      const params = !dynamic && operator.prepare ? operator.prepare(rule.params, limits) : rule.params;
      return { ...base, kind: 'rule', spec: rule, segments, operator, dataType, dynamic, params };
    } catch (error) {
      throw new MatchingConfigError((error as Error).message, where);
    }
  };

  const root = visit(spec.match, 'n', null, 'match', 1);
  if (!root) throw new MatchingConfigError('la racine `match` est désactivée', path);
  return {
    id: spec.id,
    category,
    priority: spec.priority ?? 0,
    root,
    actions: compileActions(spec.actions, registry, `${path}.actions`),
    meta: spec.meta,
    nodeInfos,
  };
}
