// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectToEgen, type EgenClient } from '@egen-civitas/esm-embed-client';
import { effectiveGrants } from '@egen-civitas/esm-embed-protocol';
import { createEmbedHost, type EmbedHost } from './index.js';

const SHELL = 'https://shell.exemple.org';
const APP = 'https://studio.exemple.org';
const MODULE = '@acme/esm-studio-app';

let host: EmbedHost | undefined;
let appWin: any;
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

beforeEach(() => {
  (window as any).happyDOM.setURL(`${SHELL}/egen/spa/studio`);
  (window as any).getEgenSpaBase = () => '/egen/spa/';
  appWin = { postMessage: () => undefined };
});
afterEach(() => {
  host?.destroy();
  host = undefined;
  document.body.replaceChildren();
});

function fromApp(data: unknown) {
  const ev: any = new Event('message');
  ev.data = data;
  ev.origin = APP;
  ev.source = appWin;
  window.dispatchEvent(ev);
}

async function setup(): Promise<EgenClient> {
  host = createEmbedHost({ moduleName: MODULE, src: APP, grants: effectiveGrants(undefined, {}), providers: { locale: { get: () => 'fr' } }, navigation: { route: 'studio' } });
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
  const client = await connectToEgen({ moduleName: MODULE, hostOrigins: [SHELL], window: clientWin as any, host: parentWin, capabilities: ['lifecycle'], timeoutMs: 500 });
  await tick();
  expect(client.connected).toBe(true);
  return client;
}

describe('cycle de vie (B5)', () => {
  it('états : ready → active (ready()) → hidden/active (visibilité) → closing → closed', async () => {
    const c = await setup();
    const seen: string[] = [];
    c.lifecycle.onStateChange((s) => seen.push(s));
    expect(c.lifecycle.state).toBe('ready');
    await c.lifecycle.ready();
    expect(c.lifecycle.state).toBe('active');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(c.lifecycle.state).toBe('hidden');
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await tick();
    expect(c.lifecycle.state).toBe('active');
    await host!.close();
    await tick();
    expect(seen).toEqual(['active', 'hidden', 'active', 'closing', 'closed']);
  });

  it('close() : l’app a sa chance de nettoyer (onClosing) avant la destruction', async () => {
    const c = await setup();
    const cleanup = vi.fn();
    c.lifecycle.onClosing(cleanup);
    await host!.close();
    expect(cleanup).toHaveBeenCalledOnce();
    expect(host!.iframe.isConnected).toBe(false);
  });

  it('onClosing trop lent : la fermeture n’attend pas plus du budget', async () => {
    const c = await setup();
    c.lifecycle.onClosing(() => new Promise(() => undefined));
    const t0 = Date.now();
    await host!.close(150);
    expect(Date.now() - t0).toBeLessThan(1500);
  });

  it('onClosing qui échoue : signalé à onError, la fermeture aboutit', async () => {
    const c = await setup();
    const errors: any[] = [];
    c.lifecycle.onError((e) => errors.push(e));
    c.lifecycle.onClosing(() => {
      throw new Error('boum');
    });
    await host!.close();
    expect(errors[0]).toMatchObject({ code: 'INTERNAL' });
  });

  it('onBeforeLeave : plusieurs gardes, désabonnement, un garde qui échoue ne bloque pas', async () => {
    const c = await setup();
    const errors: any[] = [];
    c.lifecycle.onError((e) => errors.push(e));
    const off = c.lifecycle.onBeforeLeave(() => false);
    expect(await host!.canLeave()).toBe(false);
    off();
    expect(await host!.canLeave()).toBe(true);
    c.lifecycle.onBeforeLeave(() => {
      throw new Error('garde cassé');
    });
    c.lifecycle.onBeforeLeave(async () => true);
    expect(await host!.canLeave()).toBe(true);
    expect(errors).toHaveLength(1);
  });

  it('hôte muet (canLeave sans réponse) : sortie autorisée après le délai', async () => {
    const c = await setup();
    c.lifecycle.onBeforeLeave(() => new Promise<boolean>(() => undefined));
    expect(await host!.canLeave(100)).toBe(true);
  });

  it('hostDown : la perte du Shell (heartbeat) passe l’app en closed et la signale', async () => {
    const c = await setup();
    const errors: any[] = [];
    c.lifecycle.onError((e) => errors.push(e));
    (c as any)._onClosed('HEARTBEAT');
    expect(c.lifecycle.state).toBe('closed');
    expect(errors[0]).toMatchObject({ code: 'TIMEOUT' });
  });
});
