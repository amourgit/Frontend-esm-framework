// @vitest-environment happy-dom
/* eslint-disable jest-dom/prefer-in-document, jest-dom/prefer-to-have-text-content, jest-dom/prefer-to-have-attribute, testing-library/prefer-find-by, testing-library/no-node-access -- les matchers jest-dom ne sont pas enregistrés dans ce paquet : les assertions utilisent les API DOM natives */
import { Component, createElement, type ReactNode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestHost } from '@egen-civitas/esm-embed-testing';
import { EgenProvider, useEgen, useEgenBeforeLeave, useEgenEvent, useEgenFormat, useEgenLocale, useEgenNavigation, useEgenNotify, useEgenState, useEgenTenant } from './react.js';
import type { EgenApp } from './app.js';

afterEach(() => document.body.replaceChildren());

class Boundary extends Component<{ children?: ReactNode }, { error?: any }> {
  state: { error?: any } = {};
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  render() {
    return this.state.error ? createElement('p', { 'data-testid': 'err' }, `erreur:${this.state.error.code ?? this.state.error.message}`) : this.props.children;
  }
}

describe('adaptateur React — exemple doc 10 §1', () => {
  it('EgenProvider connecte (loading puis enfants), useEgen expose le mode, useEgenNotify atteint le Core', async () => {
    const sim = createTestHost({ locale: 'fr-GA', approved: { notifications: {} }, manifestCapabilities: { notifications: {} } });
    let captured: EgenApp | undefined;
    function App() {
      const egen = useEgen();
      captured = egen;
      const { value: locale } = useEgenLocale();
      const { notify } = useEgenNotify();
      return createElement('main', { lang: locale }, createElement('p', null, `Mode : ${egen.mode}`), createElement('button', { onClick: () => void notify({ kind: 'success', title: 'Dossier enregistré' }) }, 'Enregistrer'));
    }
    render(
      createElement(
        EgenProvider,
        { options: { ...sim.connectOptions, capabilities: ['tenant', 'locale', 'navigation', 'notifications'], required: ['navigation'] }, loading: createElement('p', null, 'Connexion au Shell…') },
        createElement(App),
      ),
    );
    expect(screen.getByText('Connexion au Shell…')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Mode : embedded')).toBeTruthy());
    await waitFor(() => expect(document.querySelector('main')!.getAttribute('lang')).toBe('fr-GA'));
    await act(async () => screen.getByText('Enregistrer').click());
    await waitFor(() => expect(sim.notifications.map((n) => n.title)).toEqual(['Dossier enregistré']));
    expect(captured!.connected).toBe(true);
    sim.destroy();
  });

  it('sans hôte : les enfants sont rendus en mode autonome', async () => {
    function App() {
      const egen = useEgen();
      const { value } = useEgenTenant();
      return createElement('p', { 'data-testid': 'm' }, `${egen.mode}:${value ? 'tenant' : '—'}`);
    }
    render(createElement(EgenProvider, { options: { moduleName: '@acme/x', standalone: { tenantId: 't9' } } }, createElement(App)));
    await waitFor(() => expect(screen.getByTestId('m').textContent).toBe('standalone:tenant'));
  });

  it('capacité required refusée : l’erreur est capturée par une error boundary', async () => {
    const sim = createTestHost();
    const err = console.error;
    console.error = () => undefined; // React journalise l'erreur capturée
    render(createElement(Boundary, null, createElement(EgenProvider, { options: { ...sim.connectOptions, capabilities: ['dialogs'], required: ['dialogs'] } }, createElement('p', null, 'jamais rendu'))));
    await waitFor(() => expect(screen.getByTestId('err').textContent).toBe('erreur:DENIED'));
    console.error = err;
    sim.destroy();
  });

  it('démontage du provider : app.close()', async () => {
    let captured: EgenApp | undefined;
    function Grab() {
      captured = useEgen();
      return null;
    }
    const { unmount } = render(createElement(EgenProvider, { options: { moduleName: '@acme/x', mode: 'standalone' } }, createElement(Grab)));
    await waitFor(() => expect(captured).toBeDefined());
    expect(captured!.closed).toBe(false);
    unmount();
    expect(captured!.closed).toBe(true);
  });
});

describe('adaptateur React — hooks additifs', () => {
  const opts = { moduleName: '@acme/x', mode: 'standalone' as const, capabilities: ['events' as const, 'navigation' as const, 'locale' as const, 'lifecycle' as const], standalone: { locale: 'fr' } };

  it('useEgenEvent : charge utile puis événement complet (meta.source)', async () => {
    const seen: unknown[] = [];
    let app: EgenApp | undefined;
    function App() {
      app = useEgen();
      useEgenEvent<number>('app.demo.tick', (p, e) => seen.push([p, e.meta.source]));
      return null;
    }
    render(createElement(EgenProvider, { options: opts }, createElement(App)));
    await waitFor(() => expect(app).toBeDefined());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
      await app!.events.publish('app.demo.tick', 7);
    });
    expect(seen).toEqual([[7, '@acme/x']]);
  });

  it('useEgenNavigation / useEgenState / useEgenFormat', async () => {
    let app: EgenApp | undefined;
    function App() {
      app = useEgen();
      const nav = useEgenNavigation();
      const state = useEgenState();
      const fmt = useEgenFormat();
      return createElement('p', { 'data-testid': 'o' }, `${nav.link('/a', { query: { q: 1 } })}|${state}|${fmt.number(1234.5)}`);
    }
    render(createElement(EgenProvider, { options: opts }, createElement(App)));
    await waitFor(() => expect(screen.getByTestId('o').textContent).toBe(`/a?q=1|standalone|${new Intl.NumberFormat('fr').format(1234.5)}`));
    await act(async () => app!.locale.set('en-US'));
    await waitFor(() => expect(screen.getByTestId('o').textContent!.endsWith('1,234.5')).toBe(true));
  });

  it('useEgenBeforeLeave : le garde bloque la sortie tant qu’il répond vrai, retiré au démontage', async () => {
    let app: EgenApp | undefined;
    let dirty = true;
    function Form() {
      app = useEgen();
      useEgenBeforeLeave(() => dirty);
      return null;
    }
    const { unmount } = render(createElement(EgenProvider, { options: opts }, createElement(Form)));
    await waitFor(() => expect(app).toBeDefined());
    await waitFor(async () => expect(await (app!.client as any)._canLeave()).toBe(false));
    dirty = false;
    expect(await (app!.client as any)._canLeave()).toBe(true);
    dirty = true;
    unmount();
    // le provider est démonté : plus de garde (et l'app est fermée)
    expect(app!.closed).toBe(true);
  });

  it('hors provider : message explicite', () => {
    const err = console.error;
    console.error = () => undefined;
    expect(() => render(createElement(() => (useEgen(), null)))).toThrowError(/EgenProvider/);
    console.error = err;
  });
});
