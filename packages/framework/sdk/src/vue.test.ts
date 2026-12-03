// @vitest-environment happy-dom
/* eslint-disable react-hooks/rules-of-hooks, jest-dom/prefer-to-have-text-content -- les composables Vue (`use*` appelés dans `setup`) ne sont pas des hooks React ; les matchers jest-dom ne sont pas enregistrés ici */
import { createApp, defineComponent, effectScope, h, nextTick } from 'vue';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestHost } from '@egen-civitas/esm-embed-testing';
import { createEgenPlugin, useEgen, useEgenError, useEgenEvent, useEgenLocale, useEgenNotify, useEgenState } from './vue.js';
import type { EgenApp } from './app.js';

afterEach(() => document.body.replaceChildren());
const until = async (cond: () => boolean) => {
  for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(cond()).toBe(true);
};
function mount(component: ReturnType<typeof defineComponent>, options: Parameters<typeof createEgenPlugin>[0]) {
  const el = document.createElement('div');
  document.body.append(el);
  const app = createApp(component).use(createEgenPlugin(options));
  app.mount(el);
  return { app, el };
}

describe('adaptateur Vue — exemple doc 10 §2', () => {
  it('plugin + composables : app null puis connectée, locale réactive, mode, notifications', async () => {
    const sim = createTestHost({ locale: 'fr-GA', approved: { notifications: {} }, manifestCapabilities: { notifications: {} } });
    let egen!: ReturnType<typeof useEgen>;
    let notify!: ReturnType<typeof useEgenNotify>['notify'];
    const App = defineComponent({
      setup() {
        egen = useEgen();
        const locale = useEgenLocale();
        notify = useEgenNotify().notify;
        return () => h('main', { lang: locale.value }, egen.value?.mode ?? 'connexion…');
      },
    });
    const { el } = mount(App, { ...sim.connectOptions, capabilities: ['tenant', 'locale', 'navigation', 'notifications'] });
    expect(egen.value).toBeNull();
    expect(el.textContent).toBe('connexion…');
    await until(() => el.textContent === 'embedded');
    await until(() => el.querySelector('main')!.getAttribute('lang') === 'fr-GA');
    await notify({ kind: 'warning', title: 'Session expirée' });
    expect(sim.notifications.map((n) => n.title)).toEqual(['Session expirée']);
    sim.destroy();
  });

  it('unmount de l’application : close() de la connexion', async () => {
    let egen!: ReturnType<typeof useEgen>;
    const App = defineComponent({
      setup() {
        egen = useEgen();
        return () => h('i');
      },
    });
    const { app } = mount(App, { moduleName: '@acme/x', mode: 'standalone' });
    await until(() => egen.value !== null);
    const a = egen.value as EgenApp;
    expect(a.closed).toBe(false);
    app.unmount();
    expect(a.closed).toBe(true);
  });

  it('capacité required refusée : useEgenError expose l’erreur typée, l’app reste null', async () => {
    const sim = createTestHost();
    let err!: ReturnType<typeof useEgenError>;
    let egen!: ReturnType<typeof useEgen>;
    const App = defineComponent({
      setup() {
        err = useEgenError();
        egen = useEgen();
        return () => h('i');
      },
    });
    mount(App, { ...sim.connectOptions, capabilities: ['dialogs'], required: ['dialogs'] });
    await until(() => err.value !== undefined);
    expect((err.value as { code: string }).code).toBe('DENIED');
    expect(egen.value).toBeNull();
    sim.destroy();
  });

  it('useEgenEvent : charge utile + événement ; désabonné à la destruction du scope', async () => {
    const seen: unknown[] = [];
    let egen!: ReturnType<typeof useEgen>;
    let stop!: () => void;
    const App = defineComponent({
      setup() {
        egen = useEgen();
        const scope = effectScope();
        stop = () => scope.stop();
        scope.run(() => useEgenEvent<number>('app.demo.tick', (p, e) => seen.push([p, e.meta.source])));
        return () => h('i');
      },
    });
    mount(App, { moduleName: '@acme/x', mode: 'standalone', capabilities: ['events'] });
    await until(() => egen.value !== null);
    await new Promise((r) => setTimeout(r, 20));
    await egen.value!.events.publish('app.demo.tick', 1);
    stop();
    await egen.value!.events.publish('app.demo.tick', 2);
    expect(seen).toEqual([[1, '@acme/x']]);
  });

  it('useEgenState : état du cycle de vie réactif', async () => {
    let state!: ReturnType<typeof useEgenState>;
    let egen!: ReturnType<typeof useEgen>;
    const App = defineComponent({
      setup() {
        egen = useEgen();
        state = useEgenState();
        return () => h('i');
      },
    });
    mount(App, { moduleName: '@acme/x', mode: 'standalone', capabilities: ['lifecycle'] });
    await until(() => state.value === 'standalone');
    await nextTick();
    expect(egen.value!.state).toBe('standalone');
  });

  it('composable hors application installée : message explicite', () => {
    expect(() => useEgen()).toThrowError(/createEgenPlugin/);
  });
});
