import type { PublishOptions } from '@egen-civitas/esm-embed-protocol';
import type { CallerContext, EventMetaIn, HostProviders, Unsub } from './providers.js';

export type ShellEventBus = NonNullable<HostProviders['events']> & {
  /** Publication par le Shell lui-même : `meta.source` vaut `shell`. */
  publishAsShell(topic: string, payload?: unknown, options?: PublishOptions): void;
};

let seq = 0;
const newId = () => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `evt-${Date.now().toString(36)}-${(++seq).toString(36)}`;
};

/**
 * « Shell Event Bus » de référence (spec §5) : en mémoire, éphémère, propre à l'onglet, sans garantie de livraison inter-onglets.
 * Il pose lui-même `meta.source` (depuis le `ctx` de la connexion approuvée, jamais depuis le message) et transmet `to`,
 * que l'hôte applique à la livraison. Un abonné reçoit aussi ses propres publications, comme le pont `egen:event` du Core.
 */
export function createEventBus(now: () => number = () => Date.now()): ShellEventBus {
  const subs = new Map<string, Set<(payload: unknown, meta?: EventMetaIn) => void>>();
  const deliver = (topic: string, payload: unknown, meta: EventMetaIn) => {
    for (const cb of [...(subs.get(topic) ?? [])]) {
      try {
        cb(payload, meta);
      } catch {
        /* un abonné fautif ne bloque pas les autres */
      }
    }
  };
  const metaOf = (source: string, o?: PublishOptions): EventMetaIn => ({
    id: newId(),
    source,
    ts: now(),
    ...(o?.v !== undefined ? { v: o.v } : {}),
    ...(o?.correlationId !== undefined ? { correlationId: o.correlationId } : {}),
    ...(o?.to !== undefined ? { to: o.to } : {}),
  });
  return {
    publish(topic: string, payload: unknown, ctx: CallerContext, options?: PublishOptions) {
      deliver(topic, payload, metaOf(ctx.moduleName, options));
    },
    publishAsShell(topic, payload, options) {
      deliver(topic, payload, metaOf('shell', options));
    },
    subscribe(topic, cb): Unsub {
      let set = subs.get(topic);
      if (!set) subs.set(topic, (set = new Set()));
      set.add(cb);
      return () => void set!.delete(cb);
    },
  };
}
