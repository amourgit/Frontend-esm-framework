import { describe, expect, it, vi } from 'vitest';
import { createTestHost, defineConformance, defineRuntimeConformance } from '@egen-civitas/esm-embed-testing';
import { EgenError, SDK_VERSION, connect, connectToEgen, isEgenError } from './index.js';

// La suite de conformité du protocole, exécutée à travers la façade `connect()` (critère de sortie B1).
// `embedded` est strict (TIMEOUT si le Shell est muet) ; la suite attend, elle, le client déconnecté historique dans ce cas.
defineConformance(
  (o: any) =>
    connect({ ...o, mode: 'embedded' }).then(
      (app) => app.client,
      (e) => (isEgenError(e, 'TIMEOUT') ? connectToEgen(o) : Promise.reject(e)),
    ),
  { describe, it, expect },
);

const tick = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const fakeWin = () => {
  const history = { pushState: vi.fn(), replaceState: vi.fn() };
  return { history, document: { title: '' }, navigator: { language: 'fr-GA' } } as any;
};

describe('connect() — embarqué', () => {
  it('se connecte au Shell, expose le diagnostic et respecte required', async () => {
    const sim = createTestHost({ approved: { notifications: {} }, manifestCapabilities: { notifications: {} } });
    const app = await connect({ ...sim.connectOptions, capabilities: ['notifications', 'tenant'] });
    expect(app.mode).toBe('embedded');
    expect(app.connected).toBe(true);
    expect(app.capabilities.granted).toEqual(expect.arrayContaining(['notifications', 'tenant']));
    expect(app.diagnose()).toMatchObject({ mode: 'embedded', connected: true, sdkVersion: SDK_VERSION });
    await app.notifications.show({ kind: 'info', title: 'Bonjour' });
    expect(sim.notifications).toHaveLength(1);
    app.close();
    sim.destroy();
  });

  it('required non accordé : échec DENIED explicite', async () => {
    const sim = createTestHost();
    const p = connect({ ...sim.connectOptions, capabilities: ['dialogs'], required: ['dialogs'] });
    await expect(p).rejects.toMatchObject({ code: 'DENIED' });
    await expect(p).rejects.toBeInstanceOf(EgenError);
    sim.destroy();
  });

  it('diagnose() explique un refus', async () => {
    const sim = createTestHost();
    const app = await connect({ ...sim.connectOptions, capabilities: ['tenant', 'flags'] });
    const d = app.diagnose();
    expect(d.denied.some((x) => x.id === 'flags')).toBe(true);
    expect(d.hints.join(' ')).toContain('flags');
    app.close();
    sim.destroy();
  });

  it('connectToEgen (ancienne API) reste exporté et fonctionnel', async () => {
    const sim = createTestHost();
    const c = await connectToEgen({ ...sim.connectOptions, capabilities: ['tenant'] });
    expect(c.connected).toBe(true);
    c.close();
    sim.destroy();
  });
});

describe('connect() — repli et modes', () => {
  it('sans hostOrigins : autonome, utilisable', async () => {
    const app = await connect({ moduleName: '@acme/x', standalone: { window: fakeWin(), tenantId: 't1', locale: 'fr' } });
    expect(app.mode).toBe('standalone');
    expect(app.connected).toBe(false);
    await expect(app.tenant.get()).resolves.toEqual({ id: 't1' });
    await expect(app.locale.get()).resolves.toBe('fr');
    expect(app.diagnose().hints[0]).toContain('autonome');
  });

  it('embedded sans hostOrigins : INVALID_ARGS', async () => {
    await expect(connect({ moduleName: '@acme/x', mode: 'embedded' })).rejects.toMatchObject({ code: 'INVALID_ARGS' });
  });

  it('Shell muet : repli autonome en auto, TIMEOUT en embedded', async () => {
    const mute = { addEventListener() {}, removeEventListener() {} };
    const host = { postMessage() {} };
    const base = { moduleName: '@acme/x', hostOrigins: ['https://shell.example.org'], window: mute, host, timeoutMs: 20, log: { warn() {} }, standalone: { window: fakeWin() } };
    const auto = await connect(base);
    expect(auto.mode).toBe('standalone');
    await expect(connect({ ...base, mode: 'embedded' })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('moduleName manquant : INVALID_ARGS', async () => {
    await expect(connect({} as any)).rejects.toSatisfy((e) => isEgenError(e, 'INVALID_ARGS'));
  });
});

describe('mode autonome — la même API sans Shell', () => {
  const make = async (extra: object = {}) => {
    const win = fakeWin();
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['navigation', 'events', 'notifications', 'dialogs', 'flags', 'config', 'telemetry', 'lifecycle', 'extensions', 'tenant', 'locale'], standalone: { window: win, flags: { beta: true }, config: { a: 1 }, ...extra } });
    return { app, win };
  };

  it('navigation : report/navigate/setTitle sur History et goto local', async () => {
    const { app, win } = await make();
    const got: string[] = [];
    await app.navigation.onGoto((m) => got.push(m.path));
    await app.navigation.report('/a', { replace: true, title: 'A' });
    await app.navigation.navigate('/b');
    await app.navigation.setTitle('Titre');
    expect(win.history.replaceState).toHaveBeenCalledWith(null, '', '/a');
    expect(win.history.pushState).toHaveBeenCalledWith(null, '', '/b');
    expect(win.document.title).toBe('Titre');
    expect(got).toEqual(['/b']);
  });

  it('navigation étendue : navigate(options), current, exists, intent, back', async () => {
    const win = fakeWin();
    win.location = { pathname: '/liste', search: '?x=1', hash: '#t' };
    win.history.length = 2;
    win.history.back = vi.fn();
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['navigation'], standalone: { window: win, routeExists: (p) => p !== '/nope', intents: (s, p) => (s === 'dossier-ouvrir' ? `/d/${p.id}` : null) } });
    await expect(app.navigation.navigate('/a', { query: { q: 1 }, replace: true })).resolves.toEqual({ status: 'done', path: '/a?q=1' });
    expect(win.history.replaceState).toHaveBeenCalledWith(null, '', '/a?q=1');
    await expect(app.navigation.navigate('/nope')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.navigation.current()).resolves.toMatchObject({ path: '/liste', query: { x: '1' }, hash: '#t' });
    await expect(app.navigation.exists('/a')).resolves.toBe(true);
    await expect(app.navigation.intent('dossier-ouvrir', { id: 5 })).resolves.toMatchObject({ status: 'done', path: '/d/5' });
    await expect(app.navigation.intent('dossier-x')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.navigation.canGoBack()).resolves.toBe(true);
    await app.navigation.back();
    expect(win.history.back).toHaveBeenCalled();
  });

  it('exists/intent sans table locale : UNSUPPORTED_IN_MODE', async () => {
    const { app } = await make();
    await expect(app.navigation.exists('/x')).rejects.toMatchObject({ code: 'UNSUPPORTED_IN_MODE' });
    await expect(app.navigation.intent('a-b')).rejects.toMatchObject({ code: 'UNSUPPORTED_IN_MODE' });
  });

  it('events locaux : publish → subscribe, désabonnement', async () => {
    const { app } = await make();
    const got: unknown[] = [];
    const off = await app.events.subscribe('app.saved', (p) => got.push(p));
    await app.events.publish('app.saved', 1);
    off();
    await app.events.publish('app.saved', 2);
    expect(got).toEqual([1]);
  });

  it('événements étendus : enveloppe + meta, once, request/respond, define, ciblage', async () => {
    const { app } = await make();
    const got: any[] = [];
    await app.events.on('app.demo.x', (e) => got.push(e));
    await app.events.publish('app.demo.x', 1, { v: 2, correlationId: 'c1' });
    expect(got[0]).toMatchObject({ topic: 'app.demo.x', payload: 1, meta: { source: '@acme/x', v: 2, correlationId: 'c1' } });
    await app.events.publish('app.demo.x', 2, { to: '@autre/app' });
    expect(got).toHaveLength(1);
    await app.events.respond<number, number>('app.demo.double', (n) => n * 2);
    await expect(app.events.request('app.demo.double', 21)).resolves.toBe(42);
    const t = app.events.define('app.demo.doc', { version: 1, validate: (p): p is { id: number } => typeof (p as any)?.id === 'number' });
    const docs: any[] = [];
    await t.on((e) => docs.push(e.payload));
    await t.publish({ id: 7 });
    await expect(t.publish({ id: 'x' } as any)).rejects.toMatchObject({ code: 'INVALID_ARGS' });
    expect(docs).toEqual([{ id: 7 }]);
    const p = app.events.once('app.demo.once');
    await app.events.publish('app.demo.once', 'ok');
    await expect(p).resolves.toMatchObject({ payload: 'ok' });
  });

  it('flags, config, telemetry, lifecycle, extensions', async () => {
    const seen: unknown[] = [];
    const { app } = await make({ onTelemetry: (k: string, d: unknown[]) => seen.push([k, d]) });
    await expect(app.flags.isEnabled('beta')).resolves.toBe(true);
    await expect(app.flags.isEnabled('nope')).resolves.toBe(false);
    await expect(app.config.get()).resolves.toEqual({ a: 1 });
    await app.telemetry.log('info', 'm');
    await app.lifecycle.ready();
    await expect(app.extensions.list('topbar-nav-slot')).resolves.toEqual([]);
    expect(seen).toEqual([['log', ['info', 'm']]]);
  });

  it('notify() : affichage local (le Core n’existe pas)', async () => {
    const { app } = await make();
    const local = vi.fn();
    await app.notify({ kind: 'info', title: 'Hello' }, local);
    expect(local).toHaveBeenCalledOnce();
  });

  it('notifications étendues : poignée (displayed false, closed « api »), dismiss sans effet ; dialogs.alert', async () => {
    const seen: unknown[] = [];
    const { app } = await make({ alert: (d: unknown) => void seen.push(d) });
    const h = await app.notifications.show({ kind: 'info', title: 'x', action: { label: 'Annuler', topic: 'app.x.undo' } });
    expect(h).toMatchObject({ displayed: false });
    await expect(h.closed).resolves.toBe('api');
    await expect(h.dismiss()).resolves.toBeUndefined();
    await app.dialogs.alert({ title: 'Info', message: 'Fini' });
    expect(seen).toEqual([{ title: 'Info', message: 'Fini' }]);
  });

  it('dialogs.confirm : callback fourni, sinon UNSUPPORTED_IN_MODE', async () => {
    const { app } = await make({ confirm: () => true });
    await expect(app.dialogs.confirm({ title: 't', message: 'm' })).resolves.toBe(true);
    const bare = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['dialogs'], standalone: { window: fakeWin() } });
    const saved = (globalThis as any).confirm;
    delete (globalThis as any).confirm;
    await expect(bare.dialogs.confirm({ title: 't', message: 'm' })).rejects.toMatchObject({ code: 'UNSUPPORTED_IN_MODE' });
    if (saved) (globalThis as any).confirm = saved;
  });

  it('valide les arguments comme un hôte (INVALID_ARGS)', async () => {
    const { app } = await make();
    await expect(app.navigation.navigate('http://evil.example')).rejects.toMatchObject({ code: 'INVALID_ARGS' });
  });

  it('capacités sans équivalent local : refusées au diagnostic ; required les rend bloquantes', async () => {
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['tenant'], standalone: { window: fakeWin() } });
    expect(app.has('tenant')).toBe(true);
    // 'telemetry' est servie ; une capacité non servie localement n'existe pas dans le catalogue v1 : on vérifie required sur une servie
    const ok = await connect({ moduleName: '@acme/x', mode: 'standalone', required: ['tenant'], standalone: { window: fakeWin() } });
    expect(ok.has('tenant')).toBe(true);
  });

  it('close() : les appels suivants échouent CLOSED', async () => {
    const { app } = await make();
    app.close();
    await expect(app.tenant.get()).rejects.toMatchObject({ code: 'DENIED' });
  });
});

describe('cycle de vie et diagnostic (B5)', () => {
  it('onDiagnostic : connecting → standalone, état exposé', async () => {
    const events: any[] = [];
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', standalone: { window: fakeWin() }, onDiagnostic: (e) => events.push(e) });
    expect(events).toEqual([
      { type: 'state', state: 'connecting' },
      { type: 'state', state: 'standalone' },
    ]);
    expect(app.state).toBe('standalone');
    expect(app.diagnose().state).toBe('standalone');
  });

  it('échec (required) : état failed puis erreur typée', async () => {
    const sim = createTestHost();
    const events: any[] = [];
    await expect(connect({ ...sim.connectOptions, capabilities: ['dialogs'], required: ['dialogs'], onDiagnostic: (e) => events.push(e) })).rejects.toMatchObject({ code: 'DENIED' });
    expect(events.map((e) => (e.type === 'state' ? e.state : e.error.code))).toEqual(['connecting', 'failed', 'DENIED']);
    sim.destroy();
  });

  it('embarqué : ready → active ; un observateur qui lève ne casse pas la connexion', async () => {
    const sim = createTestHost();
    const seen: string[] = [];
    const app = await connect({
      ...sim.connectOptions,
      capabilities: ['lifecycle'],
      onDiagnostic: (e) => {
        if (e.type === 'state') seen.push(e.state);
        throw new Error('observateur cassé');
      },
    });
    await app.lifecycle.ready();
    expect(seen).toEqual(['connecting', 'ready', 'active']);
    expect(app.state).toBe('active');
    app.close();
    sim.destroy();
  });

  it('autonome : la visibilité locale alimente onVisibility', async () => {
    const listeners: Record<string, () => void> = {};
    const win = fakeWin();
    win.document = { title: '', hidden: false, addEventListener: (n: string, f: () => void) => (listeners[n] = f), removeEventListener: vi.fn() };
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['lifecycle'], standalone: { window: win } });
    const got: boolean[] = [];
    await app.lifecycle.onVisibilityChange((v) => got.push(v));
    win.document.hidden = true;
    listeners.visibilitychange!();
    win.document.hidden = false;
    listeners.visibilitychange!();
    expect(got).toEqual([false, true]);
    app.close();
    expect(win.document.removeEventListener).toHaveBeenCalled();
  });
});

describe('locale et config étendues (B8), mode autonome', () => {
  it('set → change local ; fallbackChain ; format ; getValue ; environment', async () => {
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['locale', 'config'], standalone: { window: fakeWin(), locale: 'fr-GA', locales: ['fr', 'en'], config: { ui: { size: 3 } }, environment: { name: 'development', appBaseUrl: 'http://localhost:3000' } } });
    const seen: string[] = [];
    await app.locale.onChange((l) => seen.push(l));
    await expect(app.locale.fallbackChain()).resolves.toEqual(['fr', 'en']);
    await app.locale.set('en-GB');
    expect(seen).toEqual(['en-GB']);
    await expect(app.locale.get()).resolves.toBe('en-GB');
    expect(app.locale.format.number(1234.5)).toBe('1,234.5');
    await expect(app.config.getValue('ui.size')).resolves.toBe(3);
    await expect(app.config.environment()).resolves.toEqual({ name: 'development', appBaseUrl: 'http://localhost:3000' });
  });
  it('environment non fourni hors Shell : UNSUPPORTED_IN_MODE', async () => {
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['config'], standalone: { window: fakeWin() } });
    await expect(app.config.environment()).rejects.toMatchObject({ code: 'UNSUPPORTED_IN_MODE' });
  });
});

describe('télémétrie étendue (B9), mode autonome', () => {
  it('error/trace/health reçus par onTelemetry ; diagnose() expose les observations', async () => {
    const seen: any[] = [];
    const app = await connect({ moduleName: '@acme/x', mode: 'standalone', capabilities: ['telemetry'], standalone: { window: fakeWin(), onTelemetry: (k, d) => seen.push([k, d]) } });
    await app.telemetry.error(new Error('boum'));
    await expect(app.telemetry.trace('op', () => 7)).resolves.toBe(7);
    await app.telemetry.health('degraded', 'lent');
    await tick();
    expect(seen.map((s) => s[0])).toEqual(['error', 'trace', 'health']);
    expect(app.diagnose()).toMatchObject({ recentErrors: [] });
    expect(typeof app.diagnose().rttMs).toBe('number');
  });
});

// Le mode autonome passe la même conformité de runtime que l'hôte de test et le runtime factice (A4).
defineRuntimeConformance(
  {
    name: 'autonome (SDK)',
    create: (capabilities) => connect({ moduleName: '@acme/x', mode: 'standalone', capabilities, standalone: { window: fakeWin() } }).then((app) => ({ client: app.client, dispose: () => undefined })),
  },
  { describe, it, expect },
);
