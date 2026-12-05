import { effectiveGrants, effectiveIframe, EmbedError, type ApprovedGrants, type CapabilityId, type EffectiveIframeRights, type GrantConfig, type IframeRights } from '@egen-civitas/esm-embed-protocol';
import type { ConnectOptions } from '@egen-civitas/esm-embed-client';
import { createBus, HostConnection, type ExtensionInfo, type HostProviders } from '@egen-civitas/esm-embed-host';

export interface TestHostOptions {
  moduleName?: string;
  /** Origine simulée du Shell (à mettre dans `hostOrigins` de l'app). */
  origin?: string;
  /** Capacités demandées par le manifeste de l'app (défaut : aucune demande explicite = l'opérateur définit seul). */
  manifestCapabilities?: Partial<Record<CapabilityId, GrantConfig>>;
  /** Droits d'iframe demandés par l'app (`iframe` de `egen-config.json`). */
  manifestIframe?: IframeRights;
  /** Plafond fixé par l'opérateur (défaut : rien d'approuvé hors capacités « par défaut » ; `iframe` : plafond des droits d'iframe). */
  approved?: ApprovedGrants;
  tenant?: { id: string | null };
  locale?: string;
  config?: Record<string, unknown>;
  flags?: Record<string, boolean>;
  /** Extensions attachées à chaque slot (`{ 'topbar-nav-slot': [...] }`). */
  extensions?: Record<string, ExtensionInfo[]>;
  confirm?: boolean | ((d: { title: string; message: string; danger?: boolean }) => boolean);
  /**
   * Fournisseurs du Shell qui remplacent ceux du simulateur (par capacité), y compris les facultatifs que le simulateur ne sert pas
   * (`environment`, `locale.set`, `dialogs.alert`, `routeExists`, `intents`…). Les facultatifs doivent être fournis AVANT la connexion :
   * la table des capacités est construite à la poignée de main.
   */
  providers?: Partial<HostProviders>;
  /**
   * Table d'intents du Shell simulé : `objet-action` → chemin du Shell, ou `null` (intent inconnu : `NOT_FOUND`).
   * Absente : `navigation.intent` n'est pas servie (`UNKNOWN_METHOD`), comme sur un Shell sans table d'intents.
   */
  intents?: (slug: string, params: Record<string, unknown>) => string | null | Promise<string | null>;
}

export interface CallRecord {
  cap: string;
  method: string;
  args: unknown[];
}

export interface TestHost {
  /** À passer à `connectToEgen({ ...host.connectOptions, capabilities: [...] })`. */
  connectOptions: Pick<ConnectOptions, 'moduleName' | 'hostOrigins' | 'window' | 'host' | 'timeoutMs'>;
  connection: HostConnection;
  /** Fournisseurs vivants du Shell : `Object.assign(host.providers, …)` remplace le comportement d'une capacité déjà servie, à chaud. */
  providers: HostProviders;
  /** Droits d'iframe que le Core appliquerait (`demande ∩ plafond`) : de quoi vérifier ce que l'app obtient réellement. */
  iframe: EffectiveIframeRights;
  /** Journal des services du Core sollicités par l'app. */
  calls: CallRecord[];
  notifications: Array<{ id?: string; kind: string; title: string; subtitle?: string }>;
  published: Array<{ topic: string; payload: unknown; from: string }>;
  /** Pousse un changement vers l'app (comme le ferait le Core). */
  emit: {
    tenant(v: { id: string | null }): void;
    locale(v: string): void;
    extensions(slot: string, list: ExtensionInfo[]): void;
    config(v: Record<string, unknown>): void;
    event(topic: string, payload?: unknown): void;
    goto(path: string): void;
    visibility(visible: boolean): void;
  };
  /** Coupe la liaison côté Shell (comme un Shell qui disparaît) : les appels suivants de l'app sont rejetés. */
  hostDown(): void;
  destroy(): void;
}

function watchable<T>(initial: T) {
  let value = initial;
  const subs = new Set<(v: T) => void>();
  return {
    get: () => value,
    subscribe: (cb: (v: T) => void) => (subs.add(cb), () => void subs.delete(cb)),
    set: (v: T) => {
      value = v;
      subs.forEach((s) => s(v));
    },
  };
}

/**
 * Hôte EGEN de test, en mémoire : un vrai `HostConnection` (mêmes grants, mêmes refus, même dispatch fermé que le Core)
 * relié à votre app par de fausses fenêtres et un vrai `MessageChannel`. Aucun navigateur, aucun Core.
 *
 * ```ts
 * const sim = createTestHost({ locale: 'fr', tenant: { id: 'acme' } });
 * const egen = await connectToEgen({ ...sim.connectOptions, capabilities: ['locale', 'tenant'] });
 * ```
 */
export function createTestHost(o: TestHostOptions = {}): TestHost {
  const moduleName = o.moduleName ?? '@acme/esm-test-app';
  const origin = o.origin ?? 'https://shell.test';
  const calls: CallRecord[] = [];
  const notifications: TestHost['notifications'] = [];
  const published: TestHost['published'] = [];
  const log = (cap: string, method: string, ...args: unknown[]) => void calls.push({ cap, method, args });

  const tenant = watchable(o.tenant ?? { id: null });
  const locale = watchable(o.locale ?? 'fr');
  const extList = new Map<string, ExtensionInfo[]>(Object.entries(o.extensions ?? {}));
  const extSubs = new Map<string, Set<(l: ExtensionInfo[]) => void>>();
  const config = watchable(o.config ?? {});
  const flagSubs = new Set<() => void>();
  const eventSubs = new Map<string, Set<(p: unknown) => void>>();
  const channel = createBus();

  const wrapWatch = <T,>(cap: string, w: ReturnType<typeof watchable<T>>) => ({
    get: () => {
      log(cap, 'get');
      return w.get();
    },
    subscribe: w.subscribe,
  });

  const providers: HostProviders = {
    tenant: wrapWatch('tenant', tenant),
    locale: wrapWatch('locale', locale),
    config: wrapWatch('config', config),
    flags: {
      isEnabled: (n) => {
        log('flags', 'isEnabled', n);
        return !!o.flags?.[n];
      },
      subscribe: (cb) => (flagSubs.add(cb), () => void flagSubs.delete(cb)),
    },
    extensions: {
      list: (slot) => {
        log('extensions', 'list', slot);
        return extList.get(slot) ?? [];
      },
      subscribe: (slot, cb) => {
        let set = extSubs.get(slot);
        if (!set) extSubs.set(slot, (set = new Set()));
        set.add(cb);
        return () => void set!.delete(cb);
      },
    },
    events: {
      publish: (topic, payload, ctx) => {
        log('events', 'publish', topic, payload);
        published.push({ topic, payload, from: ctx.moduleName });
      },
      subscribe: (topic, cb) => {
        let set = eventSubs.get(topic);
        if (!set) eventSubs.set(topic, (set = new Set()));
        set.add(cb);
        return () => void set!.delete(cb);
      },
    },
    notifications: {
      show: (n) => {
        log('notifications', 'show', n);
        // même dédoublonnage que le Core : un `id` déjà affiché n'est pas réaffiché
        if (n.id && notifications.some((x) => x.id === n.id)) return false;
        notifications.push(n);
        return true;
      },
    },
    dialogs: {
      confirm: (d) => {
        log('dialogs', 'confirm', d);
        return typeof o.confirm === 'function' ? o.confirm(d) : (o.confirm ?? true);
      },
    },
    telemetry: { log: (l, m, c) => log('telemetry', 'log', l, m, c), metric: (n, v, t) => log('telemetry', 'metric', n, v, t) },
  };

  if (o.providers) Object.assign(providers, o.providers);

  const appWindow = new EventTarget();
  const hostWindow: { postMessage(message: unknown, targetOrigin: string): void } = {
    postMessage: (message) => void queueMicrotask(() => connection.handle(message)),
  };
  const connection: HostConnection = new HostConnection({
    moduleName,
    grants: effectiveGrants(o.manifestCapabilities, o.approved ?? {}),
    providers,
    controls: {
      channel,
      report: (p) => log('navigation', 'report', p),
      navigate: (t) => log('navigation', 'navigate', t),
      ...(o.intents
        ? {
            intent: async (slug: string, params?: Record<string, unknown>) => {
              log('navigation', 'intent', { slug, params: params ?? {} });
              const target = await o.intents!(slug, params ?? {});
              if (target === null) throw new EmbedError('NOT_FOUND', `Intent inconnu : ${slug}`);
              log('navigation', 'navigate', target);
              return { status: 'done' as const, path: target };
            },
          }
        : {}),
      notFound: (p) => log('navigation', 'notFound', p ?? null),
      setTitle: (t) => log('navigation', 'setTitle', t),
      resize: (h) => log('navigation', 'resize', h),
      onReady: () => log('lifecycle', 'ready'),
    },
    limits: { pingIntervalMs: 0 },
    post: (message, transfer) => {
      const ev: any = new Event('message');
      ev.data = message;
      ev.origin = origin;
      ev.source = hostWindow;
      ev.ports = transfer ?? [];
      queueMicrotask(() => appWindow.dispatchEvent(ev));
    },
  });

  return {
    connectOptions: { moduleName, hostOrigins: [origin], window: appWindow as any, host: hostWindow as any, timeoutMs: 500 },
    connection,
    providers,
    iframe: effectiveIframe(o.manifestIframe, o.approved?.iframe),
    calls,
    notifications,
    published,
    emit: {
      tenant: (v) => tenant.set(v),
      locale: (v) => locale.set(v),
      extensions: (slot, list) => {
        extList.set(slot, list);
        extSubs.get(slot)?.forEach((cb) => cb(list));
      },
      config: (v) => config.set(v),
      event: (topic, payload) => eventSubs.get(topic)?.forEach((cb) => cb(payload)),
      goto: (path) => channel.emit('goto', { path, seq: Date.now() }),
      visibility: (v) => channel.emit('visibility', v),
    },
    hostDown: () => connection.reset(),
    destroy: () => connection.destroy(),
  };
}
