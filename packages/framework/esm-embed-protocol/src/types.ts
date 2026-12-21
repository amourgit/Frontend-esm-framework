import type { ErrorCode } from './constants.js';
import type { WireError } from './errors.js';
import type { IframeRights } from './iframe.js';

export type CapabilityId =
  | 'locale'
  | 'navigation'
  | 'events'
  | 'notifications'
  | 'dialogs'
  | 'flags'
  | 'config'
  | 'telemetry'
  | 'extensions'
  | 'lifecycle';

/** Configuration d'un grant (ex. `{ publish: [...] }` pour `events`). Objet simple, valeurs clonables. */
export type GrantConfig = Record<string, unknown>;

export interface CapabilityRequest {
  id: string;
  version: number;
}

export interface CapabilityDenied {
  id: string;
  reason: 'UNKNOWN' | 'VERSION' | 'NOT_APPROVED' | 'UNAVAILABLE';
}

export interface CapabilityGranted {
  id: CapabilityId;
  version: number;
  config: GrantConfig;
}

/* ───────── Poignée de main (window.postMessage) ───────── */

export interface Envelope<T> {
  egen: number;
  moduleName: string;
  message: T;
}

export interface HelloMessage {
  kind: 'hello';
  nonce: string;
  protocols: number[];
  hostVersion?: string;
}

export interface ConnectMessage {
  kind: 'connect';
  nonce: string;
  protocol: number;
  sdk?: string;
  requested: CapabilityRequest[];
}

export interface PortMessage {
  kind: 'port';
  nonce: string;
  protocol: number;
  granted: CapabilityGranted[];
  denied: CapabilityDenied[];
  hostVersion?: string;
}

/** L'app, chargée après l'événement `load` de l'iframe, demande à l'hôte de renvoyer `hello`. */
export interface ProbeMessage {
  kind: 'probe';
}

export type HandshakeMessage = HelloMessage | ConnectMessage | PortMessage | ProbeMessage;

/* ───────── RPC (MessagePort) ───────── */

export type RpcMessage =
  | { t: 'req'; id: number; cap: string; m: string; a: unknown[] }
  | { t: 'res'; id: number; ok: true; v?: unknown }
  | { t: 'res'; id: number; ok: false; e: WireError }
  | { t: 'sub'; id: number; cap: string; ev: string }
  | { t: 'unsub'; sid: number }
  | { t: 'evt'; sid: number; v?: unknown }
  | { t: 'ping' }
  | { t: 'pong' }
  | { t: 'bye' };

export type { ErrorCode, WireError };

/* ───────── Déclaration de l'app (egen-config.json) ───────── */

export type EmbedTechnology = 'nextjs' | 'react' | 'vue' | 'angular' | 'svelte' | 'vanilla' | 'static' | 'other';
/** Mode d'intégration déclaré par un manifeste v2 (doc SDK 08 §2). Le Shell décide du mode réellement autorisé. */
export type EmbedIntegration = 'embedded' | 'native' | 'webcomponent';
export type NavigationMode = 'none' | 'history' | 'hash';

/**
 * Contribution d'une app embarquée à un slot d'extension du Core (apps internes ou framework).
 * Rendue par le Core : `view` absent → contribution déclarative (seule `meta` est lue par le slot, ex. entrée de navigation) ;
 * `view` présent → le Core affiche cette page de l'app dans une iframe dédiée à l'intérieur du slot.
 */
export interface EmbedExtensionDecl {
  /** Nom unique dans l'app (`[a-z0-9-]`). */
  name: string;
  /** Slot cible (ex. `topbar-nav-slot`, `shell-rail-left-slot`, un slot d'une app interne). Soumis à l'approbation de l'opérateur. */
  slot: string;
  /** Chemin interne de l'app affiché dans le slot (`/_egen/chip`). */
  view?: string;
  order?: number;
  /** Privilèges EGEN requis pour afficher la contribution (appliqués par le Core, qui reste l'autorité d'affichage). */
  privileges?: string[];
  featureFlag?: string;
  /** Données lues par le slot (≤ 4 Ko). `iconUrl` doit être https de la même origine que l'app. */
  meta?: Record<string, unknown>;
  /** Hauteur initiale (px) de la vue ; l'app peut la modifier via `navigation.resize`. */
  height?: number;
}

export interface EmbedManifest {
  /** `1` : contrat historique ; `2` : v1 + champs additifs (ci-dessous, réservés à la v2). Un manifeste v1 reste valide. */
  manifestVersion: 1 | 2;
  name: string;
  version: string;
  title: string;
  url: string;
  route: string;
  technology: EmbedTechnology;
  navigation: { mode: NavigationMode; basePath?: string; sensitiveParams?: string[] };
  placement?: { rail?: 'left' | 'right' | 'bottom'; group?: string; icon?: string };
  capabilities: Partial<Record<CapabilityId, GrantConfig>>;
  /** Composants que l'app contribue aux slots du Core. */
  extensions?: EmbedExtensionDecl[];
  /** Droits d'iframe demandés (`sandbox`, `allow`) ; effectifs uniquement s'ils sont approuvés par l'opérateur (doc 17 §7 bis). */
  iframe?: IframeRights;
  /** Configuration publique de l'app servie par la capacité `config` (≤ 8 Ko, rien de secret). */
  config?: Record<string, unknown>;
  /**
   * Authentification de l'app (v2). Le Core ne transporte JAMAIS de jeton ni ne crée de session
   * (règle d'or, doc 17 §2) : `silentSso` désigne seulement le chemin INTERNE de l'app qui démarre
   * son propre flux OIDC silencieux (ex. `/oauth/openid/login?prompt=none`). Le Shell le charge dans
   * une iframe cachée au montage, puis recharge l'app : si Keycloak a une session, l'app obtient la
   * sienne sans UI ; sinon elle retombe sur sa page de login habituelle.
   */
  auth?: { silentSso?: string };

  /* ── Champs additifs de la v2 ── */
  /** Description courte (≤ 500). */
  description?: string;
  publisher?: { name: string; url?: string };
  /** Mode d'intégration visé (défaut : `embedded`). */
  integration?: EmbedIntegration;
  /** Point d'entrée (chemin interne) ouvert par défaut ; défaut : `/`. */
  entry?: string;
  /** Contrainte de version du SDK, ex. `^0.8.0` (comparée par le Shell). */
  sdk?: { range: string };
  /** Intents fournis (`objet-action`, ex. `dossier-ouvrir`) — gouvernés par l'opérateur (D-06). */
  provides?: Array<{
    intent: string;
    /** Chemin interne ; `:nom` est remplacé par le paramètre de même nom. */
    path: string;
    /**
     * Paramètres de requête que l'app accepte en plus du chemin (`?onglet=…`), ex. `['onglet', 'page']`. Liste fermée : tout autre
     * paramètre fourni par l'appelant est ignoré. Jamais un paramètre sensible (`token`, `code`…) ni un nom déjà présent dans le chemin.
     */
    query?: string[];
  }>;
  /** Schéma (objet JSON ≤ 8 Ko) décrivant la configuration publique attendue. */
  configSchema?: Record<string, unknown>;
  /** Langues gérées (BCP 47). */
  locales?: string[];
}

/* ───────── Navigation étendue (navigation@1, méthodes additives) ───────── */

export interface NavigateOptions {
  /** Remplace l'entrée d'historique au lieu d'en ajouter une. */
  replace?: boolean;
  /** `newTab` ouvre toujours une route DU SHELL, jamais une URL arbitraire. */
  target?: 'self' | 'newTab';
  query?: Record<string, string | number | boolean | null>;
  hash?: string;
  /** `app` : le chemin est relatif à la route de l'app (`manifest.route`) ; `shell` (défaut) : chemin du Shell. */
  relativeTo?: 'shell' | 'app';
}

export interface RouteInfo {
  path: string;
  query: Record<string, string>;
  hash: string;
  app?: string;
  title?: string;
}

export type NavigationResult = { status: 'done'; path: string } | { status: 'blocked'; reason: 'dirty-declined' | 'forbidden-by-shell' };

/* ───────── Cycle de vie (lifecycle@1, spec §6) ───────── */

/** États communs à tous les modes d'intégration. `standalone` : état unique, aucune transition pilotée par un hôte. */
export type LifecycleState = 'connecting' | 'ready' | 'active' | 'hidden' | 'closing' | 'closed' | 'failed' | 'standalone';

/* ───────── Événements étendus (events@1, spec §5.2) ───────── */

export interface PublishOptions {
  /** Module destinataire (`moduleName`) ou `shell` : limite la distribution. */
  to?: string;
  /** Rattache un événement à une requête (`request`/`respond`). */
  correlationId?: string;
  /** Version du schéma de la charge utile (voir `define`). */
  v?: number;
}

/** Métadonnées posées par le Shell : `source` vient de la connexion approuvée, jamais du message de l'app. */
export interface EventMeta {
  id: string;
  /** `moduleName` de l'émetteur, `shell` pour le Core, `unknown` si le fournisseur du Core ne l'indique pas. */
  source: string;
  ts: number;
  v?: number;
  correlationId?: string;
}

export interface EgenEvent<T = unknown> {
  topic: string;
  payload: T;
  meta: EventMeta;
}

/* ───────── Notifications étendues (notifications@1, spec §4.1) ───────── */

export type NotificationCloseReason = 'user' | 'timeout' | 'api' | 'deduplicated';

/** Action d'un toast : ne déclenche AUCUN code, le Shell publie `topic` sur le bus d'événements que l'app écoute. */
export interface NotificationAction {
  label: string;
  topic: string;
}

/* ───────── Configuration et environnement (config@1, spec §10) ───────── */

/** Clés FERMÉES de `config.environment()` (D-09) : aucune autre information d'infrastructure n'est exposée. */
export interface EnvironmentInfo {
  name: 'production' | 'staging' | 'development';
  appBaseUrl: string;
}

/* ───────── Audit du Shell (A6) : JAMAIS de charge utile ───────── */

export type AuditOutcome = 'ok' | ErrorCode;

/**
 * Événements d'audit émis par l'hôte vers `HostProviders.audit`. Ils décrivent QUI a fait QUOI et avec quel résultat — jamais les
 * arguments ni les valeurs retournées (aucune charge utile, aucun message, aucun sujet d'événement) : le journal d'un Shell ne doit
 * pas devenir une copie des données des apps.
 */
export type AuditEvent =
  | { kind: 'connection.opened'; moduleName: string; ts: number; granted: string[]; denied: Array<{ id: string; reason: string }> }
  | { kind: 'connection.closed'; moduleName: string; ts: number; reason: string }
  | { kind: 'call'; moduleName: string; ts: number; capability: string; method: string; outcome: AuditOutcome; durationMs: number }
  | { kind: 'subscribe'; moduleName: string; ts: number; capability: string; outcome: 'ok' | 'DENIED' };
