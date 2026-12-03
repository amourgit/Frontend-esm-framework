import { inject, onScopeDispose, readonly, shallowRef, watch, type App, type InjectionKey, type Plugin, type Ref, type ShallowRef } from 'vue';
import type { EgenEvent, ExtensionInfo, LifecycleState, NotificationInput } from './index.js';
import { connect, type ConnectOptions } from './connect.js';
import type { EgenApp } from './app.js';

/**
 * Adaptateur Vue 3 du SDK EGEN (`@egen-civitas/sdk/vue`) : un plugin + des composables réactifs, construits sur la façade.
 * Cycle de vie : le plugin connecte à l'installation et appelle `close()` à `app.unmount()` ; chaque composable se désabonne dans
 * `onScopeDispose`.
 */

interface EgenState {
  app: ShallowRef<EgenApp | null>;
  error: ShallowRef<unknown>;
}

const EGEN_KEY: InjectionKey<EgenState> = Symbol('egen');

export function createEgenPlugin(options: ConnectOptions): Plugin {
  return {
    install(vueApp: App) {
      const state: EgenState = { app: shallowRef<EgenApp | null>(null), error: shallowRef<unknown>(undefined) };
      let unmounted = false;
      connect(options).then(
        (a) => {
          if (unmounted) a.close();
          else state.app.value = a;
        },
        (e) => {
          if (!unmounted) state.error.value = e ?? new Error('connexion EGEN échouée');
        },
      );
      vueApp.provide(EGEN_KEY, state);
      // `app.onUnmount` n'existe qu'à partir de Vue 3.5 : on enveloppe `unmount` pour rester compatible avec ^3.3.
      const unmount = vueApp.unmount.bind(vueApp);
      vueApp.unmount = () => {
        unmounted = true;
        state.app.value?.close();
        unmount();
      };
    },
  };
}

function state(): EgenState {
  const s = inject(EGEN_KEY, null);
  if (!s) throw new Error("[egen] composable utilisé hors d'une application Vue qui a installé createEgenPlugin().");
  return s;
}

/** `EgenApp` réactif ; `null` jusqu'à la fin de la connexion (embarquée ou autonome). */
export function useEgen(): Readonly<Ref<EgenApp | null>> {
  return readonly(state().app) as Readonly<Ref<EgenApp | null>>;
}

/** Erreur de `connect()` (ex. capacité `required` refusée) ; `undefined` sinon. */
export function useEgenError(): Readonly<Ref<unknown>> {
  return readonly(state().error);
}

/** Exécute `setup(app)` dès que la connexion est établie et nettoie quand le scope est détruit ou l'app change. */
function whenConnected(setup: (app: EgenApp) => Promise<(() => void) | undefined> | (() => void) | undefined | void): void {
  const { app } = state();
  let off: (() => void) | undefined;
  let token = 0;
  const stop = watch(
    app,
    async (a) => {
      const mine = ++token;
      off?.();
      off = undefined;
      if (!a) return;
      const cleanup = await setup(a);
      if (typeof cleanup === 'function') {
        if (mine === token) off = cleanup;
        else cleanup();
      }
    },
    { immediate: true },
  );
  onScopeDispose(() => {
    token++;
    stop();
    off?.();
  });
}

function live<T>(has: (a: EgenApp) => boolean, get: (a: EgenApp) => Promise<T>, onChange: (a: EgenApp, cb: (v: T) => void) => Promise<() => void>): Ref<T | undefined> {
  const value = shallowRef<T | undefined>(undefined);
  whenConnected(async (a) => {
    if (!has(a)) return;
    get(a).then(
      (v) => (value.value = v),
      () => undefined,
    );
    return onChange(a, (v) => (value.value = v)).catch(() => () => undefined);
  });
  return value;
}

export function useEgenLocale(): Ref<string | undefined> {
  return live((a) => a.has('locale'), (a) => a.locale.get(), (a, cb) => a.locale.onChange(cb));
}

export function useEgenTenant(): Ref<{ id: string | null } | undefined> {
  return live((a) => a.has('tenant'), (a) => a.tenant.get(), (a, cb) => a.tenant.onChange(cb));
}

export function useEgenExtensions(slot: string): Ref<ExtensionInfo[] | undefined> {
  return live((a) => a.has('extensions'), (a) => a.extensions.list(slot), (a, cb) => a.extensions.onChange(slot, cb));
}

/**
 * Abonnement à un sujet du bus (grant `events.subscribe`). `handler(payload, event)` : charge utile d'abord, événement complet ensuite.
 * Désabonné dans `onScopeDispose`.
 */
export function useEgenEvent<T = unknown>(topic: string, handler: (payload: T, event: EgenEvent<T>) => void): void {
  whenConnected((a) => (a.has('events') ? a.events.on<T>(topic, (e) => handler(e.payload, e)).catch(() => () => undefined) : undefined));
}

/** État du cycle de vie, réactif. */
export function useEgenState(): Ref<LifecycleState | undefined> {
  const value = shallowRef<LifecycleState | undefined>(undefined);
  whenConnected((a) => {
    value.value = a.state;
    return a.client.lifecycle.onStateChange((s) => (value.value = s));
  });
  return value;
}

/** Notifier sans doublon (Core si c'est lui qui affiche, sinon `local`). Rejette tant que la connexion n'est pas établie. */
export function useEgenNotify(local?: (toast: NotificationInput) => void): { notify: (toast: NotificationInput) => Promise<void> } {
  const { app } = state();
  return {
    notify: async (toast) => {
      if (!app.value) throw new Error("[egen] notify appelé avant la fin de la connexion.");
      await app.value.notify(toast, (t) => local?.(t));
    },
  };
}
