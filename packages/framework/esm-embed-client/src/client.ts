import { createHistoryAdapter, type HistoryAdapterOptions } from './history-adapter.js';
import { bindNavigation, type NavigationAdapter } from './navigation-sync.js';
import { EmbedError, buildInternalHref, notificationPolicy, type CapabilityDenied, type EgenEvent, type EnvironmentInfo, type NotificationAction, type NotificationCloseReason, type LifecycleState, type PublishOptions, type NavigateOptions, type NavigationResult, type RouteInfo, type CapabilityGranted, type CapabilityId } from '@egen-civitas/esm-embed-protocol';

export type Unsubscribe = () => void;
export type JsonObject = Record<string, unknown>;

export interface ExtensionInfo {
  /** Nom de l'extension (unique dans son module). */
  name: string;
  /** Module qui la déclare. */
  moduleName: string;
  order?: number;
  /** Données publiées par l'extension pour le slot (libellé, icône, route…). */
  meta: Record<string, unknown>;
}

export interface NotificationInput {
  /** Clé de dédoublonnage facultative (un même `id` ne produit pas deux toasts rapprochés). */
  id?: string;
  /** Bouton du toast : le Shell publie `topic` sur le bus d'événements que l'app écoute (aucun code exécuté par le Shell). */
  action?: NotificationAction;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  subtitle?: string;
  timeoutMs?: number;
}

/**
 * Ce dont `EgenClient` a besoin d'un transport : `RpcEndpoint` (iframe, MessageChannel) en est l'implémentation
 * embarquée ; d'autres runtimes (autonome, test) fournissent la même forme — le client ne change pas.
 */
const CLOSING_BUDGET_MS = 2000;
const RECENT_ERRORS = 20;
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const TEXT_MAX = { message: 2000, stack: 4096 };
const clip = (v: unknown, max: number): string => {
  const s = typeof v === 'string' ? v : String(v);
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
};
const safeString = (v: unknown): string => {
  try {
    return typeof v === 'object' && v !== null ? JSON.stringify(v) ?? String(v) : String(v);
  } catch {
    return Object.prototype.toString.call(v);
  }
};
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function readPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split('.')) {
    if (!key || FORBIDDEN_KEYS.has(key) || cur === null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, key)) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}
const REQUEST_TIMEOUT_MS = 10_000;
let correlationSeq = 0;
const newCorrelationId = (): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `req-${Date.now().toString(36)}-${(++correlationSeq).toString(36)}`;
};

/** Suivi d'un toast affiché par le Shell. `closed` n'est JAMAIS pendante ni rejetée : elle se résout à la fermeture, ou avec `api` si la connexion tombe. */
export interface NotificationHandle {
  readonly id: string;
  /** `false` : le Shell ne l'a pas affiché (doublon ou absence de Core) ; `closed` est alors déjà résolue. */
  readonly displayed: boolean;
  readonly closed: Promise<NotificationCloseReason>;
  dismiss(): Promise<void>;
}

/** Sujet d'événements typé (`events.define`). */
export interface TypedTopic<T> {
  readonly topic: string;
  readonly version: number;
  publish(payload: T, options?: Omit<PublishOptions, 'v'>): Promise<void>;
  on(cb: (e: EgenEvent<T>) => void): Promise<Unsubscribe>;
  once(o?: { timeoutMs?: number }): Promise<EgenEvent<T>>;
}
const REPORTED_CODES = new Set(['TIMEOUT', 'CLOSED', 'INTERNAL', 'TOO_LARGE', 'RATE_LIMITED']);

export interface RpcLike {
  readonly closed: boolean;
  call<T = unknown>(cap: string, method: string, args?: unknown[]): Promise<T>;
  subscribe(cap: string, ev: string, listener: (v: unknown) => void): Promise<() => void>;
  close(reason?: string): void;
}

export interface ClientInit {
  connected: boolean;
  moduleName: string;
  granted: CapabilityGranted[];
  denied: CapabilityDenied[];
  rpc: RpcLike | undefined;
  protocol?: number;
}

/**
 * Client d'une application embarquée. Chaque capacité est une façade typée ;
 * un appel sur une capacité non accordée est rejeté localement (`DENIED`), sans aller-retour.
 */
export class EgenClient {
  readonly connected: boolean;
  readonly moduleName: string;
  readonly protocol: number | undefined;
  readonly denied: CapabilityDenied[];
  private readonly granted: Map<string, CapabilityGranted>;
  private readonly rpc: RpcLike | undefined;
  private beforeLeave: (() => boolean | Promise<boolean>) | undefined;
  private readonly leaveGuards = new Set<() => boolean | Promise<boolean>>();
  private readonly closingHandlers = new Set<() => void | Promise<void>>();
  private readonly errorHandlers = new Set<(e: EmbedError) => void>();
  private readonly stateHandlers = new Set<(s: LifecycleState) => void>();
  private readonly toasts = new Map<string, Array<(r: NotificationCloseReason) => void>>();
  private toastSub: Promise<boolean> | undefined;
  private _locale: string | undefined;
  private lastRttMs: number | undefined;
  private readonly recent: Array<{ code: string; ts: number; capability?: string }> = [];
  private _state: LifecycleState;

  constructor(init: ClientInit) {
    this.connected = init.connected;
    this.moduleName = init.moduleName;
    this.protocol = init.protocol;
    this.denied = init.denied;
    this.rpc = init.rpc;
    this.granted = new Map(init.granted.map((g) => [g.id, g]));
    this._state = init.connected ? 'ready' : 'standalone';
    // Suivi actif/masqué : abonnement unique, best-effort (jamais bloquant, jamais bruyant).
    if (init.rpc && this.granted.has('locale')) {
      void init.rpc.call<string>('locale', 'get').then((t) => (this._locale ??= t)).catch(() => undefined);
      void init.rpc.subscribe('locale', 'change', (t) => (this._locale = t as string)).catch(() => undefined);
    }
    if (init.connected && init.rpc && this.granted.has('lifecycle')) {
      void init.rpc.subscribe('lifecycle', 'visibility', (v) => this.setState(v ? 'active' : 'hidden')).catch(() => undefined);
    }
  }

  /** Langue pour `Intl` : celle du Shell si connue, sinon celle du navigateur, sinon `fr` ; une étiquette invalide ne casse jamais le formatage. */
  private intlLocale(): string {
    const cand = this._locale ?? (globalThis as { navigator?: { language?: string } }).navigator?.language ?? 'fr';
    try {
      return Intl.getCanonicalLocales(cand)[0] ?? 'fr';
    } catch {
      return 'fr';
    }
  }

  /** @internal Rappel hôte → app (`lifecycle.canLeave`) : la sortie n'est refusée que si un garde répond explicitement `false`. */
  async _canLeave(): Promise<boolean> {
    const guards = [...(this.beforeLeave ? [this.beforeLeave] : []), ...this.leaveGuards];
    const results = await Promise.all(
      guards.map(async (g) => {
        try {
          return !!(await g());
        } catch (e) {
          this.emitError(e); // un garde défaillant ne doit jamais bloquer la navigation
          return true;
        }
      }),
    );
    return results.every(Boolean);
  }

  /** @internal Rappel hôte → app (`lifecycle.closing`) : dernière chance de nettoyage, bornée à 2 s. Au mieux en iframe. */
  async _closing(): Promise<void> {
    if (this._state === 'closing' || this._state === 'closed') return;
    this.setState('closing');
    const run = Promise.allSettled([...this.closingHandlers].map(async (h) => h())).then((rs) => {
      for (const r of rs) if (r.status === 'rejected') this.emitError(r.reason);
    });
    await Promise.race([run, new Promise<void>((res) => (setTimeout(res, CLOSING_BUDGET_MS) as any).unref?.())]);
  }

  private onToastClosed(e: { id: string; reason: NotificationCloseReason }): void {
    const waiters = this.toasts.get(e.id);
    const first = waiters?.shift();
    if (!waiters?.length) this.toasts.delete(e.id);
    first?.(e.reason);
  }

  /** @internal Fermeture du transport (bye, heartbeat, local). */
  _onClosed(reason: string): void {
    for (const [id, waiters] of [...this.toasts]) {
      this.toasts.delete(id);
      waiters.forEach((w) => w('api')); // connexion perdue : plus personne ne fermera le toast
    }
    if (reason === 'HEARTBEAT') this.emitError(new EmbedError('TIMEOUT', 'Le Shell ne répond plus (heartbeat)'));
    this.setState('closed');
  }

  private setState(next: LifecycleState): void {
    if (this._state === next || this._state === 'closed') return;
    if (this._state === 'closing' && next !== 'closed') return;
    this._state = next;
    for (const h of [...this.stateHandlers]) {
      try {
        h(next);
      } catch {
        /* un observateur ne casse pas le cycle de vie */
      }
    }
  }

  private emitError(e: unknown, capability?: string): void {
    const err = e instanceof EmbedError ? e : new EmbedError('INTERNAL', e instanceof Error ? e.message : String(e));
    this.recent.push({ code: err.code, ts: Date.now(), ...(capability ? { capability } : {}) });
    if (this.recent.length > RECENT_ERRORS) this.recent.shift();
    for (const h of [...this.errorHandlers]) {
      try {
        h(err);
      } catch {
        /* idem */
      }
    }
  }

  /**
   * Le Core affiche-t-il les toasts de cette app ET seul (politique `exclusive`, par défaut) ? Si oui, l'app ne doit PAS afficher les siens
   * (deux toasts identiques) : ne rendre son propre composant de toasts que si `!egen.coreDisplaysNotifications`.
   */
  get coreDisplaysNotifications(): boolean {
    const g = this.granted.get('notifications');
    return !!this.rpc && !this.rpc.closed && !!g && notificationPolicy(g.config).exclusive;
  }

  /**
   * Point d'entrée UNIQUE pour notifier l'utilisateur, sans doublon :
   *  - Core affiche seul (défaut) → envoyé au Core ; `local` n'est PAS appelé ;
   *  - capacité refusée, fermée ou indisponible → `local` (affichage propre à l'app) ;
   *  - politique `exclusive: false` → envoyé au Core ET `local`.
   * Trop de toasts (`RATE_LIMITED`) : abandonnés (ni Core ni local : contourner la limite par l'affichage local serait un doublon).
   */
  async notify(toast: NotificationInput, local?: (toast: NotificationInput) => void): Promise<void> {
    const g = this.granted.get('notifications');
    if (this.rpc && !this.rpc.closed && g) {
      try {
        await this.notifications.show(toast);
        if (!notificationPolicy(g.config).exclusive) local?.(toast);
        return;
      } catch (e) {
        if ((e as { code?: string }).code === 'RATE_LIMITED') return;
        // DENIED, TIMEOUT, CLOSED… : repli sur l'affichage de l'app
      }
    }
    local?.(toast);
  }

  /** La capacité est-elle accordée par l'hôte ? */
  has(id: CapabilityId): boolean {
    return this.granted.has(id);
  }

  /** Capacités accordées avec leur configuration (ex. champs de session). */
  get capabilities(): CapabilityGranted[] {
    return [...this.granted.values()];
  }

  close(): void {
    this.rpc?.close();
  }

  get closed(): boolean {
    return !this.rpc || this.rpc.closed;
  }

  private call<T>(cap: CapabilityId, method: string, args: unknown[] = []): Promise<T> {
    if (!this.rpc || this.rpc.closed) return Promise.reject(new EmbedError('DENIED', this.connected ? 'Connexion fermée' : 'Application non connectée au Shell EGEN'));
    if (!this.granted.has(cap)) return Promise.reject(new EmbedError('DENIED', `Capacité non accordée : ${cap}`));
    const t0 = now();
    return this.rpc.call<T>(cap, method, args).then(
      (r) => {
        this.lastRttMs = Math.round(now() - t0);
        return r;
      },
      (e) => {
        if (e instanceof EmbedError && REPORTED_CODES.has(e.code)) this.emitError(e, cap);
        throw e;
      },
    );
  }

  private async on(cap: CapabilityId, ev: string, cb: (v: any) => void): Promise<Unsubscribe> {
    if (!this.rpc || this.rpc.closed) throw new EmbedError('DENIED', 'Application non connectée au Shell EGEN');
    if (!this.granted.has(cap)) throw new EmbedError('DENIED', `Capacité non accordée : ${cap}`);
    return this.rpc.subscribe(cap, ev, cb);
  }

  readonly tenant = {
    get: () => this.call<{ id: string | null }>('tenant', 'get'),
    onChange: (cb: (t: { id: string | null }) => void) => this.on('tenant', 'change', cb),
  };
  readonly locale = {
    get: async (): Promise<string> => {
      const tag = await this.call<string>('locale', 'get');
      this._locale = tag;
      return tag;
    },
    onChange: (cb: (l: string) => void) =>
      this.on('locale', 'change', (l: string) => {
        this._locale = l;
        cb(l);
      }),
    /** DEMANDE de changement de langue : le Shell reste la source (accepte, ou `DENIED` sans `write` dans le grant `locale`). */
    set: (tag: string) => this.call<void>('locale', 'set', [tag]),
    /** Chaîne de repli de la langue active (ex. `['fr-GA', 'fr', 'en']`), restreinte aux `locales` du manifeste. */
    fallbackChain: () => this.call<string[]>('locale', 'fallbackChain'),
    /** Formatage local, sans échange, dans la langue active du Shell (mise en cache à la connexion et à chaque `change`). */
    format: {
      date: (d: Date | number, o?: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat(this.intlLocale(), o).format(d),
      number: (n: number, o?: Intl.NumberFormatOptions): string => new Intl.NumberFormat(this.intlLocale(), o).format(n),
      relativeTime: (v: number, unit: Intl.RelativeTimeFormatUnit): string => new Intl.RelativeTimeFormat(this.intlLocale(), { numeric: 'auto' }).format(v, unit),
    },
  };
  readonly extensions = {
    /**
     * Métadonnées des extensions attachées à un slot du Core (apps internes, framework, autres apps), filtrées par les privilèges
     * de l'utilisateur côté Core. Sert à construire sa propre interface (menus, liens). Slot soumis au grant `extensions.discover`.
     * Les composants du Core ne s'affichent pas dans l'iframe : l'app reçoit leurs métadonnées, pas leur rendu.
     */
    list: (slot: string) => this.call<ExtensionInfo[]>('extensions', 'list', [slot]),
    onChange: (slot: string, cb: (list: ExtensionInfo[]) => void) => this.on('extensions', slot, cb),
  };
  readonly navigation = {
    report: (path: string, opts?: { replace?: boolean; title?: string }) => this.call<void>('navigation', 'report', opts ? [path, opts] : [path]),
    /**
     * Demande au Shell d'aller à `to` (chemin interne). Résout `{ status: 'done' }`, ou `{ status: 'blocked' }` si le Shell
     * refuse (garde de sortie, droits). Route inconnue : `NOT_FOUND`. Un Shell plus ancien (sans résultat) vaut `done`.
     */
    navigate: async (to: string, options?: NavigateOptions): Promise<NavigationResult> => {
      const r = await this.call<NavigationResult | undefined>('navigation', 'navigate', options ? [to, options] : [to]);
      return r && typeof r === 'object' && 'status' in r ? r : { status: 'done', path: to };
    },
    /** Route courante vue par le Shell (lecture seule). `UNKNOWN_METHOD` si le Shell ne la sert pas. */
    current: () => this.call<RouteInfo>('navigation', 'current'),
    /** La route existe-t-elle côté Shell ? Sans effet de bord. */
    exists: (path: string) => this.call<boolean>('navigation', 'exists', [path]),
    /** Retour arrière dans l'historique du Shell. */
    back: (result?: unknown) => this.call<void>('navigation', 'back', result === undefined ? [] : [result]),
    canGoBack: () => this.call<boolean>('navigation', 'canGoBack'),
    /** Navigation par intention (`objet-action`) : la table de correspondance appartient au Shell/à l'opérateur. */
    intent: async (slug: string, params?: Record<string, unknown>, options?: NavigateOptions): Promise<NavigationResult> => {
      const args: unknown[] = [slug];
      if (params !== undefined || options !== undefined) args.push(params);
      if (options !== undefined) args.push(options);
      const r = await this.call<NavigationResult | undefined>('navigation', 'intent', args);
      return r && typeof r === 'object' && 'status' in r ? r : { status: 'done', path: '' };
    },
    /** Construit un href interne, sans échange avec le Shell (pur). */
    link: (path: string, options?: NavigateOptions): string => buildInternalHref(path, options),
    /** Signale au Core une page introuvable : il affiche SA page 404 (jamais celle de l'app). `path` omis = page courante. */
    notFound: (path?: string) => this.call<void>('navigation', 'notFound', path === undefined ? [] : [path]),
    setTitle: (title: string) => this.call<void>('navigation', 'setTitle', [title]),
    resize: (height: number) => this.call<void>('navigation', 'resize', [height]),
    /** L'hôte demande d'aller à `path` (retour/avance du navigateur, lien du Core). */
    onGoto: (cb: (msg: { path: string; seq: number }) => void) => this.on('navigation', 'goto', cb),
    /**
     * Synchronise la navigation de l'app avec le Core, dans les deux sens (annonce des pages, application des `goto`,
     * page introuvable déléguée au Core, sans écho) : voir `NavigationAdapter`. Retourne la fonction d'arrêt.
     */
    bind: (adapter: NavigationAdapter) => bindNavigation(this, adapter),
    /**
     * `bind` clés en main pour une app dont le routeur utilise l'API History (`pushState`/`replaceState`) : la page est le
     * chemin ET la query-string (ex. Penpot : `/?screen=workspace&file-id=…`). Aucun code d'adaptation à écrire ;
     * `ignoreParams` / `pageParams` écartent les paramètres qui ne définissent pas la page.
     */
    bindHistory: (options?: HistoryAdapterOptions) => bindNavigation(this, createHistoryAdapter(options)),
  };
  readonly events = ((self: EgenClient) => {
    const publish = (topic: string, payload?: unknown, options?: PublishOptions): Promise<void> => {
      const args: unknown[] = [topic];
      if (payload !== undefined || options !== undefined) args.push(payload);
      if (options !== undefined) args.push(options);
      return self.call<void>('events', 'publish', args);
    };
    /** Abonnement « enveloppe » : reçoit `{ topic, payload, meta }` ; `meta.source` est posé par le Shell. Sujet exact (pas de RegExp : le filtrage a lieu côté Shell). */
    const onEvent = <T = unknown>(topic: string, cb: (e: EgenEvent<T>) => void): Promise<Unsubscribe> => self.on('events', `@${topic}`, cb);
    const once = <T = unknown>(topic: string, o?: { timeoutMs?: number }): Promise<EgenEvent<T>> =>
      new Promise<EgenEvent<T>>((resolve, reject) => {
        let settled = false;
        let off: Unsubscribe | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const finish = (fn: () => void) => {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          off?.();
          fn();
        };
        onEvent<T>(topic, (e) => finish(() => resolve(e))).then(
          (u) => {
            off = u;
            if (settled) u();
          },
          (err) => finish(() => reject(err)),
        );
        if (o?.timeoutMs) timer = setTimeout(() => finish(() => reject(new EmbedError('TIMEOUT', `Aucun événement « ${topic} » en ${o.timeoutMs} ms`))), o.timeoutMs);
      });
    /** Requête/réponse corrélée : publie sur `topic` avec un `correlationId`, attend `topic.reply` (délai par défaut 10 s, sinon `TIMEOUT`). */
    const request = async <Res = unknown>(topic: string, payload?: unknown, o?: { timeoutMs?: number; to?: string }): Promise<Res> => {
      const timeoutMs = o?.timeoutMs ?? REQUEST_TIMEOUT_MS;
      const correlationId = newCorrelationId();
      let off: Unsubscribe | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const reply = new Promise<Res>((resolve, reject) => {
        timer = setTimeout(() => reject(new EmbedError('TIMEOUT', `Pas de réponse à « ${topic} » en ${timeoutMs} ms`)), timeoutMs);
        onEvent<unknown>(`${topic}.reply`, (e) => {
          if (e.meta.correlationId !== correlationId) return;
          const p = e.payload as { egenError?: { code?: string; message?: string } } | null;
          if (p && typeof p === 'object' && p.egenError) reject(new EmbedError((p.egenError.code as never) ?? 'INTERNAL', p.egenError.message ?? 'Le répondeur a échoué'));
          else resolve(e.payload as Res);
        }).then(
          (u) => {
            off = u;
            // La souscription est établie AVANT la publication : aucune réponse ne peut être manquée.
            publish(topic, payload, { correlationId, ...(o?.to !== undefined ? { to: o.to } : {}) }).catch(reject);
          },
          reject,
        );
      });
      try {
        return await reply;
      } finally {
        if (timer) clearTimeout(timer);
        off?.();
      }
    };
    /** Côté répondeur de `request` : le résultat de `handler` est publié sur `topic.reply` (une exception devient un rejet côté demandeur). */
    const respond = <Req = unknown, Res = unknown>(topic: string, handler: (payload: Req, e: EgenEvent<Req>) => Res | Promise<Res>): Promise<Unsubscribe> =>
      onEvent<Req>(topic, async (e) => {
        const correlationId = e.meta.correlationId;
        if (!correlationId) return; // publication ordinaire, pas une requête
        let out: unknown;
        try {
          out = await handler(e.payload, e);
        } catch (err) {
          out = { egenError: { code: err instanceof EmbedError ? err.code : 'INTERNAL', message: err instanceof Error ? err.message : String(err) } };
        }
        const to = e.meta.source !== 'unknown' ? e.meta.source : undefined;
        await publish(`${topic}.reply`, out, { correlationId, ...(to !== undefined ? { to } : {}) }).catch((err) => self.emitError(err));
      });
    /** Sujet typé : validation LOCALE (le Shell ne connaît aucun schéma applicatif) ; `v` = version du schéma, portée par `meta.v`. */
    const define = <T>(topic: string, spec: { version: number; validate: (p: unknown) => p is T }): TypedTopic<T> => {
      const check = (e: EgenEvent<unknown>): e is EgenEvent<T> => {
        if (e.meta.v !== undefined && e.meta.v !== spec.version) {
          self.emitError(new EmbedError('INVALID_ARGS', `« ${topic} » : version ${e.meta.v} reçue, ${spec.version} attendue`));
          return false;
        }
        if (!spec.validate(e.payload)) {
          self.emitError(new EmbedError('INVALID_ARGS', `« ${topic} » : charge utile invalide, événement ignoré`));
          return false;
        }
        return true;
      };
      return {
        topic,
        version: spec.version,
        publish: (payload, o) => (spec.validate(payload) ? publish(topic, payload, { ...o, v: spec.version }) : Promise.reject(new EmbedError('INVALID_ARGS', `« ${topic} » : charge utile invalide`))),
        on: (cb) => onEvent<unknown>(topic, (e) => check(e) && cb(e)),
        once: (o) =>
          once<unknown>(topic, o).then((e) => {
            if (!check(e)) throw new EmbedError('INVALID_ARGS', `« ${topic} » : événement invalide`);
            return e;
          }),
      };
    };
    return {
      publish,
      /** Historique : reçoit la charge utile seule. Préférer `on` (enveloppe avec `meta`). */
      subscribe: (topic: string, cb: (payload: unknown) => void) => self.on('events', topic, cb),
      on: onEvent,
      once,
      request,
      respond,
      define,
    };
  })(this);
  readonly notifications = {
    /**
     * Envoie le toast au Core, qui l'affiche en temps réel, attribué à cette app. Résout une poignée : `displayed: false` si non
     * affiché (doublon), `closed` quand il se ferme (`user | timeout | api | deduplicated`), `dismiss()` pour le fermer.
     */
    show: async (n: NotificationInput): Promise<NotificationHandle> => {
      // Abonnement AVANT l'envoi : une fermeture très rapide ne peut pas être manquée.
      this.toastSub ??= this.on('notifications', 'closed', (e) => this.onToastClosed(e as { id: string; reason: NotificationCloseReason })).then(
        () => true,
        () => false, // Shell plus ancien : pas d'événement `closed`
      );
      const live = await this.toastSub;
      const r = await this.call<{ displayed: boolean; id?: string; reason?: NotificationCloseReason } | undefined>('notifications', 'show', [n]);
      const id = r?.id ?? n.id ?? '';
      const displayed = r?.displayed !== false;
      const closed = new Promise<NotificationCloseReason>((resolve) => {
        if (!displayed) return resolve(r?.reason ?? 'deduplicated');
        if (!live) {
          // Sans événement `closed` du Shell, la promesse ne doit pas rester pendante : fermeture estimée à `timeoutMs`.
          const t = setTimeout(() => resolve('timeout'), n.timeoutMs || 6000);
          (t as { unref?: () => void }).unref?.();
          return;
        }
        const waiters = this.toasts.get(id) ?? [];
        waiters.push(resolve);
        this.toasts.set(id, waiters);
      });
      return { id, displayed, closed, dismiss: () => (displayed ? this.call<void>('notifications', 'dismiss', [id]) : Promise.resolve()) };
    },
  };
  readonly dialogs = {
    confirm: (d: { title: string; message: string; danger?: boolean }) => this.call<boolean>('dialogs', 'confirm', [d]),
    /** Information à acquitter (pas de choix). Pas de `prompt` : le Shell n'affiche aucun champ de saisie pour une app. */
    alert: (d: { title: string; message: string }) => this.call<void>('dialogs', 'alert', [d]),
  };
  readonly flags = {
    isEnabled: (name: string) => this.call<boolean>('flags', 'isEnabled', [name]),
    onChange: (cb: () => void) => this.on('flags', 'change', cb),
  };
  readonly config = {
    get: () => this.call<JsonObject>('config', 'get'),
    /** Valeur par chemin pointé (`a.b.c`) dans la configuration publique ; `fallback` si absente. Chemins `__proto__`/`constructor`/`prototype` refusés. */
    getValue: async <T = unknown>(path: string, fallback?: T): Promise<T> => {
      const found = readPath(await this.call<JsonObject>('config', 'get'), path);
      return (found === undefined ? fallback : found) as T;
    },
    /** Environnement du Shell : clés FERMÉES `{ name, appBaseUrl }`. `UNKNOWN_METHOD` si le Shell ne le sert pas. */
    environment: () => this.call<EnvironmentInfo>('config', 'environment'),
    onChange: (cb: (c: JsonObject) => void) => this.on('config', 'change', cb),
  };
  readonly telemetry = {
    log: (level: 'debug' | 'info' | 'warn' | 'error', message: string, ctx?: JsonObject) => this.call<void>('telemetry', 'log', ctx ? [level, message, ctx] : [level, message]),
    metric: (name: string, value: number, tags?: JsonObject) => this.call<void>('telemetry', 'metric', tags ? [name, value, tags] : [name, value]),
    /**
     * Rapporte une erreur (objet `Error` ou toute valeur). Message et pile sont TRONQUÉS (2000 / 4096) : aucune donnée n'est
     * transmise en entier. Attention à ne pas mettre de donnée personnelle dans `ctx` : le Shell peut le masquer, pas le deviner.
     */
    error: (err: unknown, ctx?: JsonObject) => {
      const e = err instanceof Error ? err : undefined;
      const payload = { name: clip(e?.name || 'Error', 100), message: clip(e?.message ?? (typeof err === 'string' ? err : safeString(err)), TEXT_MAX.message), ...(e?.stack ? { stack: clip(e.stack, TEXT_MAX.stack) } : {}) };
      return this.call<void>('telemetry', 'error', ctx ? [payload, ctx] : [payload]);
    },
    /**
     * Mesure `fn` (durée en ms, succès ou échec) et la rapporte au Shell SANS jamais en gêner le résultat : la valeur (ou l'exception)
     * de `fn` est rendue telle quelle, l'envoi est « au mieux » et ses échecs sont ignorés.
     */
    trace: async <T>(name: string, fn: () => T | Promise<T>, ctx?: JsonObject): Promise<T> => {
      const t0 = now();
      let ok = true;
      try {
        return await fn();
      } catch (e) {
        ok = false;
        throw e;
      } finally {
        const args = [name, Math.max(0, Math.round((now() - t0) * 100) / 100), ok, ...(ctx ? [ctx] : [])];
        this.call<void>('telemetry', 'trace', args).catch(() => undefined);
      }
    },
    /** État de santé de l'app, vu par l'exploitation (jamais échantillonné). */
    health: (status: 'ok' | 'degraded' | 'failing', detail?: string) => this.call<void>('telemetry', 'health', detail === undefined ? [status] : [status, clip(detail, 500)]),
  };

  /** Observations locales pour le diagnostic : dernière durée aller-retour et dernières erreurs de transport (jamais de contenu). */
  diagnostics(): { rttMs: number | undefined; recentErrors: ReadonlyArray<{ code: string; ts: number; capability?: string }> } {
    return { rttMs: this.lastRttMs, recentErrors: [...this.recent] };
  }
  readonly lifecycle = ((self: EgenClient) => ({
    /** État courant (spec §6.1). `connecting`/`failed` n'existent qu'avant l'obtention du client : voir `onDiagnostic` du SDK. */
    get state(): LifecycleState {
      return self._state;
    },
    /** À appeler quand l'app est prête (l'hôte peut alors masquer son indicateur de chargement). */
    ready: async () => {
      await this.call<void>('lifecycle', 'ready');
      if (this._state === 'ready') this.setState('active');
    },
    onVisibility: (cb: (visible: boolean) => void) => this.on('lifecycle', 'visibility', cb),
    onFocus: (cb: (focused: boolean) => void) => this.on('lifecycle', 'focus', cb),
    /** Alias de `onVisibility` (nom de la spec). */
    onVisibilityChange: (cb: (visible: boolean) => void) => this.on('lifecycle', 'visibility', cb),
    onFocusChange: (cb: (focused: boolean) => void) => this.on('lifecycle', 'focus', cb),
    /** Historique : un seul garde. Préférer `onBeforeLeave`. */
    setBeforeLeave: (fn: (() => boolean | Promise<boolean>) | undefined) => {
      this.beforeLeave = fn;
    },
    /** Garde de sortie : le Shell demande `canLeave` ; la sortie n'est refusée que si un garde répond `false`. */
    onBeforeLeave: (fn: () => boolean | Promise<boolean>): Unsubscribe => {
      this.leaveGuards.add(fn);
      return () => void this.leaveGuards.delete(fn);
    },
    /** Dernière chance de nettoyage (≤ 2 s). Au mieux : une iframe détruite ne garantit aucune exécution. */
    onClosing: (fn: () => void | Promise<void>): Unsubscribe => {
      this.closingHandlers.add(fn);
      return () => void this.closingHandlers.delete(fn);
    },
    /** Erreurs de transport ou de rappel (TIMEOUT, CLOSED, INTERNAL, TOO_LARGE, RATE_LIMITED, garde défaillant). */
    onError: (fn: (e: EmbedError) => void): Unsubscribe => {
      this.errorHandlers.add(fn);
      return () => void this.errorHandlers.delete(fn);
    },
    onStateChange: (fn: (s: LifecycleState) => void): Unsubscribe => {
      this.stateHandlers.add(fn);
      return () => void this.stateHandlers.delete(fn);
    },
  }))(this);
}
