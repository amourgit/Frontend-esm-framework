/**
 * Simulateur de canal `egen-agent.v1` (étape F1.7) : un faux backend, pour tester tout le frontend
 * sans backend réel. C'est le « faux planificateur scripté » du document d'architecture :
 *
 *  - il écoute sur un port local et parle le protocole (enveloppes validées par `esm-agent-protocol`) ;
 *  - il répond à `session.hello` par `session.welcome` (capacités retenues) ;
 *  - il émet des ordres `tool.call` **signés** (JWS ES256, contenu de l'ordre inclus), des `run.event`, des `tool.cancel` ;
 *  - il simule les pannes : coupure de connexion, latence, doublons, message trop gros ;
 *  - il enregistre tout ce que le navigateur lui envoie.
 *
 * Ce n'est PAS un backend : il ne contient aucune logique d'agent ni de passerelle de capacités,
 * il rejoue ce qu'on lui demande.
 */
import { randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { WebSocketServer } from 'ws';
import type { RawData, WebSocket } from 'ws';
import {
  CHANNEL_SUBPROTOCOL,
  DEFAULT_MAX_TOKEN_AGE_SECONDS,
  POLICY_VIOLATION_CLOSE_CODE,
  TICKET_SUBPROTOCOL_PREFIX,
  TOOL_CALL_AUDIENCE,
  validateEnvelope,
} from '@egen-civitas/esm-agent-protocol';
import type {
  Envelope,
  JournalEvent,
  SessionHelloPayload,
  SessionWelcomePayload,
  ToolCallClaims,
  ToolCallPayload,
} from '@egen-civitas/esm-agent-protocol';
import { createTestSigner } from './signing.js';
import type { TestSigner } from './signing.js';

export interface SimulatorOptions {
  /** Interface d'écoute. Par défaut `127.0.0.1` (jamais exposé hors de la machine). */
  host?: string;
  /** Port d'écoute. Par défaut `0` : un port libre est choisi, lisible dans `url`. */
  port?: number;
  /** Destinataire (`aud`) des ordres signés. Par défaut `egen-agent:frontend`. */
  audience?: string;
  /** Identifiant de session : annoncé par `session.welcome` et utilisé comme `sub` des ordres signés. Par défaut `session-test`. */
  subject?: string;
  /** Signataire des ordres. Par défaut, une paire de clés éphémère. */
  signer?: TestSigner;
  /** Taille maximale d'un message reçu du navigateur ; au-delà, la connexion est fermée (code 1009). */
  maxClientMessageBytes?: number;
  /** Retard ajouté à chaque message envoyé au navigateur (ms). Modifiable : `setLatency`. */
  latencyMs?: number;
  /** Répond automatiquement à `ping` par `pong`. Par défaut `true`. */
  autoPong?: boolean;
  /** Répond automatiquement à `session.hello` par `session.welcome`. Par défaut `true`. */
  autoWelcome?: boolean;
  /** Capacités que ce serveur sait servir ; `session.welcome` annonce celles que le client a demandées parmi elles. Par défaut `['agent-runs.v1']`. */
  capabilities?: string[];
  /** Intervalle de battement annoncé par `session.welcome` (ms). Par défaut non annoncé. */
  heartbeatMs?: number;
  /** Version du protocole annoncée par `session.welcome`. Par défaut 1 ; une autre valeur simule un serveur incompatible. */
  protocol?: number;
  /** Durée de validité des ordres signés (secondes). Par défaut 120. */
  ttlSeconds?: number;
  /** Horloge, en millisecondes. Par défaut `Date.now`. Permet de tester l'expiration. */
  clock?: () => number;
  /**
   * Authentification exigée à l'ouverture. `cookie` (par défaut) : la connexion est acceptée sans
   * ticket. `ticket` : un ticket émis par `issueTicket()`, présenté une seule fois et à temps.
   */
  auth?: 'cookie' | 'ticket';
  /** Durée de validité d'un ticket (ms). Par défaut 30 000. */
  ticketTtlMs?: number;
}

/** Pourquoi une ouverture a été refusée (le ticket lui-même n'est jamais conservé). */
export type TicketRefusal = 'missing' | 'unknown' | 'expired' | 'replayed';

export interface ToolCallInput {
  tool: string;
  arguments?: Record<string, unknown>;
  /** Identifiant de l'ordre ; devient aussi le `jti`. Par défaut généré. */
  callId?: string;
  runId?: string;
  actionId?: string;
  timeoutMs?: number;
  /** `false` : n'ajoute aucune signature (ordre non signé). Par défaut `true`. */
  signed?: boolean;
  /** Remplace ou ajoute des claims (ex. `aud` erroné, `exp` dans le passé, `jti` rejoué). */
  claims?: Partial<ToolCallClaims> & Record<string, unknown>;
  /** Signe avec une autre clé que celle du simulateur (ex. clé inconnue du frontend). */
  signer?: TestSigner;
}

/** Une ligne reçue du navigateur qui n'est pas une enveloppe valide. */
export interface InvalidFrame {
  raw: string;
  error: string;
}

export type MessageMatcher = string | ((message: Envelope<unknown>) => boolean);

export interface WaitOptions {
  /** Délai maximal d'attente (ms). Par défaut 5 000. */
  timeoutMs?: number;
  /** Ne considère que les messages reçus à partir de cet indice de `received`. Par défaut 0. */
  since?: number;
}

/** Un pas d'un scénario pour `play` (le « planificateur scripté »). */
export type SimulatorStep =
  | { send: Envelope<unknown> }
  | { toolCall: ToolCallInput }
  | { runEvent: JournalEvent }
  | { delayMs: number }
  | { expect: MessageMatcher; timeoutMs?: number }
  | { drop: true };

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function toBuffer(data: RawData): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (Array.isArray(data)) return Buffer.concat(data);
  return Buffer.from(data);
}

export class ChannelSimulator {
  /** Clés qui signent les ordres ; `signer.jwks` est ce que le frontend doit connaître. */
  readonly signer: TestSigner;
  /** Enveloppes valides reçues du navigateur, dans l'ordre d'arrivée. */
  readonly received: Array<Envelope<unknown>> = [];
  /** Lignes reçues qui ne sont pas des enveloppes valides, avec la phrase d'erreur du validateur. */
  readonly invalid: InvalidFrame[] = [];
  /** Fermetures observées (code et motif). */
  readonly closes: Array<{ code: number; reason: string }> = [];
  /** Ouvertures refusées en mode `ticket`, avec la raison. */
  readonly refusals: TicketRefusal[] = [];
  /** Adresses demandées à chaque connexion : permet de prouver qu'aucun ticket n'y figure. */
  readonly requestUrls: string[] = [];
  private readonly tickets = new Map<string, { expiresAt: number; used: boolean }>();
  /** Nombre total de connexions acceptées depuis le démarrage (une reconnexion l'incrémente). */
  connectionCount = 0;

  private readonly options: Required<
    Pick<
      SimulatorOptions,
      'host' | 'port' | 'audience' | 'subject' | 'autoPong' | 'autoWelcome' | 'capabilities' | 'ttlSeconds'
    >
  > &
    SimulatorOptions;
  private latency: number;
  private server: WebSocketServer | undefined;
  private readonly sockets = new Set<WebSocket>();
  private counter = 0;
  private listeners: Array<() => void> = [];

  constructor(options: SimulatorOptions = {}) {
    this.options = {
      host: '127.0.0.1',
      port: 0,
      audience: TOOL_CALL_AUDIENCE,
      subject: 'session-test',
      autoPong: true,
      autoWelcome: true,
      capabilities: ['agent-runs.v1'],
      ttlSeconds: DEFAULT_MAX_TOKEN_AGE_SECONDS,
      ...options,
    };
    this.signer = options.signer ?? createTestSigner();
    this.latency = options.latencyMs ?? 0;
  }

  /* ───────── Cycle de vie ───────── */

  /** Démarre l'écoute. Renvoie l'adresse `ws://…` à donner au client. */
  async start(): Promise<string> {
    if (this.server) throw new Error('Simulateur déjà démarré');
    const server = new WebSocketServer({
      host: this.options.host,
      port: this.options.port,
      maxPayload: this.options.maxClientMessageBytes,
      // Le sous-protocole retenu est toujours celui du canal : jamais celui qui porte le ticket.
      handleProtocols: (protocols) => (protocols.has(CHANNEL_SUBPROTOCOL) ? CHANNEL_SUBPROTOCOL : false),
    });
    this.server = server;
    server.on('connection', (socket, request) => this.accept(socket, request));
    await new Promise<void>((resolve, reject) => {
      server.once('listening', () => resolve());
      server.once('error', reject);
    });
    return this.url;
  }

  /** Adresse d'écoute. Disponible après `start()`. */
  get url(): string {
    const address = this.server?.address();
    if (!address || typeof address === 'string') throw new Error('Simulateur non démarré');
    return `ws://${this.options.host}:${address.port}`;
  }

  /** Nombre de navigateurs connectés en ce moment. */
  get connected(): number {
    return this.sockets.size;
  }

  /** Arrête le simulateur et coupe toutes les connexions. */
  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    this.server = undefined;
    for (const socket of this.sockets) socket.terminate();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    this.notify();
  }

  /* ───────── Réception ───────── */

  /** Émet un ticket à usage unique, comme le ferait la requête authentifiée du backend. */
  issueTicket(options: { ttlMs?: number } = {}): string {
    const ticket = randomBytes(32).toString('base64url');
    const ttlMs = options.ttlMs ?? this.options.ticketTtlMs ?? 30_000;
    this.tickets.set(ticket, { expiresAt: this.now() + ttlMs, used: false });
    return ticket;
  }

  /** Consomme le ticket présenté ; renvoie la raison du refus, ou `undefined` s'il est accepté. */
  private redeem(request: IncomingMessage): TicketRefusal | undefined {
    const offered = (request.headers['sec-websocket-protocol'] ?? '')
      .split(',')
      .map((p) => p.trim())
      .find((p) => p.startsWith(TICKET_SUBPROTOCOL_PREFIX));
    if (!offered) return 'missing';
    const entry = this.tickets.get(offered.slice(TICKET_SUBPROTOCOL_PREFIX.length));
    if (!entry) return 'unknown';
    if (entry.used) return 'replayed';
    entry.used = true;
    return this.now() > entry.expiresAt ? 'expired' : undefined;
  }

  private accept(socket: WebSocket, request: IncomingMessage): void {
    this.requestUrls.push(request.url ?? '');
    const refusal = this.options.auth === 'ticket' ? this.redeem(request) : undefined;
    if (refusal) {
      this.refusals.push(refusal);
      socket.on('error', () => undefined);
      socket.on('close', (code, reason) => {
        this.closes.push({ code, reason: reason.toString('utf8') });
        this.notify();
      });
      socket.close(POLICY_VIOLATION_CLOSE_CODE, `ticket refusé : ${refusal}`);
      return;
    }
    this.sockets.add(socket);
    this.connectionCount++;
    socket.on('message', (data) => this.handle(toBuffer(data).toString('utf8')));
    // Une erreur de socket (ex. message trop gros) est suivie d'un `close` : rien d'autre à faire.
    socket.on('error', () => undefined);
    socket.on('close', (code, reason) => {
      this.closes.push({ code, reason: reason.toString('utf8') });
      this.sockets.delete(socket);
      this.notify();
    });
    this.notify();
  }

  private handle(raw: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.invalid.push({ raw, error: 'JSON invalide' });
      this.notify();
      return;
    }
    const error = validateEnvelope(parsed);
    if (error !== null) {
      this.invalid.push({ raw, error });
      this.notify();
      return;
    }
    const message = parsed as Envelope<unknown>;
    this.received.push(message);
    if (this.options.autoWelcome && message.type === 'session.hello') {
      void this.send(this.welcomeFor(message as Envelope<SessionHelloPayload>)).catch(() => undefined);
    }
    if (this.options.autoPong && message.type === 'ping') {
      const t = (message.payload as { t?: number }).t;
      void this.send(this.envelope('pong', { t }, { replyTo: message.id })).catch(() => undefined);
    }
    this.notify();
  }

  /** La réponse à un `session.hello` : les capacités demandées que ce serveur sait servir. */
  private welcomeFor(hello: Envelope<SessionHelloPayload>): Envelope<SessionWelcomePayload> {
    const asked = Array.isArray(hello.payload?.capabilities) ? hello.payload.capabilities : [];
    const payload: SessionWelcomePayload = {
      sessionId: this.options.subject,
      protocol: this.options.protocol ?? 1,
      capabilities: asked.filter((c) => this.options.capabilities.includes(c)),
    };
    if (this.options.heartbeatMs !== undefined) payload.heartbeatMs = this.options.heartbeatMs;
    return this.envelope('session.welcome', payload, { replyTo: hello.id });
  }

  private notify(): void {
    const current = this.listeners;
    this.listeners = [];
    for (const listener of current) listener();
  }

  /** Attend qu'une condition devienne vraie, réévaluée à chaque événement du simulateur. */
  private waitUntil<T>(probe: () => T | undefined, what: string, timeoutMs: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Délai dépassé (${timeoutMs} ms) en attendant ${what}`));
      }, timeoutMs);
      const check = (): void => {
        const found = probe();
        if (found !== undefined) {
          clearTimeout(timer);
          resolve(found);
        } else {
          this.listeners.push(check);
        }
      };
      check();
    });
  }

  /**
   * Attend un message du navigateur : par type (`'tool.result'`) ou par prédicat. Regarde d'abord
   * ce qui est déjà reçu à partir de `since`, puis attend la suite. Renvoie le message.
   */
  async waitFor(match: MessageMatcher, options: WaitOptions = {}): Promise<Envelope<unknown>> {
    return (await this.waitForIndexed(match, options)).message;
  }

  private waitForIndexed(
    match: MessageMatcher,
    { timeoutMs = 5000, since = 0 }: WaitOptions = {},
  ): Promise<{ message: Envelope<unknown>; index: number }> {
    const predicate = typeof match === 'string' ? (m: Envelope<unknown>) => m.type === match : match;
    return this.waitUntil(
      () => {
        for (let i = since; i < this.received.length; i++) {
          if (predicate(this.received[i])) return { message: this.received[i], index: i };
        }
        return undefined;
      },
      typeof match === 'string' ? `« ${match} »` : 'un message correspondant',
      timeoutMs,
    );
  }

  /** Attend qu'au moins `count` connexions aient été acceptées depuis le démarrage. */
  async waitForConnection(count = 1, timeoutMs = 5000): Promise<void> {
    await this.waitUntil(
      () => (this.connectionCount >= count && this.sockets.size > 0 ? true : undefined),
      `la connexion n°${count}`,
      timeoutMs,
    );
  }

  /** Attend qu'aucun navigateur ne soit plus connecté. */
  async waitForDisconnect(timeoutMs = 5000): Promise<void> {
    await this.waitUntil(() => (this.sockets.size === 0 ? true : undefined), 'la déconnexion', timeoutMs);
  }

  /* ───────── Émission ───────── */

  /** Construit une enveloppe valide (version 1, identifiant et horodatage générés). */
  envelope<T>(type: string, payload: T, overrides: Partial<Envelope<T>> = {}): Envelope<T> {
    return { v: 1, id: `sim-${++this.counter}`, type, ts: this.now(), payload, ...overrides };
  }

  private now(): number {
    return (this.options.clock ?? Date.now)();
  }

  /** Règle le retard ajouté aux messages envoyés ensuite. */
  setLatency(ms: number): void {
    this.latency = ms;
  }

  /** Envoie une enveloppe à tous les navigateurs connectés, après la latence réglée. */
  async send(message: Envelope<unknown>): Promise<void> {
    await this.sendRaw(JSON.stringify(message));
  }

  /** Envoie un texte tel quel (ex. du JSON invalide), après la latence réglée. */
  async sendRaw(data: string): Promise<void> {
    if (this.latency > 0) await sleep(this.latency);
    if (this.sockets.size === 0) throw new Error('Aucun navigateur connecté');
    await Promise.all(
      [...this.sockets].map(
        (socket) =>
          new Promise<void>((resolve, reject) => {
            socket.send(data, (error) => (error ? reject(error) : resolve()));
          }),
      ),
    );
  }

  /** Construit un ordre `tool.call`, signé sauf demande contraire, sans l'envoyer. */
  toolCall(input: ToolCallInput): Envelope<ToolCallPayload> {
    const callId = input.callId ?? `call-${++this.counter}`;
    const payload: ToolCallPayload = { callId, tool: input.tool, arguments: input.arguments ?? {} };
    if (input.timeoutMs !== undefined) payload.timeoutMs = input.timeoutMs;
    if (input.runId !== undefined) payload.runId = input.runId;
    if (input.actionId !== undefined) payload.actionId = input.actionId;
    if (input.signed !== false) {
      const iat = Math.floor(this.now() / 1000);
      const claims: ToolCallClaims & Record<string, unknown> = {
        aud: this.options.audience,
        sub: this.options.subject,
        iat,
        exp: iat + this.options.ttlSeconds,
        jti: callId,
        tool: input.tool,
        arguments: payload.arguments,
        ...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}),
        ...(input.runId !== undefined ? { runId: input.runId } : {}),
        ...(input.actionId !== undefined ? { actionId: input.actionId } : {}),
        ...input.claims,
      };
      payload.jws = (input.signer ?? this.signer).sign(claims);
    }
    return this.envelope('tool.call', payload);
  }

  /** Construit et envoie un ordre `tool.call`. Renvoie l'enveloppe envoyée. */
  async sendToolCall(input: ToolCallInput): Promise<Envelope<ToolCallPayload>> {
    const message = this.toolCall(input);
    await this.send(message);
    return message;
  }

  /** Annule un ordre non encore exécuté. */
  async sendToolCancel(callId: string): Promise<void> {
    await this.send(this.envelope('tool.cancel', { callId }));
  }

  /** Envoie un événement de journal sous la forme d'un message `run.event`. */
  async sendRunEvent(event: JournalEvent): Promise<Envelope<unknown>> {
    const message = this.envelope('run.event', { runId: event.runId, seq: event.seq, ts: event.ts, event });
    await this.send(message);
    return message;
  }

  /* ───────── Pannes simulées ───────── */

  /** Envoie le même message plusieurs fois, avec le même `id` : un doublon réseau. */
  async sendDuplicate(message: Envelope<unknown>, times = 2): Promise<void> {
    for (let i = 0; i < times; i++) await this.send(message);
  }

  /** Envoie un message valide dont le texte fait `bytes` caractères : un message trop gros. */
  async sendOversized(bytes: number): Promise<Envelope<unknown>> {
    const message = this.envelope('conversation.delta', { text: 'x'.repeat(bytes) });
    await this.send(message);
    return message;
  }

  /** Coupe brutalement la connexion, sans fermeture propre : une panne réseau. */
  async dropConnection(): Promise<void> {
    for (const socket of this.sockets) socket.terminate();
    await this.waitForDisconnect();
  }

  /** Ferme proprement la connexion avec un code et un motif. */
  async closeConnection(code = 1000, reason = ''): Promise<void> {
    for (const socket of this.sockets) socket.close(code, reason);
    await this.waitForDisconnect();
  }

  /* ───────── Scénario ───────── */

  /**
   * Joue un scénario pas à pas : le « faux planificateur scripté ». Chaque `expect` n'accepte que
   * des messages reçus **après** le précédent `expect` satisfait. Renvoie les messages attendus,
   * dans l'ordre.
   */
  async play(steps: SimulatorStep[]): Promise<Array<Envelope<unknown>>> {
    const matched: Array<Envelope<unknown>> = [];
    let since = this.received.length;
    for (const step of steps) {
      if ('send' in step) await this.send(step.send);
      else if ('toolCall' in step) await this.sendToolCall(step.toolCall);
      else if ('runEvent' in step) await this.sendRunEvent(step.runEvent);
      else if ('delayMs' in step) await sleep(step.delayMs);
      else if ('drop' in step) await this.dropConnection();
      else {
        const { message, index } = await this.waitForIndexed(step.expect, { timeoutMs: step.timeoutMs, since });
        matched.push(message);
        since = index + 1;
      }
    }
    return matched;
  }
}

/** Crée un simulateur (non démarré). */
export function createChannelSimulator(options?: SimulatorOptions): ChannelSimulator {
  return new ChannelSimulator(options);
}
