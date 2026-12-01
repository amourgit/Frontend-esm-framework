import { EmbedError, validateCall, type CapabilityId } from '@egen-civitas/esm-embed-protocol';
import type { RpcLike } from '@egen-civitas/esm-embed-client';

type Json = Record<string, unknown>;

/** Comportement de l'app HORS Shell (mode `standalone`) : la même application fonctionne sans EGEN (cahier §1). */
export interface StandaloneOptions {
  tenantId?: string | null;
  locale?: string;
  /** Configuration publique servie par `config.get()`. */
  config?: Json;
  /** Drapeaux de fonctionnalité locaux. */
  flags?: Record<string, boolean>;
  /** Remplace `window.confirm` pour `dialogs.confirm`. */
  confirm?: (d: { title: string; message: string; danger?: boolean }) => boolean | Promise<boolean>;
  /** Reçoit `telemetry.log` / `telemetry.metric` (défaut : ignorés). */
  onTelemetry?: (kind: 'log' | 'metric', data: unknown[]) => void;
  /** Injectables pour les tests / hors navigateur. */
  window?: Pick<Window, 'history' | 'document'> & { navigator?: { language?: string } };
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
  const emit = (cap: string, ev: string, v: unknown) => listeners.get(`${cap}:${ev}`)?.forEach((cb) => cb(v));
  const unsupported = (what: string) => new EmbedError('UNSUPPORTED_IN_MODE', `${what} : indisponible hors du Shell EGEN (mode autonome)`);

  const handlers: Record<string, Record<string, Handler>> = {
    tenant: { get: () => ({ id: opts.tenantId ?? null }) },
    locale: { get: () => opts.locale ?? win?.navigator?.language ?? 'fr' },
    config: { get: () => ({ ...(opts.config ?? {}) }) },
    flags: { isEnabled: ([name]) => !!opts.flags?.[name as string] },
    telemetry: {
      log: (a) => void opts.onTelemetry?.('log', a),
      metric: (a) => void opts.onTelemetry?.('metric', a),
    },
    lifecycle: { ready: () => undefined },
    extensions: { list: () => [] },
    events: { publish: ([topic, payload]) => void emit('events', topic as string, payload) },
    notifications: { show: () => ({ displayed: false }) },
    dialogs: {
      confirm: async ([d]) => {
        if (opts.confirm) return !!(await opts.confirm(d as never));
        const g = globalThis as { confirm?: (m: string) => boolean };
        if (typeof g.confirm === 'function') return g.confirm(String((d as Json).message));
        throw unsupported('dialogs.confirm');
      },
    },
    navigation: {
      report: ([path, o]) => {
        const replace = !!(o as Json | undefined)?.replace;
        const title = (o as Json | undefined)?.title as string | undefined;
        if (win) (replace ? win.history.replaceState : win.history.pushState).call(win.history, null, '', path as string);
        if (title && win) win.document.title = title;
      },
      navigate: ([to]) => {
        win?.history.pushState(null, '', to as string);
        emit('navigation', 'goto', { path: to, seq: ++seq });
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
      closed = true;
      listeners.clear();
    },
  };
}

/** Capacités servies localement en mode autonome. */
export const STANDALONE_CAPABILITIES: readonly CapabilityId[] = ['tenant', 'locale', 'config', 'flags', 'telemetry', 'lifecycle', 'extensions', 'events', 'notifications', 'dialogs', 'navigation'];
