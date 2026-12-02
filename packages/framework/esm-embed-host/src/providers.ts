import type { AuditEvent, EnvironmentInfo, NotificationCloseReason, PublishOptions } from '@egen-civitas/esm-embed-protocol';
export type Unsub = () => void;

/** Valeur lisible et observable fournie par le Core. */
export interface Watchable<T> {
  get(): T | Promise<T>;
  subscribe?(cb: (value: T) => void): Unsub;
}

/** Métadonnées fournies par le bus avec chaque événement livré. */
export interface EventMetaIn {
  id?: string;
  source?: string;
  ts?: number;
  v?: number;
  correlationId?: string;
  to?: string;
}

export interface CallerContext {
  /** Nom du module de l'app appelante (non falsifiable : porté par la connexion, pas par le message). */
  moduleName: string;
}

/** Ce que le Core peut renvoyer de `show` pour suivre son toast (tout est optionnel : renvoyer `void`/`boolean` reste valide). */
export interface NotificationShown {
  displayed?: boolean;
  /** Résolue à la fermeture du toast, avec sa cause. Absente : l'hôte estime la fermeture à `timeoutMs` (6 s par défaut). */
  closed?: Promise<NotificationCloseReason>;
  /** Ferme le toast sur demande de l'app (`dismiss`). */
  dismiss?: () => void;
}

export interface NotificationInput {
  /** Clé de dédoublonnage facultative : un même `id` ne produit pas deux toasts rapprochés. */
  id?: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  subtitle?: string;
  timeoutMs?: number;
  /** Bouton du toast : le Shell publie `topic` sur le bus d'événements (aucun code n'est exécuté). */
  action?: { label: string; topic: string };
}

export interface ExtensionInfo {
  name: string;
  moduleName: string;
  order?: number;
  meta: Record<string, unknown>;
}

/**
 * Services du Core mis à disposition des apps embarquées. Toute capacité sans fournisseur est
 * automatiquement refusée à la négociation (`UNAVAILABLE`) : on ne promet que ce qu'on sait servir.
 *
 * Règle d'or (doc 17 §2) : seulement ce dont le Core est lui-même la source. Pas d'identité/session, de droits, de thème ni d'appels
 * API relayés : l'app les obtient directement auprès de leurs sources (Keycloak, backends, service de thèmes).
 */
export interface HostProviders {
  tenant?: Watchable<{ id: string | null }>;
  /** `set` (optionnel) : demande de changement de langue d'une app ayant `write` dans son grant `locale` ; le Core reste la source. */
  locale?: Watchable<string> & { set?(tag: string, ctx: CallerContext): void | Promise<void> };
  config?: Watchable<Record<string, unknown>>;
  /** Environnement du Shell pour `config.environment()` : clés FERMÉES (D-09). Absent : non servi (`UNKNOWN_METHOD`). */
  environment?: () => EnvironmentInfo | Promise<EnvironmentInfo>;
  /**
   * Journal d'audit du Shell (A6) : reçoit des événements SANS charge utile (voir `AuditEvent`). Synchrone, jamais bloquant :
   * une exception du récepteur est avalée et ne perturbe jamais l'app.
   */
  audit?: (e: AuditEvent) => void;
  flags?: { isEnabled(name: string): boolean | Promise<boolean>; subscribe?(cb: () => void): Unsub };
  /**
   * Bus d'événements du Shell. `publish`/`subscribe` historiques inchangés ; les paramètres ajoutés sont optionnels (un fournisseur
   * plus ancien qui les ignore reste valide : `meta.source` vaut alors `unknown`, `to` n'est pas appliqué).
   * Le fournisseur DOIT poser `source` lui-même (depuis `ctx.moduleName`, jamais depuis la charge utile).
   */
  events?: {
    publish(topic: string, payload: unknown, ctx: CallerContext, options?: PublishOptions): void;
    subscribe(topic: string, cb: (payload: unknown, meta?: EventMetaIn) => void, ctx?: CallerContext): Unsub;
  };
  /** Affiche le toast dans l'interface du Core ; retourne `false` si non affiché (doublon, etc.). Le Core attribue le toast à son app d'origine. */
  notifications?: { show(n: NotificationInput, ctx: CallerContext): void | boolean | NotificationShown | Promise<void | boolean | NotificationShown> };
  dialogs?: {
    confirm(d: { title: string; message: string; danger?: boolean }, ctx: CallerContext): boolean | Promise<boolean>;
    /** Information à acquitter. Absente : `dialogs.alert` n'est pas servie (`UNKNOWN_METHOD`) — jamais simulée par un `confirm`. */
    alert?(d: { title: string; message: string }, ctx: CallerContext): void | Promise<void>;
  };
  /** Extensions attachées à un slot du Core (apps internes, framework, autres apps) : métadonnées seulement, jamais le rendu. */
  extensions?: { list(slot: string): ExtensionInfo[] | Promise<ExtensionInfo[]>; subscribe?(slot: string, cb: (list: ExtensionInfo[]) => void): Unsub };
  /**
   * Télémétrie. `log` et `metric` sont obligatoires ; `error`, `trace` et `health` sont optionnels : absents, l'hôte les ramène
   * à `log`/`metric` (un fournisseur plus ancien reste valide). Le `moduleName` d'attribution est posé par l'hôte (`from`).
   * `redact` (optionnel) masque les données d'une app AVANT tout envoi ; s'il lève, les données sont abandonnées.
   */
  telemetry?: {
    log(level: 'debug' | 'info' | 'warn' | 'error', message: string, ctx: Record<string, unknown> | undefined, from: CallerContext): void;
    metric(name: string, value: number, tags: Record<string, unknown> | undefined, from: CallerContext): void;
    error?(e: { name: string; message: string; stack?: string }, ctx: Record<string, unknown> | undefined, from: CallerContext): void;
    trace?(name: string, durationMs: number, ok: boolean, ctx: Record<string, unknown> | undefined, from: CallerContext): void;
    health?(status: 'ok' | 'degraded' | 'failing', detail: string | undefined, from: CallerContext): void;
    redact?(data: Record<string, unknown>, kind: 'log' | 'metric' | 'error' | 'trace', from: CallerContext): Record<string, unknown>;
  };
}
