// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectToEgen } from '@egen-civitas/esm-embed-client';
import { effectiveGrants } from '@egen-civitas/esm-embed-protocol';
import { createEmbedHost, type EmbedHost } from './index.js';

const SHELL = 'https://shell.exemple.org';
const APP = 'https://studio.exemple.org';
const MODULE = '@acme/esm-studio-app';

let host: EmbedHost | undefined;
let appWin: any;
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  (window as any).happyDOM.setURL(`${SHELL}/egen/spa/studio/liste?x=1#top`);
  (window as any).getEgenSpaBase = () => '/egen/spa/';
  appWin = { postMessage: () => undefined };
});
afterEach(() => {
  host?.destroy();
  host = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function fromApp(data: unknown) {
  const ev: any = new Event('message');
  ev.data = data;
  ev.origin = APP;
  ev.source = appWin;
  window.dispatchEvent(ev);
}

async function setup(extra: Partial<Parameters<typeof createEmbedHost>[0]> = {}) {
  host = createEmbedHost({
    moduleName: MODULE,
    src: APP,
    grants: effectiveGrants(undefined, {}),
    providers: { locale: { get: () => 'fr' } },
    navigation: { route: 'studio' },
    ...extra,
  });
  Object.defineProperty(host.iframe, 'contentWindow', { value: appWin });
  host.mount(document.body);
  const clientWin = new EventTarget();
  appWin.postMessage = (message: any, _o: string, transfer?: any[]) => {
    const ev: any = new Event('message');
    ev.data = message;
    ev.origin = SHELL;
    ev.source = parentWin;
    ev.ports = transfer ?? [];
    queueMicrotask(() => clientWin.dispatchEvent(ev));
  };
  const parentWin: any = { postMessage: (m: any) => queueMicrotask(() => fromApp(m)) };
  host.iframe.dispatchEvent(new Event('load'));
  const client = await connectToEgen({ moduleName: MODULE, hostOrigins: [SHELL], window: clientWin as any, host: parentWin, capabilities: ['navigation'], timeoutMs: 500 });
  await tick();
  expect(client.connected).toBe(true);
  return client;
}

describe('navigation étendue (B4) — hôte', () => {
  it('navigate(path) : résultat { done } et onNavigate appelé comme avant', async () => {
    const onNavigate = vi.fn();
    const c = await setup({ onNavigate });
    await expect(c.navigation.navigate('/autre')).resolves.toEqual({ status: 'done', path: '/autre' });
    expect(onNavigate).toHaveBeenCalledWith('/autre');
    c.close();
  });

  it('options : query et hash composés ; replace transmis à onNavigate', async () => {
    const onNavigate = vi.fn();
    const c = await setup({ onNavigate });
    const r = await c.navigation.navigate('/studio/p', { query: { a: 1, b: 'x y' }, hash: 'z', replace: true });
    expect(r).toEqual({ status: 'done', path: '/studio/p?a=1&b=x+y#z' });
    expect(onNavigate).toHaveBeenCalledWith('/studio/p?a=1&b=x+y#z', expect.objectContaining({ replace: true }));
    c.close();
  });

  it('relativeTo « app » : le chemin est résolu sous la route de l’app', async () => {
    const onNavigate = vi.fn();
    const c = await setup({ onNavigate });
    await c.navigation.navigate('/projets/3', { relativeTo: 'app' });
    expect(onNavigate).toHaveBeenCalledWith('/studio/projets/3');
    c.close();
  });

  it('route inconnue : NOT_FOUND, aucune navigation ; exists() la reflète', async () => {
    const onNavigate = vi.fn();
    const c = await setup({ onNavigate, routeExists: (p) => p === '/connue' });
    await expect(c.navigation.navigate('/inconnue')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(onNavigate).not.toHaveBeenCalled();
    await expect(c.navigation.exists('/connue')).resolves.toBe(true);
    await expect(c.navigation.exists('/inconnue')).resolves.toBe(false);
    c.close();
  });

  it('exists() avec une table de routes asynchrone : le résultat de la promesse, jamais la promesse elle-même', async () => {
    const c = await setup({ routeExists: async (p) => p === '/connue' });
    await expect(c.navigation.exists('/connue')).resolves.toBe(true);
    await expect(c.navigation.exists('/inconnue')).resolves.toBe(false);
    c.close();
  });

  it('exists() non servie sans routeExists : UNKNOWN_METHOD', async () => {
    const c = await setup();
    await expect(c.navigation.exists('/x')).rejects.toMatchObject({ code: 'UNKNOWN_METHOD' });
    c.close();
  });

  it('quitter l’app avec modifications non enregistrées refusées : blocked, aucune navigation', async () => {
    const onNavigate = vi.fn();
    const c = await setup({ onNavigate });
    c.lifecycle.setBeforeLeave(() => false);
    await expect(c.navigation.navigate('/ailleurs')).resolves.toEqual({ status: 'blocked', reason: 'dirty-declined' });
    expect(onNavigate).not.toHaveBeenCalled();
    // rester dans l'app n'est pas « quitter »
    await expect(c.navigation.navigate('/projets', { relativeTo: 'app' })).resolves.toMatchObject({ status: 'done' });
    await expect(c.navigation.navigate('/studio/x')).resolves.toMatchObject({ status: 'done' });
    c.close();
  });

  it('current() : route de l’app vue par le Shell', async () => {
    const c = await setup();
    await expect(c.navigation.current()).resolves.toMatchObject({ path: '/liste', query: { x: '1' }, hash: '#top', app: MODULE });
    c.close();
  });

  it('canGoBack / back', async () => {
    const c = await setup();
    window.history.pushState({}, '', '/egen/spa/studio/autre');
    await expect(c.navigation.canGoBack()).resolves.toBe(true);
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => undefined);
    await c.navigation.back();
    expect(back).toHaveBeenCalled();
    c.close();
  });

  it('target « newTab » : ouvre une route du Shell, sans opener', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const c = await setup();
    await c.navigation.navigate('/studio/p', { target: 'newTab' });
    expect(open).toHaveBeenCalledWith('/egen/spa/studio/p', '_blank', 'noopener,noreferrer');
    c.close();
  });

  it('intent : résolu par l’opérateur ; inconnu : NOT_FOUND ; non fourni : UNKNOWN_METHOD', async () => {
    const onNavigate = vi.fn();
    const c = await setup({ onNavigate, intents: (slug, p) => (slug === 'dossier-ouvrir' ? `/studio/dossiers/${p.id}` : null) });
    await expect(c.navigation.intent('dossier-ouvrir', { id: 7 })).resolves.toMatchObject({ status: 'done', path: '/studio/dossiers/7' });
    expect(onNavigate).toHaveBeenCalledWith('/studio/dossiers/7');
    await expect(c.navigation.intent('dossier-supprimer')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    c.close();
    host?.destroy();
    document.body.replaceChildren();
    const d = await setup();
    await expect(d.navigation.intent('dossier-ouvrir')).rejects.toMatchObject({ code: 'UNKNOWN_METHOD' });
    d.close();
  });

  it('link() : href interne pur, sans échange', async () => {
    const c = await setup();
    expect(c.navigation.link('/a', { query: { q: 1 }, hash: 'h' })).toBe('/a?q=1#h');
    expect(() => c.navigation.link('https://x.example')).toThrowError(/chemin interne/);
    c.close();
  });
});
