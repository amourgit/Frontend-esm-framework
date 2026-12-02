import { EmbedError, buildFallbackChain, buildInternalHref, validateCall, type CapabilityId, type EnvironmentInfo, type NavigateOptions, type PublishOptions } from '@egen-civitas/esm-embed-protocol';
import type { RpcLike } from '@egen-civitas/esm-embed-client';

type Json = Record<string, unknown>;

/** Comportement de l'app HORS Shell (mode `standalone`) : la même application fonctionne sans EGEN (cahier §1). */
export interface StandaloneOptions {
  /** Nom du module : `meta.source` des événements publiés localement (défaut : `standalone`). Renseigné par `connect()`. */
  moduleName?: string;
  tenantId?: string | null;
  locale?: string;
  /** Langues gérées par l'app (`locales` du manifeste) : restreignent `locale.fallbackChain`. */
  locales?: string[];
  /** Environnement servi par `config.environment()` (clés fermées). Absent : indisponible. */
  environment?: EnvironmentInfo;
  /** Configuration publique servie par `config.get()`. */
  config?: Json;
  /** Drapeaux de fonctionnalité locaux. */
  flags?: Record<string, boolean>;
  /** Remplace `window.confirm` pour `dialogs.confirm`. */
  confirm?: (d: { title: string; message: string; danger?: boolean }) => boolean | Promise<boolean>;
  /** Remplace `window.alert` pour `dialogs.alert`. */
  alert?: (d: { title: string; message: string }) => void | Promise<void>;
  /** Reçoit `telemetry.log` / `telemetry.metric` (défaut : ignorés). */
  onTelemetry?: (kind: 'log' | 'metric' | 'error' | 'trace' | 'health', data: unknown[]) => void;
  /** Injectables pour les tests / hors navigateur. */
  window?: Pick<Window, 'history' | 'document'> & { navigator?: { language?: string }; location?: Pick<Location, 'pathname' | 'search' | 'hash'>; open?: Window['open'] };
  /** Table des routes locale (`navigation.exists`, `NOT_FOUND`). Absente : `exists` indisponible. */
  routeExists?: (path: string) => boolean | Promise<boolean>;
  /** Intents `objet-action` → chemin local (`null` : inconnu). Absent : `intent` indisponible. */
  intents?: (slug: string, params: Record<string, unknown>) => string | null | Promise<string | null>;
}

type Handler = (args: unknown[]) => unknown | Promise<unknown>;

/**
 * Runtime local qui sert les capacités du catalogue sans Shell. Il respecte la validation d'arguments du protocole
 * (mêmes `INVALID_ARGS` qu'avec un hôte) ; ce qui n'a pas de sens hors Shell est refusé avec `UNSUPPORTED_IN_MODE`.
 */
export function createStandaloneRuntime(opts: StandaloneOptions = {}): RpcLike {
  const win = opts.window ?? (typeof window !== 'undefined' ? (window as unknown as NonNullable<StandaloneOptions['window']>) : undefined);
  const listeners = new Map<string, Set<(v: unknown) => void>>();
  let closed = false;
  let seq = 0;
  let locale = opts.locale ?? win?.navigator?.language ?? 'fr';
  let evtSeq = 0;
  let toastSeq = 0;
  // Visibilité locale (spec §6.2 : `document.visibilitychange` en mode autonome).
  const doc = win?.document as (Document & { hidden?: boolean }) | undefined;
  const onVisibility = () => emit('lifecycle', 'visibility', !doc?.hidden);
  doc?.addEventListener?.('visibilitychange', onVisibility);
  const emit = (cap: string, ev: string, v: unknown) => listeners.get(`${cap}:${ev}`)?.forEach((cb) => cb(v));
  const unsupported = (what: string) => new EmbedError('UNSUPPORTED_IN_MODE', `${what} : indisponible hors du Shell EGEN (mode autonome)`);

  const navigateLocal = async (to: string, o?: NavigateOptions) => {
    const href = o && (o.query || o.hash) ? buildInternalHref(to, { query: o.query, hash: o.hash }) : to;
    const pathOnly = href.split(/[?#]/, 1)[0]!;
    if (opts.routeExists && !(await opts.routeExists(pathOnly))) throw new EmbedError('NOT_FOUND', `Route inconnue : ${pathOnly}`);
    if (o?.target === 'newTab') win?.open?.(href, '_blank', 'noopener,noreferrer');
    else {
      if (o?.replace) win?.history.replaceState(null, '', href);
      else win?.history.pushState(null, '', href);
      emit('navigation', 'goto', { path: href, seq: ++seq });
    }
    return { status: 'done' as const, path: href };
  };

  const handlers: Record<string, Record<string, Handler>> = {
    tenant: { get: () => ({ id: opts.tenantId ?? null }) },
    locale: {
      get: () => locale,
      // Hors Shell, l'app est sa propre source de langue : la demande est acceptée et notifiée localement.
      set: ([tag]) => {
        locale = tag as string;
        emit('locale', 'change', locale);
      },
      fallbackChain: () => buildFallbackChain(locale, { supported: opts.locales }),
    },
    config: {
      get: () => ({ ...(opts.config ?? {}) }),
      environment: () => {
        if (!opts.environment) throw unsupported('config.environment');
        return { name: opts.environment.name, appBaseUrl: opts.environment.appBaseUrl };
      },
    },
    flags: { isEnabled: ([name]) => !!opts.flags?.[name as string] },
    telemetry: {
      log: (a) => void opts.onTelemetry?.('log', a),
      metric: (a) => void opts.onTelemetry?.('metric', a),
      error: (a) => void opts.onTelemetry?.('error', a),
      trace: (a) => void opts.onTelemetry?.('trace', a),
      health: (a) => void opts.onTelemetry?.('health', a),
    },
    lifecycle: { ready: () => undefined },
    extensions: { list: () => [] },
    events: {
      publish: ([topic, payload, o]) => {
        const options = o as PublishOptions | undefined;
        // Hors Shell il n'y a qu'une app : un événement ciblé vers un autre module (ou `shell`) n'a pas de destinataire.
        if (options?.to !== undefined && options.to !== opts.moduleName) return;
        const meta = {
          id: `evt-${Date.now().toString(36)}-${(++evtSeq).toString(36)}`,
          source: opts.moduleName ?? 'standalone',
          ts: Date.now(),
          ...(options?.v !== undefined ? { v: options.v } : {}),
          ...(options?.correlationId !== undefined ? { correlationId: options.correlationId } : {}),
        };
        emit('events', topic as string, payload);
        emit('events', `@${topic as string}`, { topic, payload, meta });
      },
    },
    // Hors Shell, personne n'affiche le toast : `displayed:false` (l'app l'affiche via `notify(toast, local)`) ; `closed` vaut « api ».
    notifications: { show: ([n]) => ({ displayed: false, id: ((n as Json).id as string | undefined) ?? `n-${++toastSeq}`, reason: 'api' }), dismiss: () => undefined },
    dialogs: {
      confirm: async ([d]) => {
        if (opts.confirm) return !!(await opts.confirm(d as never));
        const g = globalThis as { confirm?: (m: string) => boolean };
        if (typeof g.confirm === 'function') return g.confirm(String((d as Json).message));
        throw unsupported('dialogs.confirm');
      },
      alert: async ([d]) => {
        if (opts.alert) return void (await opts.alert(d as never));
        const g = globalThis as { alert?: (m: string) => void };
        if (typeof g.alert === 'function') return void g.alert(String((d as Json).message));
        throw unsupported('dialogs.alert');
      },
    },
    navigation: {
      report: ([path, o]) => {
        const replace = !!(o as Json | undefined)?.replace;
        const title = (o as Json | undefined)?.title as string | undefined;
        if (win) (replace ? win.history.replaceState : win.history.pushState).call(win.history, null, '', path as string);
        if (title && win) win.document.title = title;
      },
      navigate: ([to, o]) => navigateLocal(to as string, o as NavigateOptions | undefined),
      current: () => {
        const l = win?.location;
        const u = new URL(`${l?.pathname ?? '/'}${l?.search ?? ''}${l?.hash ?? ''}`, 'http://app.invalid');
        return { path: u.pathname, query: Object.fromEntries(u.searchParams), hash: u.hash, title: win?.document.title };
      },
      exists: async ([path]) => {
        if (!opts.routeExists) throw unsupported('navigation.exists');
        return !!(await opts.routeExists(path as string));
      },
      back: () => void win?.history.back(),
      canGoBack: () => (win?.history.length ?? 0) > 1,
      intent: async ([slug, params, o]) => {
        if (!opts.intents) throw unsupported('navigation.intent');
        const target = await opts.intents(slug as string, (params as Json | undefined) ?? {});
        if (target === null) throw new EmbedError('NOT_FOUND', `Intent inconnu : ${slug}`);
        return navigateLocal(target, o as NavigateOptions | undefined);
      },
      notFound: () => undefined,
      setTitle: ([t]) => {
        if (win) win.document.title = t as string;
      },
      resize: () => undefined,
    },
  };

  return {
    get closed() {
      return closed;
    },
    async call<T>(cap: string, method: string, args: unknown[] = []): Promise<T> {
      if (closed) throw new EmbedError('CLOSED', 'Connexion fermée');
      const invalid = validateCall(cap, method, args);
      if (invalid) throw new EmbedError('INVALID_ARGS', invalid);
      const h = handlers[cap]?.[method];
      if (!h) throw unsupported(`${cap}.${method}`);
      return (await h(args)) as T;
    },
    async subscribe(cap: string, ev: string, cb: (v: unknown) => void) {
      if (closed) throw new EmbedError('CLOSED', 'Connexion fermée');
      const key = `${cap}:${ev}`;
      let set = listeners.get(key);
      if (!set) listeners.set(key, (set = new Set()));
      set.add(cb);
      return () => void set!.delete(cb);
    },
    close() {
      doc?.removeEventListener?.('visibilitychange', onVisibility);
      closed = true;
      listeners.clear();
    },
  };
}

/** Capacités servies localement en mode autonome. */
export const STANDALONE_CAPABILITIES: readonly CapabilityId[] = ['tenant', 'locale', 'config', 'flags', 'telemetry', 'lifecycle', 'extensions', 'events', 'notifications', 'dialogs', 'navigation'];
