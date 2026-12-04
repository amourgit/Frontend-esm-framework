import {
  TELEMETRY_LIMITS,
  buildFallbackChain,
  capContext,
  telemetryPolicy,
  truncateText,
  CAPABILITIES,
  createSlidingLimiter,
  notificationPolicy,
  EmbedError,
  slotAllowed,
  topicAllowed,
  type CapabilityGranted,
  type CapabilityId,
  type GrantConfig,
  type HandlerTable,
  type EnvironmentInfo,
  type AuditOutcome,
  type NavigateOptions,
  type NotificationCloseReason,
  type PublishOptions,
  type NavigationResult,
  type RouteInfo,
  type SubscribeHandler,
} from '@egen-civitas/esm-embed-protocol';
import type { Bus } from './bus.js';
import type { CallerContext, HostProviders, NotificationShown } from './providers.js';

/** Actions du Shell pilotées par les capacités `navigation` et `lifecycle`. */
export interface HostControls {
  report?(path: string, opts?: { replace?: boolean; title?: string }): void;
  /** Navigation demandée par l'app. Sans résultat renvoyé, l'hôte répond `{ status: 'done' }`. */
  navigate?(to: string, options?: NavigateOptions): NavigationResult | void | Promise<NavigationResult | void>;
  /** Lecture/gardes de navigation (B4) : servies seulement si fournies ; sinon `UNKNOWN_METHOD` côté app. */
  current?(): RouteInfo | Promise<RouteInfo>;
  exists?(path: string): boolean | Promise<boolean>;
  back?(result?: unknown): void | Promise<void>;
  canGoBack?(): boolean | Promise<boolean>;
  /** Langues gérées par l'app (`manifest.locales`) et langue par défaut du Shell : alimentent `locale.fallbackChain`. */
  locales?: { supported?: string[]; default?: string };
  /** Source d'aléa de l'échantillonnage de télémétrie (défaut `Math.random`) ; injectable pour des tests déterministes. */
  random?: () => number;
  intent?(slug: string, params?: Record<string, unknown>, options?: NavigateOptions): NavigationResult | Promise<NavigationResult>;
  /** L'app signale une page introuvable (`path` : chemin de l'app, absent = page courante). */
  notFound?(path?: string): void;
  setTitle?(title: string): void;
  resize?(height: number): void;
  onReady?(): void;
  /** Événements hôte → app : `goto`, `visibility`, `focus`. */
  channel: Bus;
}

/** Capacités que l'hôte sait servir avec ces fournisseurs. `navigation`, `lifecycle` et `telemetry` sont toujours servies. */
export function availableCapabilities(p: HostProviders): Set<CapabilityId> {
  const s = new Set<CapabilityId>(['navigation', 'lifecycle', 'telemetry']);
  const map: Array<[CapabilityId, unknown]> = [
    ['tenant', p.tenant],
    ['locale', p.locale],
    ['config', p.config],
    ['flags', p.flags],
    ['events', p.events],
    ['notifications', p.notifications],
    ['dialogs', p.dialogs],
    ['extensions', p.extensions],
  ];
  for (const [id, prov] of map) if (prov) s.add(id);
  return s;
}

const list = (cfg: GrantConfig | undefined, key: string): string[] => (Array.isArray(cfg?.[key]) ? (cfg![key] as string[]) : []);

export interface TableOptions {
  moduleName: string;
  granted: CapabilityGranted[];
  providers: HostProviders;
  controls: HostControls;
}

/**
 * Construit la table de dispatch FERMÉE d'une connexion : seules les capacités accordées (et servies) y figurent,
 * chaque méthode applique son grant (sujets d'événements, slots découvrables, drapeaux).
 */
export function createCapabilityTable(o: TableOptions): { table: HandlerTable; subscribe: SubscribeHandler } {
  const { providers: p, controls: c } = o;
  const ctx: CallerContext = { moduleName: o.moduleName };
  const cfgOf = new Map(o.granted.map((g) => [g.id, g.config]));
  const table: HandlerTable = {};

  const denied = (msg: string) => new EmbedError('DENIED', msg);

  if (cfgOf.has('tenant') && p.tenant) table.tenant = { get: async () => p.tenant!.get() };
  if (cfgOf.has('locale') && p.locale) {
    const canWrite = (cfgOf.get('locale') as { write?: unknown } | undefined)?.write === true;
    table.locale = {
      get: async () => p.locale!.get(),
      fallbackChain: async () => buildFallbackChain(await p.locale!.get(), { supported: c.locales?.supported, default: c.locales?.default }),
      // `set` n'est servie que si le Core sait changer la langue ; sans `write` approuvé, la demande est refusée.
      ...(p.locale.set
        ? {
            set: async (tag: string) => {
              if (!canWrite) throw denied('Changement de langue non autorisé (grant locale : write)');
              await p.locale!.set!(tag, ctx);
            },
          }
        : {}),
    };
  }
  if (cfgOf.has('config') && p.config) {
    table.config = {
      get: async () => p.config!.get(),
      ...(p.environment
        ? {
            environment: async (): Promise<EnvironmentInfo> => {
              const e = await p.environment!();
              const ok = e && ENVIRONMENTS.includes(e.name) && typeof e.appBaseUrl === 'string' && e.appBaseUrl.length <= 500 && /^https?:\/\//.test(e.appBaseUrl);
              if (!ok) throw new EmbedError('INTERNAL', 'Environnement du Shell invalide');
              return { name: e.name, appBaseUrl: e.appBaseUrl }; // clés fermées : rien d'autre ne sort
            },
          }
        : {}),
    };
  }

  if (cfgOf.has('flags') && p.flags) {
    const names = list(cfgOf.get('flags'), 'names');
    table.flags = {
      isEnabled: async (name: string) => {
        if (!names.includes(name)) throw denied(`Drapeau non accessible : ${name}`);
        return !!(await p.flags!.isEnabled(name));
      },
    };
  }
  if (cfgOf.has('events') && p.events) {
    const pub = list(cfgOf.get('events'), 'publish');
    table.events = {
      publish: (topic: string, payload?: unknown, options?: PublishOptions) => {
        if (!topicAllowed(pub, topic)) throw denied(`Publication non autorisée sur : ${topic}`);
        if (options === undefined) p.events!.publish(topic, payload, ctx);
        else p.events!.publish(topic, payload, ctx, options);
      },
    };
  }
  if (cfgOf.has('notifications') && p.notifications) {
    // Anti-spam : une iframe ne doit pas pouvoir inonder l'interface du Core (ni imiter des messages système en rafale).
    const policy = notificationPolicy(cfgOf.get('notifications'));
    const allow = createSlidingLimiter(policy.rate.max, policy.rate.perSeconds);
    const open = new Map<string, { dismiss(): void }>(); // toasts encore ouverts de cette app, par id
    table.notifications = {
      show: async (n: any) => {
        if (!allow()) throw new EmbedError('RATE_LIMITED', 'Trop de notifications');
        // Le bouton d'un toast publie son sujet : il n'ouvre jamais un droit que l'app n'a pas (`events.publish` du grant approuvé).
        if (n.action && !topicAllowed(list(cfgOf.get('events'), 'publish'), n.action.topic)) throw denied(`Action de notification non autorisée sur : ${n.action.topic}`);
        const r = await p.notifications!.show(n, ctx);
        const shown: NotificationShown = r !== null && typeof r === 'object' ? r : {};
        const id: string = n.id ?? `n-${++toastSeq}`;
        if (r === false || shown.displayed === false) return { displayed: false, id, reason: 'deduplicated' as const };
        let settled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const finish = (reason: NotificationCloseReason) => {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          if (open.get(id) === handle) open.delete(id);
          c.channel.emit('notifications.closed', { id, reason });
        };
        const handle = { dismiss: () => (shown.dismiss?.(), finish('api')) };
        open.set(id, handle);
        if (shown.closed) shown.closed.then(finish, () => finish('api'));
        else {
          // Le Core ne dit pas quand le toast se ferme : fermeture estimée à `timeoutMs` (la promesse `closed` n'est jamais pendante).
          timer = setTimeout(() => finish('timeout'), n.timeoutMs || DEFAULT_TOAST_MS);
          (timer as { unref?: () => void }).unref?.();
        }
        return { displayed: true, id };
      },
      dismiss: (id: string) => open.get(id)?.dismiss(),
    };
  }
  if (cfgOf.has('dialogs') && p.dialogs) {
    table.dialogs = {
      confirm: async (d: any) => !!(await p.dialogs!.confirm(d, ctx)),
      ...(p.dialogs.alert ? { alert: async (d: any) => void (await p.dialogs!.alert!(d, ctx)) } : {}),
    };
  }
  if (cfgOf.has('extensions') && p.extensions) {
    const discover = list(cfgOf.get('extensions'), 'discover');
    table.extensions = {
      list: async (slot: string) => {
        if (!slotAllowed(discover, slot)) throw denied(`Slot non découvrable par le grant de l'app : ${slot}`);
        return p.extensions!.list(slot);
      },
    };
  }
  if (cfgOf.has('telemetry')) {
    const policy = telemetryPolicy(cfgOf.get('telemetry'));
    const random = c.random ?? Math.random;
    const sampled = () => policy.sampleRate >= 1 || random() < policy.sampleRate;
    /** Plafonne le contexte (8 Kio) puis laisse le Shell le masquer ; si le masquage échoue, les données sont abandonnées. */
    const clean = (data: Record<string, unknown> | undefined, kind: 'log' | 'metric' | 'error' | 'trace'): Record<string, unknown> | undefined => {
      const capped = capContext(data);
      if (!capped || !p.telemetry?.redact) return capped;
      try {
        return p.telemetry.redact(capped, kind, ctx);
      } catch {
        return undefined;
      }
    };
    table.telemetry = {
      log: (level: any, message: string, extra?: Record<string, unknown>) => {
        if (!policy.levels.includes(level)) return; // niveau non autorisé par l'opérateur : ignoré sans erreur
        if ((level === 'debug' || level === 'info') && !sampled()) return;
        p.telemetry?.log(level, truncateText(message, TELEMETRY_LIMITS.message), clean(extra, 'log'), ctx);
      },
      metric: (name: string, value: number, tags?: Record<string, unknown>) => {
        if (!sampled()) return;
        p.telemetry?.metric(name, value, clean(tags, 'metric'), ctx);
      },
      // Erreurs et santé ne sont jamais échantillonnées : on ne perd pas un signal de panne.
      error: (e: { name: string; message: string; stack?: string }, extra?: Record<string, unknown>) => {
        const err = { name: truncateText(e.name, 100), message: truncateText(e.message, TELEMETRY_LIMITS.message), ...(e.stack !== undefined ? { stack: truncateText(e.stack, TELEMETRY_LIMITS.stack) } : {}) };
        const data = clean(extra, 'error');
        if (p.telemetry?.error) p.telemetry.error(err, data, ctx);
        else p.telemetry?.log('error', `${err.name}: ${err.message}`, { errorType: err.name, ...(err.stack ? { stack: err.stack } : {}), ...(data ?? {}) }, ctx);
      },
      trace: (name: string, durationMs: number, ok: boolean, extra?: Record<string, unknown>) => {
        if (!sampled()) return;
        const data = clean(extra, 'trace');
        if (p.telemetry?.trace) p.telemetry.trace(name, durationMs, ok, data, ctx);
        else p.telemetry?.metric(`trace.${name}`, durationMs, { ok, ...(data ?? {}) }, ctx);
      },
      health: (status: 'ok' | 'degraded' | 'failing', detail?: string) => {
        const d = detail === undefined ? undefined : truncateText(detail, TELEMETRY_LIMITS.detail);
        if (p.telemetry?.health) p.telemetry.health(status, d, ctx);
        else p.telemetry?.log(status === 'ok' ? 'info' : status === 'degraded' ? 'warn' : 'error', `health: ${status}`, d === undefined ? undefined : { detail: d }, ctx);
      },
    };
  }
  if (cfgOf.has('navigation')) {
    table.navigation = {
      report: (path: string, opts?: { replace?: boolean; title?: string }) => c.report?.(path, opts),
      navigate: async (to: string, options?: NavigateOptions): Promise<NavigationResult> => (await c.navigate?.(to, options)) ?? { status: 'done', path: to },
      ...(c.current ? { current: () => c.current!() } : {}),
      ...(c.exists ? { exists: (path: string) => c.exists!(path) } : {}),
      ...(c.back ? { back: (result?: unknown) => c.back!(result) } : {}),
      ...(c.canGoBack ? { canGoBack: () => c.canGoBack!() } : {}),
      ...(c.intent ? { intent: (slug: string, params?: Record<string, unknown>, options?: NavigateOptions) => c.intent!(slug, params, options) } : {}),
      notFound: (path?: string) => c.notFound?.(path),
      setTitle: (t: string) => c.setTitle?.(t),
      resize: (h: number) => c.resize?.(h),
    };
  }
  if (cfgOf.has('lifecycle')) table.lifecycle = { ready: () => c.onReady?.() };

  const subscribe: SubscribeHandler = (cap, ev, emit) => {
    const cfg = cfgOf.get(cap as CapabilityId);
    const desc = CAPABILITIES[cap as CapabilityId];
    if (!cfg || !desc || !table[cap]) return undefined;
    if (cap === 'events') {
      // `@sujet` : abonnement « enveloppe » (EgenEvent avec meta) ; `sujet` : charge utile seule (clients historiques).
      const envelope = ev.startsWith('@');
      const topic = envelope ? ev.slice(1) : ev;
      if (!topicAllowed(list(cfg, 'subscribe'), topic)) return undefined;
      return p.events!.subscribe(
        topic,
        (payload, meta) => {
          if (meta?.to !== undefined && meta.to !== ctx.moduleName) return; // ciblage : les autres apps ne reçoivent rien
          if (!envelope) return emit(payload);
          emit({ topic, payload, meta: { id: meta?.id ?? randomId(), source: meta?.source ?? 'unknown', ts: meta?.ts ?? Date.now(), ...(meta?.v !== undefined ? { v: meta.v } : {}), ...(meta?.correlationId !== undefined ? { correlationId: meta.correlationId } : {}) } });
        },
        ctx,
      );
    }
    if (cap === 'extensions') return slotAllowed(list(cfg, 'discover'), ev) && p.extensions!.subscribe ? p.extensions!.subscribe(ev, emit as (l: any) => void) : undefined;
    if (!desc.events.includes(ev)) return undefined;
    switch (cap) {
      case 'tenant':
        return p.tenant!.subscribe?.(emit);
      case 'locale':
        return p.locale!.subscribe?.(emit);
      case 'config':
        return p.config!.subscribe?.(emit);
      case 'flags':
        return p.flags!.subscribe?.(() => emit());
      case 'navigation':
      case 'lifecycle':
        return c.channel.on(ev, emit);
      case 'notifications':
        return c.channel.on('notifications.closed', emit);
      default:
        return undefined;
    }
  };

  const audit = (e: Parameters<NonNullable<HostProviders['audit']>>[0]) => {
    try {
      p.audit?.(e);
    } catch {
      /* l'audit n'interrompt jamais un appel */
    }
  };
  if (p.audit) {
    // Chaque méthode servie est enveloppée : qui (module), quoi (capacité.méthode), résultat, durée — jamais les arguments.
    for (const [capability, methods] of Object.entries(table)) {
      for (const [method, fn] of Object.entries(methods)) {
        methods[method] = async (...args: unknown[]) => {
          const ts = Date.now();
          let outcome: AuditOutcome = 'ok';
          try {
            return await fn(...args);
          } catch (e) {
            outcome = e instanceof EmbedError ? e.code : 'INTERNAL';
            throw e;
          } finally {
            audit({ kind: 'call', moduleName: o.moduleName, ts, capability, method, outcome, durationMs: Date.now() - ts });
          }
        };
      }
    }
  }
  const auditedSubscribe: SubscribeHandler = (cap, ev, emit) => {
    const off = subscribe(cap, ev, emit);
    audit({ kind: 'subscribe', moduleName: o.moduleName, ts: Date.now(), capability: cap, outcome: off ? 'ok' : 'DENIED' });
    return off;
  };

  return {
    table,
    subscribe: p.audit ? auditedSubscribe : subscribe,
  };
}

const ENVIRONMENTS = ['production', 'staging', 'development'];
let toastSeq = 0;
const DEFAULT_TOAST_MS = 6000;
let idSeq = 0;
/** Identifiant d'événement quand le bus n'en fournit pas : unique pour la session de l'hôte. */
function randomId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `evt-${Date.now().toString(36)}-${(++idSeq).toString(36)}`;
}
