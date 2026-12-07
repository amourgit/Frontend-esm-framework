/**
 * Catalogue des messages du canal `egen-agent.v1` : un payload typé par type de message.
 *
 * Sources :
 *  - liste des messages : étape F1.2 du document de suivi (20), complétée par la décision I6 (23) ;
 *  - `run.*` et `conversation.message.options` : §12.5 du document d'architecture ;
 *  - `session.hello` : étape F2.2 ; catalogue (`tools.*`) : §12.2 et F2.6 ; `tool.call` : F2.4 ;
 *  - formes que la documentation ne précise pas encore (`context.update`, `conversation.*`,
 *    `speech.*`, `ping`/`pong`) : reprises du protocole du canal existant (archive, annexe F),
 *    avec le vocabulaire « agent ». Elles sont consignées au point I7 du document de suivi.
 */
import type {
  Action,
  ActionResult,
  CapabilityDescriptor,
  ExecutionMode,
  JournalEvent,
  PresentationStyle,
  RiskClass,
  RunState,
  Step,
} from './types.js';
import type { Envelope } from './envelope.js';

/* ───────── Session ───────── */

/**
 * Réponse du serveur à `session.hello` (F2.2) : la session et les capacités **retenues**. Le client
 * n'utilise que celles-ci. `sessionId` est le `sub` des ordres signés qui suivent.
 */
export interface SessionWelcomePayload {
  sessionId: string;
  /** Version du protocole retenue par le serveur. */
  protocol: number;
  capabilities: string[];
  /** Intervalle de battement attendu (ms). */
  heartbeatMs?: number;
}

/** Premier message après l'ouverture du socket (F2.2). */
export interface SessionHelloPayload {
  clientId: string;
  /** Version du protocole parlée par le client (1 pour `egen-agent.v1`). */
  protocol: number;
  /** Langue de l'utilisateur : le commentaire de l'agent est produit dans cette langue. */
  locale?: string;
  /** Capacités annoncées, dont `agent-runs.v1` : le backend n'envoie `run.*` que si elle y figure. */
  capabilities: string[];
  /** Identifiant d'une session précédente à reprendre. */
  resumeSessionId?: string;
}

/**
 * Instantané du contexte EGEN : utilisateur, route courante, ce qui est à l'écran.
 * (Retrait du multitenancy, ADR-21 : le contexte ne porte plus de notion de tenant ; une instance EGEN est dédiée à une organisation.)
 */
export interface ContextUpdatePayload {
  revision: number;
  context: unknown;
  /** Vrai si le contexte a été tronqué pour respecter la taille maximale. */
  truncated: boolean;
  size: number;
}

/* ───────── Catalogue des capacités (plan Interface) ───────── */

/** Catalogue complet, filtré par les droits de l'utilisateur courant (F2.6). */
export interface ToolsSyncPayload {
  revision: number;
  capabilities: CapabilityDescriptor[];
}

/** Ajouts et retraits depuis la révision précédente. */
export interface ToolsDeltaPayload {
  revision: number;
  upsert: CapabilityDescriptor[];
  /** Identifiants (`CapabilityDescriptor.id`) retirés. */
  removed: string[];
}

/* ───────── Ordres d'exécution à l'écran ───────── */

/** Ordre du backend. En mode `enforce`, c'est le contenu **signé** (`jws`) qui fait foi (F2.4). */
export interface ToolCallPayload {
  /** Identifiant de l'appel ; sert de `jti` (unicité, protection contre le rejeu). */
  callId: string;
  /** Identifiant de la capacité à exécuter (ex. `ui.click`). */
  tool: string;
  arguments: Record<string, unknown>;
  timeoutMs?: number;
  runId?: string;
  /** Clé d'idempotence de l'action. */
  actionId?: string;
  /** Signature JWS compacte (RFC 7515). */
  jws?: string;
}

/** Résultat normalisé d'un `tool.call` (§12.7). */
export interface ToolResultPayload {
  callId: string;
  result: ActionResult;
}

/** Annule un ordre non encore exécuté. */
export interface ToolCancelPayload {
  callId: string;
}

/* ───────── Suivi et contrôle des runs (capacité `agent-runs.v1`, §12.5) ───────── */

/** Backend → navigateur : un événement du journal, avec son numéro d'ordre. */
export interface RunEventPayload {
  runId: string;
  /** Strictement croissant par run : un trou déclenche `run.sync`. */
  seq: number;
  /** Horloge serveur, ISO 8601. */
  ts: string;
  event: JournalEvent;
}

/** Accord en attente (contenu de `approval.requested`, §16.4). */
export interface PendingApproval {
  approvalId: string;
  /** Ce qui est demandé. */
  action: Action;
  riskClass: RiskClass;
}

/** Backend → navigateur : état du run, à la reconnexion ou à la demande. */
export interface RunSnapshotPayload {
  runId: string;
  state: RunState;
  /** Plan courant. */
  plan: Step[];
  /** Dernier `seq` inclus dans cet instantané. */
  lastSeq: number;
  pendingApproval: PendingApproval | null;
}

/** Commandes de l'utilisateur sur un run (§17.4). */
export type RunCommand = 'pause' | 'resume' | 'cancel' | 'next' | 'approve' | 'deny' | 'set_style' | 'set_mode';

/**
 * Navigateur → backend. Authentifié par la session du canal ; le backend vérifie que l'émetteur
 * est le propriétaire du run. Une commande n'est jamais appliquée localement.
 */
export type RunControlPayload =
  | { runId: string; command: 'pause' }
  | { runId: string; command: 'resume' }
  | { runId: string; command: 'cancel' }
  | { runId: string; command: 'next' }
  /** `approve` et `deny` sont liés à un `approvalId` et à l'empreinte de l'action approuvée (§18.5). */
  | { runId: string; command: 'approve'; approvalId: string }
  | { runId: string; command: 'deny'; approvalId: string }
  | { runId: string; command: 'set_style'; payload: { style: PresentationStyle } }
  | { runId: string; command: 'set_mode'; payload: { mode: ExecutionMode } };

/** Ce que seul le navigateur peut observer. */
export interface RunObservationPayload {
  runId: string;
  kind: 'user_intervention' | 'guided_step_done' | 'view_changed';
  data: Record<string, unknown>;
}

/** Après une coupure : demande des événements manqués, au-delà du dernier `seq` reçu. */
export interface RunSyncPayload {
  runId: string;
  afterSeq: number;
}

/* ───────── Conversation ───────── */

/** Message texte de l'utilisateur. Ouvre un flux de réponse (`replyTo` = `id` de ce message). */
export interface ConversationMessagePayload {
  text: string;
  /** Mode de **conversation** (texte, voix…) : sans rapport avec le mode d'exécution ; inchangé (M8). */
  mode?: string;
  /** Ajout facultatif, ignoré par un serveur qui ne le connaît pas. */
  options?: { executionMode?: ExecutionMode; presentationStyle?: PresentationStyle };
}

/** Message vocal de l'utilisateur : l'énoncé complet, encodé en base64 (§10, §11.2). */
export interface ConversationAudioPayload {
  base64Audio: string;
  mimeType: string;
  mode?: string;
  transcriptHint?: string;
}

/** Fragment audio de la réponse vocale : PCM 16 bits petit-boutiste, mono, en base64, pour une lecture en direct. */
export interface ConversationAudioChunkPayload {
  base64: string;
  /** Numéro d'ordre du fragment dans la réponse. */
  seq: number;
  sampleRate?: number;
  /** Vrai pour le dernier fragment. */
  final?: boolean;
}

/** Fragment de la réponse en cours. */
export interface ConversationDeltaPayload {
  text: string;
}

/** Fin du flux de réponse. */
export interface ConversationEndPayload {
  text?: string;
}

export interface ConversationErrorPayload {
  message: string;
  code?: string;
}

/* ───────── Voix ───────── */

/** Demande de synthèse vocale ; la réponse est `speech.audio`. */
export interface SpeechRequestPayload {
  text: string;
  voice?: string;
}

export interface SpeechAudioPayload {
  audioBase64: string | null;
  error?: string;
}

/* ───────── Battement ───────── */

export interface PingPayload {
  t: number;
}

export interface PongPayload {
  t: number;
}

/* ───────── Les 23 messages, par sens ───────── */

/** Messages envoyés par le navigateur au backend. */
export interface ClientMessagePayloads {
  'session.hello': SessionHelloPayload;
  'context.update': ContextUpdatePayload;
  'tools.sync': ToolsSyncPayload;
  'tools.delta': ToolsDeltaPayload;
  'tool.result': ToolResultPayload;
  'run.control': RunControlPayload;
  'run.observation': RunObservationPayload;
  'run.sync': RunSyncPayload;
  'conversation.message': ConversationMessagePayload;
  'conversation.audio': ConversationAudioPayload;
  'speech.request': SpeechRequestPayload;
  ping: PingPayload;
}

/** Messages envoyés par le backend au navigateur. */
export interface ServerMessagePayloads {
  'session.welcome': SessionWelcomePayload;
  'tool.call': ToolCallPayload;
  'tool.cancel': ToolCancelPayload;
  'run.event': RunEventPayload;
  'run.snapshot': RunSnapshotPayload;
  'conversation.delta': ConversationDeltaPayload;
  'conversation.audio_chunk': ConversationAudioChunkPayload;
  'conversation.end': ConversationEndPayload;
  'conversation.error': ConversationErrorPayload;
  'speech.audio': SpeechAudioPayload;
  pong: PongPayload;
}

export type MessagePayloads = ClientMessagePayloads & ServerMessagePayloads;

export type ClientMessageType = keyof ClientMessagePayloads;
export type ServerMessageType = keyof ServerMessagePayloads;
export type MessageType = keyof MessagePayloads;

/** Enveloppe dont le `type` et le payload sont liés. */
export type TypedEnvelope<K extends MessageType> = Envelope<MessagePayloads[K]> & { type: K };

/** Tout message que le navigateur peut envoyer. */
export type ClientMessage = { [K in ClientMessageType]: TypedEnvelope<K> }[ClientMessageType];
/** Tout message que le navigateur peut recevoir. */
export type ServerMessage = { [K in ServerMessageType]: TypedEnvelope<K> }[ServerMessageType];
/** Tout message du canal. */
export type AgentMessage = ClientMessage | ServerMessage;
