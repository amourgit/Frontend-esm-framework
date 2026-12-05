import { describe, expect, it, vi } from 'vitest';
import { defineRuntimeConformance } from '@egen-civitas/esm-embed-testing';
import { createTestShell } from './testing.js';

const manifest = {
  manifestVersion: 2,
  name: '@acme/esm-demo',
  version: '1.0.0',
  title: 'Démo',
  url: 'https://demo.example/app/',
  route: 'demo',
  technology: 'react',
  navigation: { mode: 'history' },
  capabilities: { tenant: {}, locale: {}, notifications: {}, events: { publish: ['demo.*'], subscribe: ['demo.*'] }, navigation: {}, telemetry: {} },
  config: { theme: 'clair' },
} as any;

describe('createTestShell — embarqué', () => {
  it('connecte l’app, journalise les appels et sert les capacités du manifeste', async () => {
    const shell = await createTestShell({ manifest, locale: 'fr', tenant: { id: 'acme' } });
    expect(shell.mode).toBe('embedded');
    expect(shell.app.mode).toBe('embedded');
    expect(await shell.app.tenant.get()).toEqual({ id: 'acme' });
    await shell.app.notifications.show({ kind: 'info', title: 'Salut' });
    expect(shell.notifications).toHaveLength(1);
    expect(shell.calls.some((c) => c.cap === 'notifications' && c.method === 'show')).toBe(true);
    shell.destroy();
    shell.destroy();
  });

  it('manifeste invalide : INVALID_ARGS, aucun Shell laissé ouvert', async () => {
    await expect(createTestShell({ manifest: { ...manifest, route: 'Pas Valide' } })).rejects.toMatchObject({ code: 'INVALID_ARGS' });
  });

  it('grants plus étroit que la demande : capacité refusée', async () => {
    const shell = await createTestShell({ manifest, grants: { tenant: {} } });
    expect(shell.app.has('tenant')).toBe(true);
    expect(shell.app.has('notifications')).toBe(false);
    await expect(shell.app.notifications.show({ kind: 'info', title: 'x' })).rejects.toMatchObject({ code: 'DENIED' });
    shell.destroy();
  });

  it('emit.* pousse vers l’app ; provide() remplace un fournisseur à chaud', async () => {
    const shell = await createTestShell({ manifest, locale: 'fr' });
    const seen: string[] = [];
    shell.app.locale.onChange((l: string) => seen.push(l));
    await shell.app.locale.get();
    shell.emit.locale('en');
    await new Promise((r) => setTimeout(r, 20));
    expect(seen).toContain('en');
    shell.provide({ tenant: { get: () => ({ id: 'autre' }), subscribe: () => () => undefined } });
    expect(await shell.app.tenant.get()).toEqual({ id: 'autre' });
    shell.destroy();
  });

  it('fournisseur facultatif donné à la création (locale.set)', async () => {
    const set = vi.fn();
    const m = { ...manifest, capabilities: { ...manifest.capabilities, locale: { write: true } } };
    const shell = await createTestShell({ manifest: m, providers: { locale: { get: () => 'fr', subscribe: () => () => undefined, set } } });
    await shell.app.locale.set('en');
    expect(set).toHaveBeenCalled();
    shell.destroy();
  });

  it('hostDown : les appels suivants sont rejetés, sans exception synchrone', async () => {
    const shell = await createTestShell({ manifest, advanceTimers: () => undefined });
    shell.hostDown();
    let p: Promise<unknown> | undefined;
    expect(() => {
      p = shell.app.tenant.get();
    }).not.toThrow();
    const settled = await Promise.race([
      (p as Promise<unknown>).then(
        () => 'resolved',
        (e: { code: string }) => e.code,
      ),
      new Promise((r) => setTimeout(() => r('pending'), 3000)),
    ]);
    expect(['CLOSED', 'TIMEOUT', 'DENIED']).toContain(settled);
    shell.destroy();
  });

  it('advance : délègue à advanceTimers', async () => {
    const adv = vi.fn();
    const shell = await createTestShell({ manifest, advanceTimers: adv });
    await shell.advance(1500);
    expect(adv).toHaveBeenCalledWith(1500);
    shell.destroy();
  });
});

describe('createTestShell — intents', () => {
  const withProvides = { ...manifest, provides: [{ intent: 'dossier-ouvrir', path: '/dossiers/:id' }, { intent: 'accueil-ouvrir', path: '/' }] };

  it('sert les intents déclarés par le manifeste, sous la route de l’app', async () => {
    const shell = await createTestShell({ manifest: withProvides });
    await expect(shell.app.navigation.intent('dossier-ouvrir', { id: 7 })).resolves.toMatchObject({ status: 'done', path: '/demo/dossiers/7' });
    await expect(shell.app.navigation.intent('accueil-ouvrir')).resolves.toMatchObject({ path: '/demo' });
    expect(shell.calls.some((c) => c.method === 'intent')).toBe(true);
    shell.destroy();
  });

  it('provides[].query : les paramètres de requête déclarés passent, les autres sont écartés et signalés', async () => {
    const m = { ...manifest, provides: [{ intent: 'dossier-ouvrir', path: '/dossiers/:id', query: ['onglet'] }] };
    const shell = await createTestShell({ manifest: m });
    await expect(shell.app.navigation.intent('dossier-ouvrir', { id: 7, onglet: 'historique', token: 'x' })).resolves.toMatchObject({ path: '/demo/dossiers/7?onglet=historique' });
    expect(shell.warnings).toEqual([expect.stringMatching(/ignoré.*token/)]);
    shell.destroy();
  });

  it('intent inconnu : NOT_FOUND ; paramètre manquant : INVALID_ARGS', async () => {
    const shell = await createTestShell({ manifest: withProvides });
    await expect(shell.app.navigation.intent('dossier-supprimer')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(shell.app.navigation.intent('dossier-ouvrir', {})).rejects.toMatchObject({ code: 'INVALID_ARGS' });
    shell.destroy();
  });

  it('sans provides ni table, ou avec intents:false : non servi (UNKNOWN_METHOD)', async () => {
    for (const opts of [{ manifest }, { manifest: withProvides, intents: false as const }]) {
      const shell = await createTestShell(opts);
      await expect(shell.app.navigation.intent('dossier-ouvrir', { id: 1 })).rejects.toMatchObject({ code: 'UNKNOWN_METHOD' });
      shell.destroy();
    }
  });

  it('table fournie par l’appelant', async () => {
    const shell = await createTestShell({ manifest, intents: (slug) => (slug === 'a-b' ? '/autre/x' : null) });
    await expect(shell.app.navigation.intent('a-b')).resolves.toMatchObject({ path: '/autre/x' });
    shell.destroy();
  });
});

describe('createTestShell — autonome', () => {
  it('même app hors Shell ; emit/hostDown/provide : UNSUPPORTED_IN_MODE', async () => {
    const shell = await createTestShell({ manifest, mode: 'standalone', locale: 'fr', tenant: { id: 'solo' } });
    expect(shell.app.mode).toBe('standalone');
    expect(await shell.app.tenant.get()).toEqual({ id: 'solo' });
    expect(() => shell.emit.locale('en')).toThrowError(/mode autonome/);
    expect(() => shell.hostDown()).toThrowError(/mode autonome/);
    shell.destroy();
  });
});

for (const mode of ['embedded', 'standalone'] as const) {
  defineRuntimeConformance(
    {
      name: `createTestShell/${mode}`,
      create: async (caps) => {
        const shell = await createTestShell({ manifest: { ...manifest, capabilities: Object.fromEntries(caps.map((c) => [c, {}])) }, mode, capabilities: caps });
        return { client: shell.app.client, dispose: () => shell.destroy() };
      },
    },
    { describe, it, expect },
  );
}
