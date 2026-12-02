import {
  EGEN_EMBED_PROTOCOL,
  RpcEndpoint,
  createNonce,
  negotiateCapabilities,
  negotiateProtocol,
  parseConnect,
  parseEnvelope,
  validateCall,
  wrapHandshake,
  type AuditEvent,
  type CapabilityDenied,
  type CapabilityGranted,
  type EffectiveGrants,
  type Limits,
} from '@egen-civitas/esm-embed-protocol';
import type { HostProviders } from './providers.js';
import { availableCapabilities, createCapabilityTable, type HostControls } from './table.js';

export type ConnectionState = 'idle' | 'hello' | 'connected' | 'closed';

export interface ConnectionOptions {
  moduleName: string;
  grants: EffectiveGrants;
  providers: HostProviders;
  controls: HostControls;
  /** Envoi vers l'iframe (l'origine cible explicite est fixée par l'appelant). */
  post(message: unknown, transfer?: Transferable[]): void;
  limits?: Partial<Limits>;
  hostVersion?: string;
  onConnect?(granted: CapabilityGranted[], denied: CapabilityDenied[]): void;
  onClose?(reason: string): void;
}

/**
 * Connexion hôte ↔ une app embarquée, indépendante du DOM : l'appelant filtre déjà la source et l'origine
 * (`event.source === iframe.contentWindow`, `event.origin === origine autorisée`) et lui remet `event.data`.
 */
export class HostConnection {
  state: ConnectionState = 'idle';
  private nonce?: string;
  private rpc?: RpcEndpoint;

  constructor(private readonly o: ConnectionOptions) {}

  /** Nouvelle poignée de main (à chaque chargement de l'iframe) : ferme toute connexion précédente. */
  hello(): void {
    this.reset();
    this.nonce = createNonce();
    this.state = 'hello';
    this.o.post(wrapHandshake(this.o.moduleName, { kind: 'hello', nonce: this.nonce, protocols: [EGEN_EMBED_PROTOCOL], hostVersion: this.o.hostVersion }));
  }

  /** Traite un message de poignée de main v2 ; `true` si le message est de la famille v2 (consommé). */
  handle(data: unknown): boolean {
    const env = parseEnvelope(data);
    if (!env || env.egen !== EGEN_EMBED_PROTOCOL || env.moduleName !== this.o.moduleName) return false;
    const m = env.message;
    if (m.kind === 'probe') {
      if (this.state === 'idle') this.hello();
      else if (this.state === 'hello' && this.nonce) this.o.post(wrapHandshake(this.o.moduleName, { kind: 'hello', nonce: this.nonce, protocols: [EGEN_EMBED_PROTOCOL], hostVersion: this.o.hostVersion }));
    } else if (m.kind === 'connect' && this.state === 'hello') {
      const c = parseConnect(m);
      if (!c || c.nonce !== this.nonce || negotiateProtocol(c.protocol, [EGEN_EMBED_PROTOCOL]) === null) return true;
      this.open(c.requested);
    }
    return true;
  }

  private open(requested: Parameters<typeof negotiateCapabilities>[0]): void {
    const avail = availableCapabilities(this.o.providers);
    const { granted: g0, denied: d0 } = negotiateCapabilities(requested, this.o.grants);
    const denied: CapabilityDenied[] = [...d0];
    const granted: CapabilityGranted[] = [];
    for (const g of g0) {
      if (avail.has(g.id)) granted.push(g);
      else denied.push({ id: g.id, reason: 'UNAVAILABLE' });
    }
    const { table, subscribe } = createCapabilityTable({
      moduleName: this.o.moduleName,
      granted,
      providers: this.o.providers,
      controls: this.o.controls,
    });
    const { port1, port2 } = new MessageChannel();
    this.rpc = new RpcEndpoint({
      port: port1,
      handlers: table,
      onSubscribe: subscribe,
      validate: (cap, method, args) => {
        const invalid = validateCall(cap, method, args, 'app-to-host');
        if (invalid) this.audit({ kind: 'call', moduleName: this.o.moduleName, ts: Date.now(), capability: cap, method, outcome: 'INVALID_ARGS', durationMs: 0 });
        return invalid;
      },
      limits: this.o.limits,
      onClose: (reason) => {
        if (this.state !== 'closed') this.state = 'idle';
        this.audit({ kind: 'connection.closed', moduleName: this.o.moduleName, ts: Date.now(), reason });
        this.o.onClose?.(reason);
      },
    });
    this.state = 'connected';
    this.o.post(wrapHandshake(this.o.moduleName, { kind: 'port', nonce: this.nonce!, protocol: EGEN_EMBED_PROTOCOL, granted, denied, hostVersion: this.o.hostVersion }), [port2]);
    this.audit({ kind: 'connection.opened', moduleName: this.o.moduleName, ts: Date.now(), granted: granted.map((g) => g.id), denied: denied.map((d) => ({ id: d.id, reason: d.reason })) });
    this.o.onConnect?.(granted, denied);
  }

  private audit(e: AuditEvent): void {
    try {
      this.o.providers.audit?.(e);
    } catch {
      /* l'audit n'interrompt jamais la connexion */
    }
  }

  /** Appel hôte → app (ex. `lifecycle.canLeave`) ; `undefined` si l'app n'est pas connectée en v2. */
  async callApp<T = unknown>(cap: string, method: string, args: unknown[] = []): Promise<T | undefined> {
    return this.rpc && !this.rpc.closed ? this.rpc.call<T>(cap, method, args) : undefined;
  }

  get connected(): boolean {
    return this.state === 'connected' && !!this.rpc && !this.rpc.closed;
  }

  /** Ferme la connexion courante (rechargement de l'iframe) sans détruire l'objet. */
  reset(): void {
    this.rpc?.close();
    this.rpc = undefined;
    this.nonce = undefined;
    if (this.state !== 'closed') this.state = 'idle';
  }

  destroy(): void {
    this.reset();
    this.state = 'closed';
  }
}
