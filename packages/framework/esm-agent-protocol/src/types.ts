/**
 * Types de référence du protocole `egen-agent.v1`.
 *
 * Source normative : annexe A du document d'architecture « L'agent qui agit dans l'interface »
 * (dépôt Core, dossier `docs/`). Toute modification passe d'abord par la documentation.
 */

/** Façon dont une étape ou une action est exécutée (§9). */
export type ExecutionMode = 'visual' | 'background' | 'free';

/** Façon dont l'agent commente ce qu'il fait (§10). */
export type PresentationStyle = 'direct' | 'didactic';

/** Plan d'exécution d'une capacité (§8). */
export type Plane = 'interface' | 'provider';

/** Classe de risque d'une action, calculée par la Gateway (§18). */
export type RiskClass = 'read' | 'write_reversible' | 'write_irreversible' | 'sensitive';

export type RunState =
  | 'planning'
  | 'awaiting_plan_approval'
  | 'running'
  | 'awaiting_approval'
  | 'paused'
  | 'succeeded'
  | 'partially_succeeded'
  | 'failed'
  | 'cancelled';

export type StepState = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped';

/**
 * Exécution d'un script par l'agent.
 *
 * Retrait du multitenancy (ADR-21) : le champ `tenant` a été supprimé de `Run`. Une instance EGEN est dédiée à une seule
 * organisation ; un run n'a donc plus de périmètre « tenant » à porter. CONTRAT BACKEND : ne plus attendre ni émettre
 * `tenant` dans un `Run`.
 */
export interface Run {
  runId: string;
  userId: string;
  /** Onglet auquel le run visuel est lié. */
  clientId: string;
  request: string;
  defaultMode: ExecutionMode;
  defaultStyle: PresentationStyle;
  state: RunState;
  replayOf?: { scriptId: string; version: number };
  plan: Step[];
  schemaVersion: number;
}

export interface Step {
  stepId: string;
  title: string;
  /** Sert à la réparation au rejeu. */
  intent: string;
  mode: ExecutionMode;
  modeLocked?: boolean;
  style?: PresentationStyle;
  successCriteria: Observation;
  plannedActions?: string[];
  substeps?: Step[];
  state: StepState;
}

export interface Action {
  /** Aussi clé d'idempotence. */
  actionId: string;
  stepId: string;
  capability: string;
  params: Record<string, unknown>;
  executionMode: ExecutionMode;
  /** Plan effectif (peut différer après bascule). */
  plane: Plane;
  /** Calculée par la Gateway. */
  riskClass: RiskClass;
  coveredByRequest?: { value: boolean; evidence?: string };
  expectedObservation?: Observation;
  commentary?: string;
}

export interface Target {
  declaredId?: string;
  ref?: string;
  role?: string;
  name?: string;
  label?: string;
  text?: string;
  within?: Target;
  nth?: number;
  appId?: string;
  frameId?: string;
  route?: string;
}

export type Observation =
  | { observe: 'route'; equals: string }
  | { observe: 'elementVisible'; target: Target }
  | { observe: 'textContains'; text: string; within?: Target }
  | { observe: 'fieldValue'; target: Target; equals: string }
  /** Relecture par connecteur. */
  | { observe: 'recordField'; field: string; equals: string }
  | { observe: 'dialogClosed' };

export interface ActionResult {
  ok: boolean;
  data?: unknown;
  observation?: Record<string, unknown>;
  verification?: { expected: Observation; observed: unknown; ok: boolean };
  error?: { code: string; message: string; retryable: boolean } | null;
  durationMs: number;
}

export interface JournalEvent {
  eventId: string;
  runId: string;
  /** Strictement croissant par run. */
  seq: number;
  /** Horloge serveur, ISO 8601. */
  ts: string;
  /** Catalogue du §16.4. */
  type: string;
  actor: { kind: 'agent' | 'user' | 'system'; id: string };
  stepId?: string;
  actionId?: string;
  data: Record<string, unknown>;
  /** Chaînage. */
  prevHash: string;
  schemaVersion: number;
}

export interface CapabilityDescriptor {
  id: string;
  title: string;
  description: string;
  plane: Plane;
  /** Schéma JSON. */
  parameters: object;
  /** Schéma JSON. */
  result?: object;
  riskClass: RiskClass;
  /** Plan interface. */
  requiredPrivileges?: string[];
  /** Plan provider. */
  requiredPermissions?: string[];
  /** Absent ou `null` : aucun équivalent à l'écran (§8.4, annexe B). */
  visualEquivalent?: { route: string; form?: string } | null;
  idempotent: boolean;
  supportsDryRun: boolean;
  timeoutMs: number;
  owner: string;
  version: string;
  deprecated?: { since: string; removeAfter: string };
  sensitiveParams?: string[];
}

export interface Script {
  scriptId: string;
  version: number;
  title: string;
  owner: string;
  /**
   * Portée de partage du script : `private` (son auteur), `team` (son équipe), `instance` (tous les utilisateurs de l'instance EGEN).
   * Retrait du multitenancy (ADR-21) : la valeur `'tenant'` est devenue `'instance'`, une instance étant dédiée à une organisation.
   * CONTRAT BACKEND : lire et écrire `instance` à la place de `tenant` ; la valeur `tenant` n'est plus acceptée.
   */
  visibility: 'private' | 'team' | 'instance';
  needsReview?: boolean;
  parameters: ScriptParameter[];
  /** Étapes rejouables, avec cibles à critères multiples. */
  steps: ScriptStep[];
  meta: {
    apps: string[];
    runtimeVersion: string;
    createdAt: string;
    appVersions?: Record<string, string>;
  };
}

/** Condition d'exécution d'une action de script. Seule valeur définie : le champ est absent de l'interface (§9.4). */
export type ScriptCondition = 'ui-field-absent';

/** Une action d'un script : une capacité, sa cible à l'écran et ses paramètres (`{{nom}}` renvoie à un `ScriptParameter`). */
export interface ScriptAction {
  capability: string;
  target?: Target;
  params: Record<string, unknown>;
  /** Action de repli, jouée seulement si la condition est vraie. */
  onlyIf?: ScriptCondition;
}

/**
 * Une étape d'un script enregistré. Contrairement à `Step` (l'étape d'un run en cours), elle ne
 * porte **pas** d'état d'exécution (`state`) : un script décrit une procédure, pas une exécution.
 */
export interface ScriptStep {
  stepId: string;
  title: string;
  /** Sert à la réparation au rejeu. */
  intent: string;
  mode: ExecutionMode;
  modeLocked?: boolean;
  style?: PresentationStyle;
  /** Critère de réussite ; facultatif dans un script. */
  successCriteria?: Observation;
  actions: ScriptAction[];
}

export interface ScriptParameter {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'choice' | 'reference' | 'file';
  required: boolean;
  default?: unknown;
  validation?: object;
  /** Valeur fictive pour les tutoriels. */
  sample?: unknown;
  sensitive?: boolean;
}

export type TutorialFormat = 'live' | 'guide' | 'sheet' | 'shots' | 'video';

export interface Tutorial {
  tutorialId: string;
  scriptRef: { scriptId: string; version: number };
  locale: string;
  status: 'draft' | 'review' | 'published' | 'needs_review' | 'archived';
  verifiedAt?: string;
  interfaceVersion?: string;
  formats: Partial<Record<TutorialFormat, { available: boolean; mediaRef?: string; generatedAt?: string }>>;
}
