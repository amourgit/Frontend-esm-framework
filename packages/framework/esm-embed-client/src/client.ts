import { createHistoryAdapter, type HistoryAdapterOptions } from './history-adapter.js';
import { bindNavigation, type NavigationAdapter } from './navigation-sync.js';
import { EmbedError, buildInternalHref, notificationPolicy, type CapabilityDenied, type NavigateOptions, type NavigationResult, type RouteInfo, type CapabilityGranted, type CapabilityId } from '@egen-civitas/esm-embed-protocol';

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
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  subtitle?: string;
  timeoutMs?: number;
}

/**
 * Ce dont `EgenClient` a besoin d'un transport : `RpcEndpoint` (iframe, MessageChannel) en est l'implémentation
 * embarquée ; d'autres runtimes (autonome, test) fournissent la même forme — le client ne change pas.
 */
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

  constructor(init: ClientInit) {
    this.connected = init.connected;
    this.moduleName = init.moduleName;
    this.protocol = init.protocol;
    this.denied = init.denied;
    this.rpc = init.rpc;
    this.granted = new Map(init.granted.map((g) => [g.id, g]));
  }

  /** @internal Rappel hôte → app (`lifecycle.canLeave`). */
  async _canLeave(): Promise<boolean> {
    return this.beforeLeave ? !!(await this.beforeLeave()) : true;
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
    return this.rpc.call<T>(cap, method, args);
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
    get: () => this.call<string>('locale', 'get'),
    onChange: (cb: (l: string) => void) => this.on('locale', 'change', cb),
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
  readonly events = {
    publish: (topic: string, payload?: unknown) => this.call<void>('events', 'publish', payload === undefined ? [topic] : [topic, payload]),
    subscribe: (topic: string, cb: (payload: unknown) => void) => this.on('events', topic, cb),
  };
  readonly notifications = {
    /** Envoie le toast au Core, qui l'affiche en temps réel, attribué à cette app. `displayed: false` : non affiché (doublon). */
    show: (n: NotificationInput) => this.call<{ displayed: boolean }>('notifications', 'show', [n]),
  };
  readonly dialogs = {
    confirm: (d: { title: string; message: string; danger?: boolean }) => this.call<boolean>('dialogs', 'confirm', [d]),
  };
  readonly flags = {
    isEnabled: (name: string) => this.call<boolean>('flags', 'isEnabled', [name]),
    onChange: (cb: () => void) => this.on('flags', 'change', cb),
  };
  readonly config = {
    get: () => this.call<JsonObject>('config', 'get'),
    onChange: (cb: (c: JsonObject) => void) => this.on('config', 'change', cb),
  };
  readonly telemetry = {
    log: (level: 'debug' | 'info' | 'warn' | 'error', message: string, ctx?: JsonObject) => this.call<void>('telemetry', 'log', ctx ? [level, message, ctx] : [level, message]),
    metric: (name: string, value: number, tags?: JsonObject) => this.call<void>('telemetry', 'metric', tags ? [name, value, tags] : [name, value]),
  };
  readonly lifecycle = {
    /** À appeler quand l'app est prête (l'hôte peut alors masquer son indicateur de chargement). */
    ready: () => this.call<void>('lifecycle', 'ready'),
    onVisibility: (cb: (visible: boolean) => void) => this.on('lifecycle', 'visibility', cb),
    onFocus: (cb: (focused: boolean) => void) => this.on('lifecycle', 'focus', cb),
    /** L'hôte demande l'autorisation de quitter l'app (modifications non enregistrées). `true` = on peut quitter. */
    setBeforeLeave: (fn: (() => boolean | Promise<boolean>) | undefined) => {
      this.beforeLeave = fn;
    },
  };
}
