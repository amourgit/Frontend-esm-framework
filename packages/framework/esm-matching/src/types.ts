/** Contrats publics du système de matching. Aucune logique ici. */

export type MatchOutcome = 'matched' | 'mismatched' | 'error' | 'skipped';
export type NodeStatus = 'pending' | 'running' | MatchOutcome;
export type RunStatus = 'running' | 'applying-actions' | 'completed' | 'cancelled' | 'timed-out' | 'failed';
export type ActionScope = 'rule' | 'group' | 'matcher' | 'category' | 'run';
export type ExecutionMode = 'sequential' | 'parallel';
export type GroupMode = 'all' | 'any' | 'none' | { atLeast: number } | { exactly: number };

export type ReasonCode =
  | 'missing'
  | 'type-mismatch'
  | 'reference-missing'
  | 'invalid-params'
  | 'operator-error'
  | 'timeout'
  | 'aborted'
  | 'gate'
  | 'gate-error'
  | 'not-evaluated'
  | 'invalid-input';

export interface ActionSpec {
  type: string;
  params?: Record<string, unknown>;
  /** `stop` : l'échec de cette action annule les actions restantes du run. Défaut : `continue`. */
  onFailure?: 'continue' | 'stop';
}

export interface OutcomeActions {
  onMatch?: ReadonlyArray<ActionSpec>;
  onMismatch?: ReadonlyArray<ActionSpec>;
  onError?: ReadonlyArray<ActionSpec>;
}

export type MissingPolicy = 'error' | 'mismatch' | 'match' | 'skip';
export type InvalidPolicy = 'error' | 'mismatch';
export type Quantifier = 'some' | 'every' | 'none';
export type Normalizer = 'trim' | 'lowercase' | 'collapse-spaces' | 'strip-accents';

interface NodeSpecBase {
  /** Identifiant unique dans le matcher. Généré (`n`, `n.0`…) si absent. */
  id?: string;
  label?: string;
  /** Inverse `matched` / `mismatched`. N'inverse jamais `error`. */
  negate?: boolean;
  enabled?: boolean;
  /** Plus grand = évalué plus tôt parmi les frères. */
  priority?: number;
  /** Porte : le nœud n'est évalué que si cette condition réussit. */
  when?: NodeSpec;
  actions?: OutcomeActions;
  /** Données libres de l'application, recopiées dans la progression et le résultat. */
  meta?: Record<string, unknown>;
}

export interface RuleSpec extends NodeSpecBase {
  /** Chemin du champ (`a.b.0.c` ou `['a', 'b']`). Absent : la donnée entière. */
  field?: string | ReadonlyArray<string | number>;
  /** Type de donnée attendu. Défaut : `unknown` (aucune vérification). */
  type?: string;
  /** Autorise la conversion (ex. `"12"` vers 12). Défaut : faux. */
  coerce?: boolean;
  operator: string;
  params?: unknown;
  normalize?: ReadonlyArray<Normalizer>;
  /** Le champ est une liste : applique l'opérateur (et le type) à chaque élément. */
  each?: Quantifier;
  timeoutMs?: number;
  onMissing?: MissingPolicy;
  onInvalid?: InvalidPolicy;
}

export interface GroupSpec extends NodeSpecBase {
  /** Défaut : `all` (ET). `any` = OU. */
  mode?: GroupMode;
  rules: ReadonlyArray<NodeSpec>;
  execution?: ExecutionMode;
  shortCircuit?: boolean;
}

export type NodeSpec = RuleSpec | GroupSpec;

export interface MatcherSpec {
  id: string;
  category?: string;
  label?: string;
  priority?: number;
  enabled?: boolean;
  match: NodeSpec;
  actions?: OutcomeActions;
  meta?: Record<string, unknown>;
}

export interface CategorySpec {
  strategy?: 'all' | 'first-match';
  execution?: ExecutionMode;
  /** `first-match` seulement : que faire si un matcher est en erreur. Défaut : `stop`. */
  onError?: 'stop' | 'continue';
  priority?: number;
  actions?: OutcomeActions;
}

export type DataTypeResult = { ok: true; value: unknown } | { ok: false };

export interface DataType {
  name: string;
  parse(value: unknown, options: { coerce: boolean }): DataTypeResult;
}

export interface OperatorContext {
  /** Donnée entière (copie gelée). */
  input: unknown;
  /** Contexte fourni par l'application au run (copie gelée). */
  context: unknown;
  signal: AbortSignal;
}

export interface Operator {
  name: string;
  /** Types de données acceptés. Absent : tous. */
  types?: ReadonlyArray<string>;
  /** L'opérateur reçoit `undefined` quand le champ est absent. */
  acceptsMissing?: boolean;
  /** Interdit les références `$ref` / `$context` dans les paramètres. */
  staticParams?: boolean;
  /** Les paramètres sont comparés à la valeur : `normalize` s'applique aussi à eux. */
  normalizeParams?: boolean;
  /** Valide et prépare les paramètres. Doit lever une erreur s'ils sont invalides. */
  prepare?(params: unknown, limits: MatchingLimits): unknown;
  evaluate(value: unknown, params: any, context: OperatorContext): boolean | Promise<boolean>;
}

export interface MatchingLimits {
  maxDepth: number;
  maxNodes: number;
  maxMatchers: number;
  maxInputNodes: number;
  maxRegexPatternLength: number;
  maxRegexInputLength: number;
  allowUnsafeRegex: boolean;
  runTimeoutMs: number;
  ruleTimeoutMs: number;
  concurrency: number;
}

export interface FeedbackMessage {
  title: string;
  message?: string;
  kind?: 'info' | 'success' | 'warning' | 'error';
}

export interface StoreWrite {
  name: string;
  key: string;
  value: unknown;
  mode: 'set' | 'append';
}

export interface MatchingPorts {
  navigate?(to: string): void | Promise<void>;
  toast?(message: FeedbackMessage): void | Promise<void>;
  notify?(message: FeedbackMessage): void | Promise<void>;
  store?(write: StoreWrite): void | Promise<void>;
  emit?(event: string, detail: unknown): void | Promise<void>;
}

/** Ce qu'une action reçoit. */
export interface ActionContext {
  runId: string;
  scope: ActionScope;
  outcome: MatchOutcome;
  category?: string;
  matcherId?: string;
  nodeId?: string;
  input: unknown;
  context: unknown;
  signal: AbortSignal;
  ports: MatchingPorts;
}

export interface ActionHandler {
  name: string;
  /** Ports indispensables : vérifiés à l'enregistrement d'un matcher. */
  requires?: ReadonlyArray<keyof MatchingPorts>;
  prepare?(params: Record<string, unknown>): Record<string, unknown>;
  run(params: any, context: ActionContext): void | Promise<void>;
}

export interface MatchingPolicy {
  /** Liste blanche des types d'action. Absente : toutes les actions enregistrées. */
  allowedActions?: ReadonlyArray<string>;
  /** Origines externes autorisées pour `navigate` (ex. `https://exemple.org`). Défaut : aucune. */
  allowedOrigins?: ReadonlyArray<string>;
  /** Dernier mot de l'application avant chaque action. `false` ou une erreur : action refusée. */
  authorize?(action: ActionSpec, context: ActionContext): boolean | Promise<boolean>;
}

export interface NodeSnapshot {
  key: string;
  id: string;
  matcherId: string;
  category: string;
  parentKey: string | null;
  kind: 'rule' | 'group';
  role: 'match' | 'child' | 'gate';
  label?: string;
  meta?: Readonly<Record<string, unknown>>;
  status: NodeStatus;
  reason?: ReasonCode;
}

export interface MatcherResult {
  id: string;
  category: string;
  outcome: MatchOutcome;
  meta?: Readonly<Record<string, unknown>>;
}

export interface CategoryResult {
  name: string;
  outcome: MatchOutcome;
  matched: ReadonlyArray<string>;
  mismatched: ReadonlyArray<string>;
  errored: ReadonlyArray<string>;
  skipped: ReadonlyArray<string>;
}

export interface ActionReport {
  type: string;
  scope: ActionScope;
  outcome: MatchOutcome;
  category?: string;
  matcherId?: string;
  nodeId?: string;
  status: 'done' | 'failed' | 'denied' | 'planned';
  error?: string;
}

export interface MatchProgress {
  total: number;
  done: number;
  /** De 0 à 1. */
  ratio: number;
}

/** État observable d'un run. Un nouvel objet à chaque changement. Ne contient jamais la donnée. */
export interface MatchSnapshot {
  runId: string;
  status: RunStatus;
  outcome?: MatchOutcome;
  progress: MatchProgress;
  nodes: Readonly<Record<string, NodeSnapshot>>;
  matchers: Readonly<Record<string, NodeStatus>>;
  categories: Readonly<Record<string, NodeStatus>>;
  actions: ReadonlyArray<ActionReport>;
}

export interface MatchResult {
  runId: string;
  status: Exclude<RunStatus, 'running' | 'applying-actions'>;
  outcome: MatchOutcome;
  matchers: Readonly<Record<string, MatcherResult>>;
  categories: Readonly<Record<string, CategoryResult>>;
  nodes: Readonly<Record<string, NodeSnapshot>>;
  actions: ReadonlyArray<ActionReport>;
  error?: string;
}

export type MatchEvent = { runId: string; seq: number } & (
  | { type: 'run:start'; total: number }
  | { type: 'node:start'; node: NodeSnapshot }
  | { type: 'node:end'; node: NodeSnapshot; progress: MatchProgress }
  | { type: 'matcher:end'; matcher: MatcherResult }
  | { type: 'category:end'; category: CategoryResult }
  | { type: 'action:end'; action: ActionReport }
  | { type: 'run:end'; status: MatchResult['status']; outcome: MatchOutcome }
);

/** Réponse du mode immédiat (`engine.test`). */
export interface MatchTestResult {
  outcome: MatchOutcome;
  matchers: Readonly<Record<string, MatchOutcome>>;
  categories: Readonly<Record<string, MatchOutcome>>;
}

export interface RunOptions {
  /** Limite le run à ces catégories. Un nom inconnu lève une erreur. */
  categories?: ReadonlyArray<string>;
  /** Limite le run à ces matchers. Un identifiant inconnu lève une erreur. */
  matchers?: ReadonlyArray<string>;
  context?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Évalue tout et liste les actions (`planned`) sans les exécuter. */
  dryRun?: boolean;
  actionTiming?: 'after-run' | 'immediate';
  /** Actions au niveau du run entier. Remplacent celles du moteur. */
  actions?: OutcomeActions;
  onEvent?(event: MatchEvent): void;
}

export interface MatchRun {
  readonly id: string;
  readonly result: Promise<MatchResult>;
  getSnapshot(): MatchSnapshot;
  /** Appelé à chaque changement d'état. Retourne la fonction de désabonnement. */
  subscribe(listener: (snapshot: MatchSnapshot) => void): () => void;
  /** Appelé à chaque événement détaillé. */
  onEvent(listener: (event: MatchEvent) => void): () => void;
  cancel(): void;
}
