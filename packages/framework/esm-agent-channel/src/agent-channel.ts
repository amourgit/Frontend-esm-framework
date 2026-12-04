/**
 * `AgentChannel` (étape F2.1) : le client WebSocket du protocole `egen-agent.v1`.
 *
 * Responsabilité : ouvrir la connexion, la **rétablir seule** après une coupure, détecter une
 * connexion morte (battement), refuser les messages trop gros, et remettre aux modules des
 * enveloppes **valides**. Il ne connaît ni plan ni mode : il ne sait pas ce qu'est un run.
 *
 * Choix de fiabilité et de sécurité :
 *  - **machine à états** `idle`, `connecting`, `open`, `closing`, `closed`. Après une coupure
 *    inattendue, le canal repasse en `connecting` (avec le numéro de tentative) ; `closed` n'est
 *    atteint que par `close()` ou à l'abandon (nombre maximal de tentatives, code sans reconnexion) ;
 *  - **recul exponentiel avec jitter**, plafonné ; le compteur de tentatives ne revient à zéro
 *    qu'après une connexion **stable** : un serveur qui accepte puis coupe aussitôt ne remet pas le
 *    recul à zéro ;
 *  - **pas de reconnexion** après certains codes de fermeture (par défaut 1008, violation de
 *    politique : un refus d'accès ne se règle pas en insistant) ;
 *  - **aucune file d'attente cachée** : `send` échoue clairement si le canal n'est pas ouvert, car
 *    rejouer des ordres après une coupure poserait des problèmes d'ordre et de doublons, qui
 *    relèvent des couches au-dessus (`run.sync`, étape F2.7) ;
 *  - taille maximale refusée **en entrée et en sortie**, avec la même borne que les validateurs ;
 *  - un événement venu d'une ancienne connexion est **ignoré** (génération de socket) ;
 *  - tout est injectable (constructeur WebSocket, hasard) pour des tests déterministes.
 */
import { validateEnvelope } from '@egen-civitas/esm-agent-protocol';
import type { Envelope } from '@egen-civitas/esm-agent-protocol';

export type ChannelState = 'idle' | 'connecting' | 'open' | 'closing' | 'closed';

/** Pourquoi le canal est passé à `closed`. */
export type ChannelCloseReason = 'closed-by-client' | 'max-attempts' | 'reconnect-disabled' | 'no-reconnect-code';

export type ChannelErrorCode =
  /** `send` appelé alors que le canal n'est pas ouvert. */
  | 'NOT_OPEN'
  /** Message au-delà de `maxMessageBytes`, en entrée ou en sortie. */
  | 'MESSAGE_TOO_LARGE'
  /** Trame reçue ou envoyée qui n'est pas une enveloppe valide. */
  | 'INVALID_MESSAGE'
  /** Échec d'une tentative de connexion. */
  | 'CONNECT_FAILED'
  /** Un abonné a levé une exception (le canal continue). */
  | 'LISTENER_ERROR';

export class ChannelError extends Error {
  readonly code: ChannelErrorCode;
  constructor(code: ChannelErrorCode, message: string) {
    super(message);
    this.name = 'ChannelError';
    this.code = code;
  }
}

/** Le sous-ensemble de `WebSocket` utilisé (le même dans un navigateur et avec la bibliothèque `ws`). */
export interface WebSocketLike {
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number; reason: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export type WebSocketConstructorLike = new (url: string) => WebSocketLike;

export interface ReconnectOptions {
  /** Délai avant la première tentative (ms). Par défaut 500. */
  initialDelayMs?: number;
  /** Plafond du délai (ms). Par défaut 30 000. */
  maxDelayMs?: number;
  /** Facteur multiplicatif entre deux tentatives. Par défaut 2. */
  factor?: number;
  /** Part aléatoire du délai, de 0 (aucune) à 1 (délai tiré entre 0 et sa valeur). Par défaut 0,5. */
  jitter?: number;
  /** Nombre maximal de tentatives consécutives avant l'abandon. Par défaut 10 ; `Infinity` pour ne jamais abandonner. */
  maxAttempts?: number;
  /** Durée d'ouverture (ms) après laquelle une connexion est jugée stable et le compteur remis à zéro. Par défaut 10 000. */
  stableAfterMs?: number;
  /** Codes de fermeture après lesquels on ne reconnecte pas. Par défaut `[1008]`. */
  noReconnectCodes?: number[];
}

export interface HeartbeatOptions {
  /** Intervalle entre deux `ping` (ms). Par défaut 25 000. */
  intervalMs?: number;
  /** Délai de réponse toléré après un `ping` (ms). Par défaut 10 000. */
  timeoutMs?: number;
}

export interface AgentChannelOptions {
  /** Adresse du serveur, ou fonction qui la calcule à **chaque** connexion (utile pour un ticket à usage unique). */
  url: string | (() => string | Promise<string>);
  /** Constructeur de WebSocket. Par défaut celui du navigateur (`globalThis.WebSocket`). */
  WebSocket?: WebSocketConstructorLike;
  /** `false` : aucune reconnexion automatique. */
  reconnect?: ReconnectOptions | false;
  /** `false` : aucun battement. */
  heartbeat?: HeartbeatOptions | false;
  /** Taille maximale d'un message, en octets, en entrée et en sortie. Par défaut 1 048 576. */
  maxMessageBytes?: number;
  /** Délai maximal pour ouvrir la connexion (ms). Par défaut 10 000. */
  connectTimeoutMs?: number;
  /** Délai maximal pour la fermeture propre (ms) ; ensuite le canal passe à `closed` de force. Par défaut 2 000. */
  closeTimeoutMs?: number;
  /** Hasard du jitter, dans [0, 1[. Par défaut `Math.random`. */
  random?: () => number;
}

export interface ChannelStateChange {
  state: ChannelState;
  previous: ChannelState;
  /** Numéro de la tentative de reconnexion en cours (0 hors reconnexion). */
  attempt: number;
  /** Délai avant la prochaine tentative (ms), quand le canal attend pour se reconnecter. */
  delayMs?: number;
  /** Raison, quand l'état est `closed`. */
  reason?: ChannelCloseReason;
  /** Code de fermeture du socket, s'il y en a un. */
  code?: number;
}

type Timer = ReturnType<typeof setTimeout>;

interface Resolvers {
  resolve: () => void;
  reject: (error: Error) => void;
}

const DEFAULTS = {
  maxMessageBytes: 1_048_576,
  connectTimeoutMs: 10_000,
  closeTimeoutMs: 2_000,
  reconnect: {
    initialDelayMs: 500,
    maxDelayMs: 30_000,
    factor: 2,
    jitter: 0.5,
    maxAttempts: 10,
    stableAfterMs: 10_000,
    noReconnectCodes: [1008],
  },
  heartbeat: { intervalMs: 25_000, timeoutMs: 10_000 },
} as const;

/** Code de fermeture utilisé quand le battement détecte une connexion morte (plage privée 4000-4999). */
export const HEARTBEAT_TIMEOUT_CLOSE_CODE = 4000;
/** Code de fermeture utilisé quand un message trop gros est reçu (RFC 6455 : « message trop gros »). */
export const MESSAGE_TOO_BIG_CLOSE_CODE = 1009;

/** Taille exacte, en octets, d'un texte encodé en UTF-8 (jamais une approximation : c'est une borne de sécurité). */
function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function assertPositive(name: string, value: number, allowInfinity = false): void {
  const ok = typeof value === 'number' && value > 0 && (allowInfinity || Number.isFinite(value));
  if (!ok) throw new RangeError(`${name} : nombre strictement positif attendu`);
}

export class AgentChannel {
  private readonly options: AgentChannelOptions;
  private readonly maxMessageBytes: number;
  private readonly connectTimeoutMs: number;
  private readonly closeTimeoutMs: number;
  private readonly reconnect: Required<ReconnectOptions> | false;
  private readonly heartbeat: Required<HeartbeatOptions> | false;
  private readonly random: () => number;

  private _state: ChannelState = 'idle';
  private socket: WebSocketLike | undefined;
  /** Identifie la connexion courante : les événements d'un ancien socket sont ignorés. */
  private generation = 0;
  private retries = 0;
  private messageSeq = 0;

  private reconnectTimer: Timer | undefined;
  private connectTimer: Timer | undefined;
  private heartbeatTimer: Timer | undefined;
  private pongTimer: Timer | undefined;
  private stableTimer: Timer | undefined;
  private closeTimer: Timer | undefined;

  private openWaiters: Resolvers[] = [];
  private closeWaiters: Array<() => void> = [];
  private readonly stateListeners = new Set<(change: ChannelStateChange) => void>();
  private readonly messageListeners = new Set<(message: Envelope<unknown>) => void>();
  private readonly errorListeners = new Set<(error: ChannelError) => void>();

  constructor(options: AgentChannelOptions) {
    this.options = options;
    this.maxMessageBytes = options.maxMessageBytes ?? DEFAULTS.maxMessageBytes;
    this.connectTimeoutMs = options.connectTimeoutMs ?? DEFAULTS.connectTimeoutMs;
    this.closeTimeoutMs = options.closeTimeoutMs ?? DEFAULTS.closeTimeoutMs;
    this.random = options.random ?? Math.random;
    assertPositive('maxMessageBytes', this.maxMessageBytes);
    assertPositive('connectTimeoutMs', this.connectTimeoutMs);
    assertPositive('closeTimeoutMs', this.closeTimeoutMs);

    if (options.reconnect === false) {
      this.reconnect = false;
    } else {
      const r = {
        ...DEFAULTS.reconnect,
        noReconnectCodes: [...DEFAULTS.reconnect.noReconnectCodes],
        ...options.reconnect,
      };
      assertPositive('reconnect.initialDelayMs', r.initialDelayMs);
      assertPositive('reconnect.maxDelayMs', r.maxDelayMs);
      assertPositive('reconnect.factor', r.factor);
      assertPositive('reconnect.maxAttempts', r.maxAttempts, true);
      assertPositive('reconnect.stableAfterMs', r.stableAfterMs);
      if (!(r.jitter >= 0 && r.jitter <= 1)) throw new RangeError('reconnect.jitter : nombre entre 0 et 1 attendu');
      if (r.initialDelayMs > r.maxDelayMs)
        throw new RangeError('reconnect.initialDelayMs : ne peut pas dépasser maxDelayMs');
      this.reconnect = r;
    }

    if (options.heartbeat === false) {
      this.heartbeat = false;
    } else {
      const h = { ...DEFAULTS.heartbeat, ...options.heartbeat };
      assertPositive('heartbeat.intervalMs', h.intervalMs);
      assertPositive('heartbeat.timeoutMs', h.timeoutMs);
      this.heartbeat = h;
    }
  }

  /* ───────── Lecture ───────── */

  get state(): ChannelState {
    return this._state;
  }

  /** Nombre de tentatives de reconnexion consécutives depuis la dernière connexion stable. */
  get attempts(): number {
    return this.retries;
  }

  /** Abonnement aux changements d'état. Renvoie la fonction de désabonnement. */
  onStateChange(listener: (change: ChannelStateChange) => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  /** Abonnement aux messages reçus (enveloppes valides ; `pong` est traité en interne). */
  onMessage(listener: (message: Envelope<unknown>) => void): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  /** Abonnement aux erreurs du canal (trames refusées, échecs de connexion, abonnés défaillants). */
  onError(listener: (error: ChannelError) => void): () => void {
    this.errorListeners.add(listener);
    return () => this.errorListeners.delete(listener);
  }

  /* ───────── Ouverture et fermeture ───────── */

  /**
   * Ouvre le canal. La promesse est tenue à la **première** ouverture et rejetée si le canal se
   * ferme avant (abandon des tentatives, `close()`). Sans effet si déjà ouvert ou en cours.
   */
  open(): Promise<void> {
    if (this._state === 'open') return Promise.resolve();
    if (this._state === 'closing') return Promise.reject(new Error('Le canal est en cours de fermeture'));
    const promise = new Promise<void>((resolve, reject) => this.openWaiters.push({ resolve, reject }));
    if (this._state === 'idle' || this._state === 'closed') {
      this.retries = 0;
      this.setState('connecting');
      void this.connect();
    }
    return promise;
  }

  /**
   * Ferme le canal sur demande : **aucune reconnexion** ne suit. La promesse est tenue quand l'état
   * est `closed` (au plus `closeTimeoutMs` après, même si le serveur ne répond pas).
   */
  close(code = 1000, reason = 'fermeture demandée'): Promise<void> {
    if (this._state === 'closed') return Promise.resolve();
    const promise = new Promise<void>((resolve) => this.closeWaiters.push(resolve));
    if (this._state === 'closing') return promise;
    if (this._state === 'idle' || !this.socket) {
      // Rien à fermer côté réseau : jamais ouvert, ou en attente d'une nouvelle tentative.
      this.finalize('closed-by-client');
      return promise;
    }
    this.setState('closing');
    this.clearTimer('heartbeatTimer');
    this.clearTimer('pongTimer');
    this.clearTimer('stableTimer');
    this.clearTimer('connectTimer');
    this.clearTimer('reconnectTimer');
    this.closeTimer = setTimeout(() => this.finalize('closed-by-client'), this.closeTimeoutMs);
    try {
      this.socket.close(code, reason);
    } catch {
      this.finalize('closed-by-client');
    }
    return promise;
  }

  /* ───────── Envoi ───────── */

  /**
   * Envoie une enveloppe. Lève `ChannelError` si le canal n'est pas ouvert (`NOT_OPEN`), si
   * l'enveloppe est invalide (`INVALID_MESSAGE`) ou trop grosse (`MESSAGE_TOO_LARGE`) : rien n'est
   * mis en file d'attente.
   */
  send(message: Envelope<unknown>): void {
    if (this._state !== 'open' || !this.socket) {
      throw new ChannelError('NOT_OPEN', `Envoi impossible : le canal est « ${this._state} »`);
    }
    const invalid = validateEnvelope(message, { maxPayloadBytes: this.maxMessageBytes });
    if (invalid !== null)
      throw new ChannelError(invalid.includes('trop gros') ? 'MESSAGE_TOO_LARGE' : 'INVALID_MESSAGE', invalid);
    const text = JSON.stringify(message);
    const size = byteLength(text);
    if (size > this.maxMessageBytes) {
      throw new ChannelError('MESSAGE_TOO_LARGE', `Message de ${size} octets : ${this.maxMessageBytes} au plus`);
    }
    this.socket.send(text);
  }

  /* ───────── Connexion ───────── */

  private async connect(): Promise<void> {
    const generation = ++this.generation;
    let url: string;
    try {
      url = typeof this.options.url === 'function' ? await this.options.url() : this.options.url;
    } catch (error) {
      if (generation === this.generation) this.failAttempt(error instanceof Error ? error.message : String(error));
      return;
    }
    if (generation !== this.generation || this._state !== 'connecting') return; // fermé entre-temps

    let socket: WebSocketLike;
    try {
      const Ctor = this.options.WebSocket ?? (globalThis as { WebSocket?: WebSocketConstructorLike }).WebSocket;
      if (!Ctor) throw new Error('Aucun constructeur WebSocket disponible');
      socket = new Ctor(url);
    } catch (error) {
      this.failAttempt(error instanceof Error ? error.message : String(error));
      return;
    }
    this.socket = socket;

    const current = (): boolean => generation === this.generation;
    socket.onopen = () => {
      if (!current()) return;
      this.clearTimer('connectTimer');
      this.setState('open');
      this.startHeartbeat();
      if (this.reconnect) {
        this.stableTimer = setTimeout(() => {
          this.retries = 0;
        }, this.reconnect.stableAfterMs);
      }
      const waiters = this.openWaiters;
      this.openWaiters = [];
      for (const w of waiters) w.resolve();
    };
    socket.onmessage = (event) => {
      if (current()) this.receive(event.data);
    };
    socket.onerror = () => {
      if (current() && this._state === 'connecting')
        this.emitError(new ChannelError('CONNECT_FAILED', 'Échec de la connexion'));
    };
    socket.onclose = (event) => {
      if (!current()) return;
      this.onSocketClosed(event.code);
    };
    // Annulée à l'ouverture, à toute fermeture et à `finalize` : si elle se déclenche, la connexion est bien encore en cours.
    this.connectTimer = setTimeout(() => {
      this.emitError(new ChannelError('CONNECT_FAILED', `Connexion non établie après ${this.connectTimeoutMs} ms`));
      this.dropSocket(socket);
      this.onSocketClosed(undefined);
    }, this.connectTimeoutMs);
  }

  /** Retire tous les écouteurs d'un socket : plus aucun de ses événements n'atteint le canal. */
  private detach(socket: WebSocketLike): void {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
  }

  /** Détache le socket, le ferme sans attendre, et invalide ses événements à venir. */
  private dropSocket(socket: WebSocketLike | undefined, code?: number, reason?: string): void {
    this.generation++;
    if (!socket) return;
    this.detach(socket);
    try {
      socket.close(code, reason);
    } catch {
      /* déjà fermé */
    }
    this.socket = undefined; // les appelants passent toujours le socket courant
  }

  /** Échec d'une tentative avant même d'avoir un socket (adresse, constructeur). */
  private failAttempt(message: string): void {
    this.emitError(new ChannelError('CONNECT_FAILED', message));
    this.onSocketClosed(undefined);
  }

  private onSocketClosed(code: number | undefined): void {
    // La connexion est terminée : on l'invalide et on la détache, pour qu'un second événement du
    // même socket (certaines implémentations émettent deux fois `close`) ne programme pas une
    // seconde reconnexion.
    this.generation++;
    if (this.socket) this.detach(this.socket);
    this.clearTimer('connectTimer');
    this.clearTimer('heartbeatTimer');
    this.clearTimer('pongTimer');
    this.clearTimer('stableTimer');
    this.socket = undefined;

    if (this._state === 'closing') return this.finalize('closed-by-client', code);
    if (!this.reconnect) return this.finalize('reconnect-disabled', code);
    if (code !== undefined && this.reconnect.noReconnectCodes.includes(code))
      return this.finalize('no-reconnect-code', code);
    if (this.retries >= this.reconnect.maxAttempts) return this.finalize('max-attempts', code);

    this.retries++;
    const delayMs = this.backoff(this.retries);
    this.setState('connecting', { delayMs, code });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.connect(); // close() annule cette minuterie : on est forcément encore en `connecting`
    }, delayMs);
  }

  /** Délai avant la tentative n (à partir de 1) : exponentiel, plafonné, avec jitter. */
  private backoff(attempt: number): number {
    const r = this.reconnect as Required<ReconnectOptions>;
    const base = Math.min(r.maxDelayMs, r.initialDelayMs * r.factor ** (attempt - 1));
    return Math.round(base * (1 - r.jitter + r.jitter * this.random()));
  }

  /* ───────── Réception ───────── */

  private receive(data: unknown): void {
    this.onInbound();
    if (typeof data !== 'string') {
      this.emitError(new ChannelError('INVALID_MESSAGE', 'Trame binaire non prise en charge'));
      return;
    }
    const size = byteLength(data);
    if (size > this.maxMessageBytes) {
      this.emitError(
        new ChannelError('MESSAGE_TOO_LARGE', `Message reçu de ${size} octets : ${this.maxMessageBytes} au plus`),
      );
      this.dropAndReconnect(MESSAGE_TOO_BIG_CLOSE_CODE, 'message trop gros');
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      this.emitError(new ChannelError('INVALID_MESSAGE', 'JSON invalide'));
      return;
    }
    const invalid = validateEnvelope(parsed, { maxPayloadBytes: this.maxMessageBytes });
    if (invalid !== null) {
      this.emitError(new ChannelError('INVALID_MESSAGE', invalid));
      return;
    }
    const message = parsed as Envelope<unknown>;
    if (message.type === 'pong') return; // battement : traité en interne
    for (const listener of [...this.messageListeners]) {
      try {
        listener(message);
      } catch (error) {
        this.emitError(new ChannelError('LISTENER_ERROR', error instanceof Error ? error.message : String(error)));
      }
    }
  }

  /** Coupe la connexion en cours (message abusif, battement perdu) puis applique la politique de reconnexion. */
  private dropAndReconnect(code: number, reason: string): void {
    const socket = this.socket;
    this.dropSocket(socket, code, reason);
    this.onSocketClosed(code);
  }

  /* ───────── Battement ───────── */

  private startHeartbeat(): void {
    if (!this.heartbeat) return;
    this.heartbeatTimer = setTimeout(() => this.sendPing(), this.heartbeat.intervalMs);
  }

  /** Appelé par la minuterie du battement, qui n'existe que socket ouvert (toutes les sorties d'état l'annulent). */
  private sendPing(): void {
    const heartbeat = this.heartbeat as Required<HeartbeatOptions>;
    const socket = this.socket as WebSocketLike;
    const now = Date.now();
    const ping: Envelope<{ t: number }> = {
      v: 1,
      id: `ch-${++this.messageSeq}`,
      type: 'ping',
      ts: now,
      payload: { t: now },
    };
    try {
      socket.send(JSON.stringify(ping));
    } catch {
      this.dropAndReconnect(HEARTBEAT_TIMEOUT_CLOSE_CODE, 'battement impossible');
      return;
    }
    this.pongTimer = setTimeout(() => {
      this.pongTimer = undefined;
      this.emitError(new ChannelError('CONNECT_FAILED', 'Connexion morte : aucune réponse au battement'));
      this.dropAndReconnect(HEARTBEAT_TIMEOUT_CLOSE_CODE, 'battement perdu');
    }, heartbeat.timeoutMs);
  }

  /** Tout message reçu prouve que la connexion vit : le battement en attente est satisfait. */
  private onInbound(): void {
    if (this.pongTimer === undefined) return;
    this.clearTimer('pongTimer');
    this.clearTimer('heartbeatTimer');
    this.startHeartbeat();
  }

  /* ───────── Mécanique interne ───────── */

  private setState(
    state: ChannelState,
    extra: { delayMs?: number; reason?: ChannelCloseReason; code?: number } = {},
  ): void {
    const previous = this._state;
    this._state = state;
    const change: ChannelStateChange = { state, previous, attempt: this.retries, ...extra };
    for (const listener of [...this.stateListeners]) {
      try {
        listener(change);
      } catch (error) {
        this.emitError(new ChannelError('LISTENER_ERROR', error instanceof Error ? error.message : String(error)));
      }
    }
  }

  /** État final : libère tout (minuteries, socket), prévient les attentes. */
  private finalize(reason: ChannelCloseReason, code?: number): void {
    for (const timer of [
      'reconnectTimer',
      'connectTimer',
      'heartbeatTimer',
      'pongTimer',
      'stableTimer',
      'closeTimer',
    ] as const)
      this.clearTimer(timer);
    this.dropSocket(this.socket);
    this.setState('closed', { reason, code });
    const closers = this.closeWaiters;
    this.closeWaiters = [];
    for (const resolve of closers) resolve();
    const openers = this.openWaiters;
    this.openWaiters = [];
    for (const w of openers) w.reject(new Error(`Canal fermé avant l'ouverture (${reason})`));
  }

  private clearTimer(
    name: 'reconnectTimer' | 'connectTimer' | 'heartbeatTimer' | 'pongTimer' | 'stableTimer' | 'closeTimer',
  ): void {
    const timer = this[name];
    if (timer !== undefined) clearTimeout(timer);
    this[name] = undefined;
  }

  private emitError(error: ChannelError): void {
    for (const listener of [...this.errorListeners]) {
      try {
        listener(error);
      } catch {
        /* un abonné aux erreurs défaillant ne doit pas masquer l'erreur d'origine */
      }
    }
  }
}
