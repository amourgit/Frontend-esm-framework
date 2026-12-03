import { createContext, createElement, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CapabilityId, EgenEvent, ExtensionInfo, LifecycleState, NotificationInput } from './index.js';
import { connect, type ConnectOptions } from './connect.js';
import type { EgenApp } from './app.js';

/**
 * Adaptateur React du SDK EGEN (`@egen-civitas/sdk/react`), construit sur la façade : `useEgen()` rend l'`EgenApp` (mode, état,
 * diagnostic, domaines). Mêmes noms de hooks que `@egen-civitas/esm-embed-client/react` ; les ajouts sont additifs.
 */

const EgenContext = createContext<EgenApp | null>(null);

export interface EgenProviderProps {
  options: ConnectOptions;
  /** Affiché pendant la poignée de main (au plus `timeoutMs`). */
  loading?: ReactNode;
  children?: ReactNode;
}

/**
 * Connecte l'app (`connect()` du SDK) et fournit l'`EgenApp`. Les enfants ne sont rendus qu'une fois la connexion résolue (embarquée ou
 * autonome). Si `connect()` échoue (ex. `required` non accordée), l'erreur est relancée au rendu : une *error boundary* la capture.
 */
export function EgenProvider({ options, loading = null, children }: EgenProviderProps) {
  const [app, setApp] = useState<EgenApp | null>(null);
  const [error, setError] = useState<unknown>(undefined);
  const optionsRef = useRef(options);
  useEffect(() => {
    let cancelled = false;
    let current: EgenApp | undefined;
    connect(optionsRef.current).then(
      (a) => {
        if (cancelled) a.close();
        else {
          current = a;
          setApp(a);
        }
      },
      (e) => !cancelled && setError(e ?? new Error('connexion EGEN échouée')),
    );
    return () => {
      cancelled = true;
      current?.close(); // démontage du provider ⇒ close() ; abonnements purgés
    };
  }, []);
  if (error !== undefined) throw error;
  return createElement(EgenContext.Provider, { value: app }, app ? children : loading);
}

/** `EgenApp` ; lève si utilisé hors de `EgenProvider` ou avant la fin de la connexion. */
export function useEgen(): EgenApp {
  const a = useContext(EgenContext);
  if (!a) throw new Error('[egen] useEgen doit être appelé sous <EgenProvider> (après la connexion).');
  return a;
}

export interface Live<T> {
  value: T | undefined;
  loading: boolean;
  error: unknown;
}

function useLive<T>(app: EgenApp, enabled: boolean, get: () => Promise<T>, watch: (cb: (v: T) => void) => Promise<() => void>): Live<T> {
  const [state, setState] = useState<Live<T>>({ value: undefined, loading: enabled, error: undefined });
  useEffect(() => {
    if (!enabled) return setState({ value: undefined, loading: false, error: undefined });
    let off: (() => void) | undefined;
    let dead = false;
    get().then(
      (v) => !dead && setState({ value: v, loading: false, error: undefined }),
      (error) => !dead && setState({ value: undefined, loading: false, error }),
    );
    watch((v) => !dead && setState({ value: v, loading: false, error: undefined })).then(
      (o) => (dead ? o() : (off = o)),
      () => undefined,
    );
    return () => {
      dead = true;
      off?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, enabled]);
  return state;
}

export function useEgenLocale(): Live<string> {
  const a = useEgen();
  return useLive(a, a.has('locale'), () => a.locale.get(), (cb) => a.locale.onChange(cb));
}

export function useEgenTenant(): Live<{ id: string | null }> {
  const a = useEgen();
  return useLive(a, a.has('tenant'), () => a.tenant.get(), (cb) => a.tenant.onChange(cb));
}

/** Extensions attachées à un slot du Core (grant `extensions.discover`). */
export function useEgenExtensions(slot: string): Live<ExtensionInfo[]> {
  const a = useEgen();
  return useLive(a, a.has('extensions'), () => a.extensions.list(slot), (cb) => a.extensions.onChange(slot, cb));
}

/** Notifier sans doublon : Core si c'est lui qui affiche, sinon `local`. `coreDisplays` : ne PAS rendre ses propres toasts s'il est vrai. */
export function useEgenNotify(local?: (toast: NotificationInput) => void): { notify: (toast: NotificationInput) => Promise<void>; coreDisplays: boolean } {
  const a = useEgen();
  const ref = useRef(local);
  ref.current = local;
  return { notify: (toast) => a.notify(toast, (t) => ref.current?.(t)), coreDisplays: a.coreDisplaysNotifications };
}

/**
 * Abonnement à un sujet du bus (grant `events.subscribe`). `handler(payload, event)` : la charge utile en premier (comme
 * `@egen-civitas/esm-embed-client/react`), l'événement complet (`meta.source`, `meta.id`…) en second.
 */
export function useEgenEvent<T = unknown>(topic: string, handler: (payload: T, event: EgenEvent<T>) => void): void {
  const a = useEgen();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!a.has('events')) return;
    let off: (() => void) | undefined;
    let dead = false;
    a.events.on<T>(topic, (e) => ref.current(e.payload, e)).then(
      (o) => (dead ? o() : (off = o)),
      () => undefined,
    );
    return () => {
      dead = true;
      off?.();
    };
  }, [a, topic]);
}

/** Navigation du Shell : `navigate`, `link`, `back`, `intent`… (objet stable tant que l'app ne change pas). */
export function useEgenNavigation(): EgenApp['navigation'] {
  const a = useEgen();
  return useMemo(() => a.navigation, [a]);
}

/** État du cycle de vie (`ready`, `active`, `hidden`, `closing`, `closed`, `standalone`…), à jour à chaque transition. */
export function useEgenState(): LifecycleState {
  const a = useEgen();
  const [state, setState] = useState<LifecycleState>(a.state);
  useEffect(() => {
    setState(a.state);
    return a.client.lifecycle.onStateChange(setState);
  }, [a]);
  return state;
}

/**
 * Garde de sortie : tant que `shouldBlock()` répond vrai, le Shell ne quitte pas l'app (`navigate` ailleurs → `blocked / dirty-declined`).
 * Typique : un formulaire non enregistré. Retiré au démontage.
 */
export function useEgenBeforeLeave(shouldBlock: () => boolean): void {
  const a = useEgen();
  const ref = useRef(shouldBlock);
  ref.current = shouldBlock;
  useEffect(() => a.client.lifecycle.onBeforeLeave(() => !ref.current()), [a]);
}

/** Formatage dans la langue du Shell ; ré-rendu à chaque changement de langue. */
export function useEgenFormat(): EgenApp['locale']['format'] {
  const a = useEgen();
  const [, bump] = useState(0);
  useEffect(() => {
    if (!a.has('locale')) return;
    let off: (() => void) | undefined;
    let dead = false;
    a.locale.onChange(() => bump((n) => n + 1)).then(
      (o) => (dead ? o() : (off = o)),
      () => undefined,
    );
    return () => {
      dead = true;
      off?.();
    };
  }, [a]);
  return a.locale.format;
}

export type { CapabilityId };
