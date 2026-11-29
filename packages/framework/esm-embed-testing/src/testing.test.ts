import { afterEach, describe, expect, it } from 'vitest';
import { connectToEgen } from '@egen-civitas/esm-embed-client';
import { createTestHost, defineConformance } from './index.js';
import { startSimulator, type Simulator } from './server.js';

// La suite de conformité, exécutée contre le SDK officiel
defineConformance(connectToEgen, { describe, it, expect });

const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));

describe('createTestHost', () => {
  it('journalise les services sollicités et publie les événements', async () => {
    const sim = createTestHost({ manifestCapabilities: { events: { publish: ['app.t.*'], subscribe: ['core.*'] }, notifications: {} }, approved: { events: { publish: ['app.*'], subscribe: ['core.*'] }, notifications: {} } });
    const egen = await connectToEgen({ ...sim.connectOptions, capabilities: ['events', 'notifications'] });
    await egen.events.publish('app.t.saved', { id: 1 });
    await egen.notifications.show({ kind: 'success', title: 'OK' });
    const got: unknown[] = [];
    await egen.events.subscribe('core.ping', (p) => got.push(p));
    sim.emit.event('core.ping', 7);
    await tick();
    expect(sim.published).toEqual([{ topic: 'app.t.saved', payload: { id: 1 }, from: '@acme/esm-test-app' }]);
    expect(sim.notifications).toEqual([{ kind: 'success', title: 'OK' }]);
    expect(got).toEqual([7]);
    expect(sim.calls.map((c) => `${c.cap}.${c.method}`)).toEqual(['events.publish', 'notifications.show']);
    egen.close();
    sim.destroy();
  });

  it('drapeaux simulés et confirmation', async () => {
    const sim = createTestHost({ approved: { dialogs: {}, flags: { names: ['beta'] } }, flags: { beta: true }, confirm: false });
    const egen = await connectToEgen({ ...sim.connectOptions, capabilities: ['dialogs', 'flags'] });
    await expect(egen.flags.isEnabled('beta')).resolves.toBe(true);
    await expect(egen.dialogs.confirm({ title: 't', message: 'm' })).resolves.toBe(false);
    egen.close();
    sim.destroy();
  });

  it('extensions simulées : découverte et changements poussés', async () => {
    const sim = createTestHost({ extensions: { 'topbar-nav-slot': [] }, manifestCapabilities: { extensions: { discover: ['topbar-nav-slot'] } }, approved: { extensions: { discover: ['topbar-nav-slot'] } } });
    const egen = await connectToEgen({ ...sim.connectOptions, capabilities: ['extensions'] });
    await expect(egen.extensions.list('topbar-nav-slot')).resolves.toEqual([]);
    const got: unknown[] = [];
    await egen.extensions.onChange('topbar-nav-slot', (l) => got.push(l.length));
    sim.emit.extensions('topbar-nav-slot', [{ name: 'a', moduleName: 'm', meta: {} }]);
    await tick();
    expect(got).toEqual([1]);
    egen.close();
    sim.destroy();
  });

  it('goto et visibilité poussés', async () => {
    const sim = createTestHost();
    const egen = await connectToEgen({ ...sim.connectOptions, capabilities: ['navigation', 'lifecycle'] });
    const g: any[] = [];
    const v: boolean[] = [];
    await egen.navigation.onGoto((m) => g.push(m.path));
    await egen.lifecycle.onVisibility((x) => v.push(x));
    sim.emit.goto('/a');
    sim.emit.visibility(false);
    await tick();
    expect(g).toEqual(['/a']);
    expect(v).toEqual([false]);
    egen.close();
    sim.destroy();
  });
});

describe('createTestHost : droits d’iframe', () => {
  const asked = { sandbox: ['allow-downloads', 'allow-modals'], allow: ['clipboard-write', 'camera'] };
  it('expose ce que le Core appliquerait : demande ∩ plafond', () => {
    const sim = createTestHost({ manifestIframe: asked, approved: { iframe: { sandbox: ['allow-downloads'], allow: ['clipboard-write', 'fullscreen'] } } });
    expect(sim.iframe).toEqual({ sandbox: ['allow-downloads'], allow: ['clipboard-write'] });
    sim.destroy();
  });
  it('sans approbation (ou plafond false) : rien d’accordé', () => {
    for (const approved of [{}, { iframe: false as const }]) {
      const sim = createTestHost({ manifestIframe: asked, approved });
      expect(sim.iframe).toEqual({ sandbox: [], allow: [] });
      sim.destroy();
    }
  });
});

describe('simulateur de Shell (serveur)', () => {
  let sim: Simulator | undefined;
  afterEach(async () => void (await sim?.close()));

  it('sert la page, la configuration et les modules ; refuse la traversée de chemin', async () => {
    sim = await startSimulator({ app: 'http://localhost:3000', port: 0, manifest: { manifestVersion: 1, name: '@a/b', version: '1.0.0', title: 'T', url: 'http://localhost:3000', route: 'b', technology: 'react', navigation: { mode: 'none' }, capabilities: { locale: {}, notifications: {} } } });
    const page = await fetch(sim.url + '/');
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('importmap');
    expect(html).toContain('createEmbedHost');
    const cfg = await (await fetch(sim.url + '/api/config')).json();
    expect(cfg.moduleName).toBe('@a/b');
    expect(cfg.approved).toEqual({ notifications: {} });
    expect(cfg.extensions['topbar-nav-slot']).toHaveLength(1);
    const mod = await fetch(sim.url + '/vendor/host/index.js');
    expect(mod.status).toBe(200);
    expect(mod.headers.get('content-type')).toMatch(/javascript/);
    for (const bad of ['/vendor/host/../../package.json', '/vendor/host/%2e%2e/%2e%2e/package.json', '/vendor/host/index.json', '/vendor/autre/index.js', '/etc/passwd']) {
      expect((await fetch(sim.url + bad)).status).toBe(404);
    }
  });

  it('droits d’iframe : approuvés tels que demandés (opérateur indulgent), jamais en mode strict ; invalides refusés', async () => {
    const m = { manifestVersion: 1, name: '@a/b', version: '1.0.0', title: 'T', url: 'http://localhost:3000', route: 'b', technology: 'react', navigation: { mode: 'none' }, capabilities: {}, iframe: { sandbox: ['allow-downloads'], allow: ['fullscreen'] } };
    sim = await startSimulator({ app: 'http://localhost:3000', port: 0, manifest: m });
    const cfg = await (await fetch(sim.url + '/api/config')).json();
    expect(cfg.manifestIframe).toEqual(m.iframe);
    expect(cfg.approved.iframe).toEqual(m.iframe);
    expect(await (await fetch(sim.url + '/')).text()).toContain('effectiveIframe');
    await sim.close();
    sim = await startSimulator({ app: 'http://localhost:3000', port: 0, strict: true, manifest: m });
    expect((await (await fetch(sim.url + '/api/config')).json()).approved).toEqual({});
    await sim.close();
    await expect(startSimulator({ app: 'http://localhost:3000', port: 0, manifest: { ...m, iframe: { sandbox: ['allow-top-navigation'] } } })).rejects.toThrow(/hors liste blanche/);
  });

  it('refuse un manifeste invalide et un mode strict', async () => {
    await expect(startSimulator({ app: 'http://localhost:3000', port: 0, manifest: { nope: 1 } })).rejects.toThrow(/Manifeste invalide/);
    sim = await startSimulator({ app: 'http://localhost:3000', port: 0, strict: true, manifest: { manifestVersion: 1, name: '@a/b', version: '1.0.0', title: 'T', url: 'http://localhost:3000', route: 'b', technology: 'react', navigation: { mode: 'none' }, capabilities: { notifications: {} } } });
    expect((await (await fetch(sim.url + '/api/config')).json()).approved).toEqual({});
  });

  it('page introuvable : l’appel est journalisé comme le ferait le Shell (chemin ou page courante)', async () => {
    const sim = createTestHost();
    const egen = await connectToEgen({ ...sim.connectOptions, capabilities: ['navigation'] });
    await egen.navigation.notFound('/themes/inconnu');
    await egen.navigation.notFound();
    await expect(egen.navigation.notFound('//evil.example')).rejects.toMatchObject({ code: 'INVALID_ARGS' });
    const calls = sim.calls.filter((l) => l.method === 'notFound').map((l) => l.args[0]);
    expect(calls).toEqual(['/themes/inconnu', null]);
    egen.close();
    sim.destroy();
  });

  it('navigation.bind de bout en bout (vrai RPC) : annonce, goto sans écho, page introuvable', async () => {
    const sim = createTestHost();
    const egen = await connectToEgen({ ...sim.connectOptions, capabilities: ['navigation'] });
    let page = '/dashboard';
    let notify = () => undefined as void;
    const go = (p: string) => ((page = p), notify());
    const stop = await egen.navigation.bind({
      current: () => page,
      go,
      watch: (cb) => ((notify = cb), () => undefined),
      isKnown: (p) => !p.startsWith('/inconnu'),
    });
    await tick();
    // le simulateur journalise le chemin annoncé (pas les options) ; les options sont couvertes par navigation-sync.test.ts
    const reports = () => sim.calls.filter((c) => c.method === 'report').map((c) => c.args[0]);
    expect(reports()).toEqual(['/dashboard']);

    page = '/projects'; // clic dans l'app
    notify();
    await tick();
    expect(reports().at(-1)).toBe('/projects');

    sim.emit.goto('/settings'); // retour/avance du Core
    await tick();
    expect(page).toBe('/settings');
    expect(reports()).toHaveLength(2); // aucun écho vers le Core

    sim.emit.goto('/inconnu/x'); // page que l'app ne connaît pas
    await tick();
    expect(page).toBe('/settings');
    expect(sim.calls.filter((c) => c.method === 'notFound').map((c) => c.args[0])).toEqual(['/inconnu/x']);

    stop();
    egen.close();
    sim.destroy();
  });
});

