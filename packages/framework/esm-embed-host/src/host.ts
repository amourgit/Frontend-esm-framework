import { EGEN_EMBED_PROTOCOL, EmbedError, buildInternalHref, parseEnvelope, sanitizeIframeRights, type CapabilityDenied, type CapabilityGranted, type EffectiveGrants, type IframeRights, type Limits, type NavigateOptions, type NavigationResult, type RouteInfo } from '@egen-civitas/esm-embed-protocol';
import { createBus } from './bus.js';
import { HostConnection } from './connection.js';
import { buildCoreUrl, buildEmbedSrc, coreSubpath, createRateLimiter, stripSensitive, toAppPath, toCorePath, normalizeAppPath, type NavigationOptions } from './navigation.js';
import type { HostProviders, Unsub } from './providers.js';
import type { HostControls } from './table.js';

export interface EmbedHostOptions {
  /** Nom du module (= `name` de `egen-config.json`). */
  moduleName: string;
  /** URL de base de l'application embarquée. */
  src: string;
  /** Origine autorisée (défaut : origine de `src`). Jamais `*`. */
  allowedOrigin?: string;
  /** Grants effectifs (`effectiveGrants(manifeste.capabilities, approuvés)`). */
  grants: EffectiveGrants;
  providers: HostProviders;
  /**
   * Droits d'iframe EFFECTIFS (`effectiveIframe(manifeste.iframe, approuvés.iframe)`) : ils étendent le socle
   * (`allow-scripts allow-same-origin allow-forms allow-popups`). Les jetons hors liste blanche sont écartés.
   */
  iframe?: IframeRights;
  title?: string;
  minHeight?: number;
  /** Navigation partagée Core ↔ app (URL du Core = source de vérité). Absent ou `none` : opaque. */
  navigation?: NavigationOptions;
  /** Navigation demandée par l'app vers le Core (défaut : `singleSpaNavigate`, ou `replaceState` si `options.replace`). */
  onNavigate?: (to: string, options?: NavigateOptions) => void;
  /** Langues gérées par l'app (`manifest.locales`) : restreignent `locale.fallbackChain`. */
  locales?: string[];
  /**
   * Chemin INTERNE de l'app qui démarre son propre flux OIDC silencieux (`manifest.auth.silentSso`,
   * ex. `/oauth/openid/login?prompt=none`). Le Shell le charge dans une iframe cachée au montage puis
   * recharge l'app une fois : session Keycloak existante → session app sans UI ; sinon rien ne change.
   * Résolu sur l'origine de `src` ; toute autre origine est ignorée.
   */
  silentSso?: string;
  /** Langue de repli du Shell (défaut : `en`). */
  defaultLocale?: string;
  /** Table des routes du Shell : `navigation.exists` et `NOT_FOUND` sur `navigate`. Absente : `exists` non servie. */
  routeExists?: (path: string) => boolean | Promise<boolean>;
  /** Correspondance d'intents (`objet-action`) → chemin du Shell, gouvernée par l'opérateur. `null` : intent inconnu (`NOT_FOUND`). */
  intents?: (slug: string, params: Record<string, unknown>) => string | null | Promise<string | null>;
  /** Où écrire les diagnostics de poignée de main (défaut : `console`). */
  logger?: Pick<Console, 'warn'>;
  /**
   * L'app signale une page introuvable (`navigation.notFound`) : le Shell affiche SA page 404 à la place de l'app.
   * `path` est le chemin de l'app, normalisé et débarrassé des paramètres sensibles (`null` : la page courante de l'app).
   */
  onNotFound?: (info: { path: string | null }) => void;
  limits?: Partial<Limits>;
  hostVersion?: string;
  window?: Window;
  onConnect?(granted: CapabilityGranted[], denied: CapabilityDenied[]): void;
  onClose?(reason: string): void;
}

export interface EmbedHost {
  readonly iframe: HTMLIFrameElement;
  readonly connection: HostConnection;
  mount(container: Element): void;
  /** L'app accepte-t-elle qu'on la quitte ? `true` si non connectée, sans réponse, ou en cas d'erreur (on ne piège jamais l'utilisateur). */
  canLeave(timeoutMs?: number): Promise<boolean>;
  /**
   * Fermeture ordonnée : laisse à l'app `lifecycle.closing` (≤ `timeoutMs`, défaut 2 s) pour nettoyer, puis détruit l'hôte.
   * Au mieux — une app muette ou plus ancienne n'empêche jamais la fermeture. `destroy()` reste la fermeture immédiate.
   */
  close(timeoutMs?: number): Promise<void>;
  destroy(): void;
}

/** Socle d'isolation appliqué à toute app embarquée ; les droits négociés (`iframe`) ne peuvent que l'étendre. */
const BASE_SANDBOX = ['allow-scripts', 'allow-same-origin', 'allow-forms', 'allow-popups'];

/**
 * Hôte d'une app embarquée : iframe sécurisée, poignée de main v2 (`HostConnection`), navigation partagée,
 * événements de cycle de vie. Une seule voie : le protocole 2 (SDK `esm-embed-client`).
 * Sécurité : messages acceptés seulement de l'iframe elle-même ET de l'origine autorisée ; envoi toujours avec une origine explicite.
 */
export function createEmbedHost(opts: EmbedHostOptions): EmbedHost {
  const win: Window = opts.window ?? window;
  const doc = win.document;
  const nav = opts.navigation && (opts.navigation.mode ?? 'history') !== 'none' ? { ...opts.navigation, mode: opts.navigation.mode ?? ('history' as const) } : undefined;
  const spaBase = (): string => (win as any).getEgenSpaBase?.() ?? '/';
  const currentCorePath = (): string | null => {
    if (!nav) return null;
    const sub = coreSubpath(win.location.pathname, spaBase(), nav.route);
    return sub === null ? null : stripSensitive(sub + win.location.search + win.location.hash, nav.sensitiveParams);
  };
  let lastCorePath = currentCorePath() ?? '/';
  const initialAppPath = nav ? (toAppPath(lastCorePath, nav) ?? '/') : '/';
  const src = nav ? buildEmbedSrc(opts.src, initialAppPath, nav.mode) : opts.src;
  const origin = opts.allowedOrigin ?? new URL(src, win.location.href).origin;
  if (origin === '*' || origin === 'null') throw new Error('allowedOrigin invalide : une origine explicite est requise.');
  const rights = sanitizeIframeRights(opts.iframe);
  const sandbox = [...new Set([...BASE_SANDBOX, ...rights.sandbox])].join(' ');
  if (origin === win.location.origin && /allow-scripts/.test(sandbox) && /allow-same-origin/.test(sandbox)) {
    console.warn(`[egen] ${opts.moduleName} : application embarquée de même origine que le Shell avec « allow-scripts allow-same-origin » : le bac à sable est sans effet. Héberger l'application sur une autre origine (sous-domaine).`);
  }

  const iframe = doc.createElement('iframe');
  iframe.src = src;
  iframe.title = opts.title ?? opts.moduleName;
  iframe.setAttribute('sandbox', sandbox);
  if (rights.allow.length) iframe.setAttribute('allow', rights.allow.join('; '));
  iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  iframe.setAttribute('data-egen-fill', '');
  iframe.style.cssText = `width:100%;border:0;display:block;min-height:${opts.minHeight ?? 400}px`;

  const channel = createBus();
  const allowLocation = createRateLimiter();
  const stop: Unsub[] = [];
  let seq = 0;

  const postRaw = (message: unknown, transfer?: Transferable[]) => iframe.contentWindow?.postMessage(message, origin, transfer);

  /** Page courante annoncée par l'app → URL du Core. */
  const reportLocation = (path: unknown, o?: { replace?: boolean; title?: string }) => {
    if (!nav || !allowLocation()) return;
    if (typeof o?.title === 'string') {
      iframe.title = o.title.slice(0, 200);
      nav.onTitle?.(iframe.title);
    }
    const corePath = toCorePath(path, nav);
    if (!corePath || corePath === lastCorePath) return;
    lastCorePath = corePath;
    win.history[o?.replace ? 'replaceState' : 'pushState'](win.history.state, '', buildCoreUrl(spaBase(), nav.route, corePath));
  };

  /** `navigate` / `intent` : résolution du chemin, existence, garde de sortie, puis exécution. */
  const performNavigate = async (to: string, options?: NavigateOptions): Promise<NavigationResult> => {
    let target = to;
    if (options?.relativeTo === 'app') {
      const corePath = nav ? toCorePath(to, nav) : null;
      if (!nav || !corePath) return { status: 'blocked', reason: 'forbidden-by-shell' };
      target = '/' + buildCoreUrl(spaBase(), nav.route, corePath).slice(spaBase().length).replace(/^\//, '');
    }
    if (normalizeAppPath(target) === null) return { status: 'blocked', reason: 'forbidden-by-shell' };
    const href = options && (options.query || options.hash) ? buildInternalHref(target, { query: options.query, hash: options.hash }) : target;
    const pathOnly = href.split(/[?#]/, 1)[0]!;
    if (opts.routeExists && !(await opts.routeExists(pathOnly))) throw new EmbedError('NOT_FOUND', `Route inconnue : ${pathOnly}`);
    if (options?.target === 'newTab') {
      win.open(spaBase() + href.replace(/^\//, ''), '_blank', 'noopener,noreferrer');
      return { status: 'done', path: href };
    }
    const staying = options?.relativeTo === 'app' || (!!nav && coreSubpath(spaBase() + pathOnly.replace(/^\//, ''), spaBase(), nav.route) !== null);
    if (!staying && !(await api.canLeave())) return { status: 'blocked', reason: 'dirty-declined' };
    const go =
      opts.onNavigate ??
      ((t: string, o?: NavigateOptions) => {
        if (o?.replace) {
          win.history.replaceState(win.history.state, '', spaBase() + t.replace(/^\//, ''));
          win.dispatchEvent(new PopStateEvent('popstate'));
        } else (win as any).singleSpaNavigate?.(spaBase() + t.replace(/^\//, ''));
      });
    if (options?.replace) go(href, options);
    else go(href);
    return { status: 'done', path: href };
  };

  const controls: HostControls = {
    locales: { supported: opts.locales, default: opts.defaultLocale },
    channel,
    report: (path, o) => reportLocation(path, o),
    navigate: (to, options) => performNavigate(to, options),
    ...(nav
      ? {
          current: (): RouteInfo => {
            const u = new URL(toAppPath(lastCorePath, nav) ?? '/', 'http://app.invalid');
            return { path: u.pathname, query: Object.fromEntries(u.searchParams), hash: u.hash, app: opts.moduleName, title: iframe.title };
          },
        }
      : {}),
    ...(opts.routeExists ? { exists: async (path: string) => !!(await opts.routeExists!(path)) } : {}),
    back: () => void win.history.back(),
    canGoBack: () => win.history.length > 1,
    ...(opts.intents
      ? {
          intent: async (slug: string, params?: Record<string, unknown>, options?: NavigateOptions): Promise<NavigationResult> => {
            const target = await opts.intents!(slug, params ?? {});
            if (target === null || normalizeAppPath(target) === null) throw new EmbedError('NOT_FOUND', `Intent inconnu : ${slug}`);
            return performNavigate(target, options);
          },
        }
      : {}),
    notFound: (path) => {
      if (!opts.onNotFound || !allowLocation()) return;
      const normalized = path === undefined ? null : normalizeAppPath(path);
      if (path !== undefined && normalized === null) return;
      opts.onNotFound({ path: normalized === null ? null : stripSensitive(normalized, nav?.sensitiveParams) });
    },
    setTitle: (t) => void (iframe.title = String(t).slice(0, 200)),
    resize: (h) => {
      if (Number.isFinite(h) && h >= 0) iframe.style.height = `${Math.min(Math.ceil(h), 100_000)}px`;
    },
  };

  const connection = new HostConnection({
    moduleName: opts.moduleName,
    grants: opts.grants,
    providers: opts.providers,
    controls,
    post: postRaw,
    limits: opts.limits,
    hostVersion: opts.hostVersion,
    onConnect: opts.onConnect,
    onClose: opts.onClose,
  });

  // Diagnostics : sans eux, un nom de module ou une origine qui ne correspond pas à la déclaration verrouillée côté Core
  // fait échouer la poignée de main EN SILENCE (l'app attend 5 s puis se replie en mode autonome, sans la moindre trace).
  const logger = opts.logger ?? console;
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string) => {
    if (warned.has(key)) return;
    warned.add(key);
    logger.warn(message);
  };

  const onMessage = (event: MessageEvent) => {
    if (event.source !== iframe.contentWindow) return; // une autre fenêtre : ignorée sans bruit
    const envelope = parseEnvelope(event.data);
    if (event.origin !== origin) {
      if (envelope?.egen === EGEN_EMBED_PROTOCOL) {
        warnOnce(
          `origin:${event.origin}`,
          `[egen-embed] « ${opts.moduleName} » : message ignoré, l'iframe parle depuis ${event.origin} alors que le Core attend ${origin}. ` +
            `Ouvrir l'app par l'URL déclarée (« url » de l'entrée embed / de egen-config.json) ou corriger cette URL.`
        );
      }
      return;
    }
    const handled = connection.handle(event.data);
    if (!handled && envelope?.egen === EGEN_EMBED_PROTOCOL && envelope.moduleName !== opts.moduleName) {
      warnOnce(
        `name:${envelope.moduleName}`,
        `[egen-embed] message ignoré : l'app s'annonce « ${envelope.moduleName} » mais le Core attend « ${opts.moduleName} ». ` +
          `La déclaration verrouillée côté Core est périmée, ou l'app utilise un autre nom que celui de son egen-config.json : ` +
          `relancer « yarn external:sync » après tout changement de déclaration.`
      );
    }
  };

  const api: EmbedHost = {
    iframe,
    connection,
    mount(container) {
      win.addEventListener('message', onMessage as EventListener);
      stop.push(() => win.removeEventListener('message', onMessage as EventListener));

      const onLoad = () => connection.frameLoaded();
      iframe.addEventListener('load', onLoad);
      stop.push(() => iframe.removeEventListener('load', onLoad));

      if (nav) {
        const onCoreLocation = () => {
          const cur = currentCorePath();
          if (cur === null || cur === lastCorePath) return;
          lastCorePath = cur;
          const appPath = toAppPath(cur, nav);
          if (!appPath) return;
          if (connection.connected) channel.emit('goto', { path: appPath, seq: ++seq });
          else iframe.src = buildEmbedSrc(opts.src, appPath, nav.mode);
        };
        win.addEventListener('single-spa:routing-event', onCoreLocation);
        win.addEventListener('popstate', onCoreLocation);
        stop.push(() => {
          win.removeEventListener('single-spa:routing-event', onCoreLocation);
          win.removeEventListener('popstate', onCoreLocation);
        });
      }

      const onVisibility = () => channel.emit('visibility', !doc.hidden);
      const onFocus = () => channel.emit('focus', true);
      const onBlur = () => channel.emit('focus', false);
      doc.addEventListener('visibilitychange', onVisibility);
      win.addEventListener('focus', onFocus);
      win.addEventListener('blur', onBlur);
      stop.push(() => {
        doc.removeEventListener('visibilitychange', onVisibility);
        win.removeEventListener('focus', onFocus);
        win.removeEventListener('blur', onBlur);
      });

      container.appendChild(iframe);

      // SSO silencieux : une iframe cachée parcourt la chaîne OIDC de l'app (prompt=none côté
      // fournisseur). Au `load`, la session éventuelle est posée → on recharge l'app UNE fois.
      // Sans session, l'utilisateur retombe sur la page de login habituelle — aucun jeton ne
      // transite par le Core (règle d'or : l'identité vient de Keycloak, jamais du Shell).
      if (opts.silentSso) {
        let silentUrl: string | undefined;
        try {
          const u = new URL(opts.silentSso, src);
          if (u.origin === origin) silentUrl = u.href;
        } catch {
          /* chemin invalide : ignoré */
        }
        if (silentUrl) {
          const probe = doc.createElement('iframe');
          probe.setAttribute('aria-hidden', 'true');
          probe.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden;';
          probe.src = silentUrl;
          // La chaîne OIDC peut traverser plusieurs documents (page relais → Keycloak →
          // callback) et `load` ne se déclenche que sur les documents rendus : la session
          // n'est pas forcément posée au premier `load`, et certaines apps la fixent en JS
          // après le document final. Chaque `load` rechargeait l'app en pleine chaîne et
          // faisait clignoter l'iframe : on attend donc le silence (1 s sans document) puis
          // on recharge trois fois — le dernier reload voit la session, les suivants
          // couvrent une session posée en JS après le document final.
          let pending: ReturnType<typeof setTimeout>[] = [];
          const arm = (fn: () => void, ms: number) => {
            const t = setTimeout(() => {
              pending = pending.filter((p) => p !== t);
              fn();
            }, ms);
            pending.push(t);
          };
          const disarm = () => {
            for (const t of pending) clearTimeout(t);
            pending = [];
          };
          const timer = setTimeout(() => {
            disarm();
            probe.remove();
          }, 30_000);
          probe.addEventListener('load', () => {
            disarm();
            arm(() => {
              iframe.src = src;
              arm(() => void (iframe.src = src), 700);
              arm(() => void (iframe.src = src), 1_400);
            }, 1_000);
          });
          doc.body.appendChild(probe);
          stop.push(() => {
            clearTimeout(timer);
            disarm();
            probe.remove();
          });
        }
      }
    },
    async canLeave(timeoutMs = 1500) {
      if (!connection.connected) return true;
      try {
        const r = await Promise.race([connection.callApp<boolean>('lifecycle', 'canLeave'), new Promise<undefined>((res) => setTimeout(res, timeoutMs))]);
        return r === undefined ? true : !!r;
      } catch {
        return true;
      }
    },
    async close(timeoutMs = 2000) {
      if (connection.connected) {
        try {
          await Promise.race([connection.callApp('lifecycle', 'closing'), new Promise<void>((res) => setTimeout(res, timeoutMs))]);
        } catch {
          /* app plus ancienne (UNKNOWN_METHOD), déjà fermée, en erreur : la fermeture continue */
        }
      }
      api.destroy();
    },
    destroy() {
      while (stop.length) stop.pop()!();
      connection.destroy();
      iframe.remove();
    },
  };
  return api;
}
