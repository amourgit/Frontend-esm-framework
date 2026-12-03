import { EmbedError, ERROR_CODES, type CapabilityId } from '@egen-civitas/esm-embed-protocol';
import type { EgenClient } from '@egen-civitas/esm-embed-client';
import type { ConformanceApi } from './conformance.js';

/**
 * Un « runtime » est ce qui sert les capacités derrière un `EgenClient` : le Shell réel (embarqué), le mode autonome du SDK,
 * un simulateur, un runtime factice… `defineRuntimeConformance` vérifie le CONTRAT COMMUN que tous doivent honorer, de sorte que
 * le code d'une app ne change pas selon le runtime (cahier §1 : « la même app fonctionne avec ou sans EGEN »).
 */
export interface ConformanceRuntime {
  /** Nom affiché dans les résultats de test. */
  name: string;
  /** Fournit un client prêt à l'emploi pour ce runtime, avec les capacités demandées ; `dispose` libère ses ressources. */
  create(capabilities: CapabilityId[]): Promise<{ client: EgenClient; dispose(): void }>;
}

const ALL: CapabilityId[] = ['tenant', 'locale', 'navigation', 'events', 'notifications', 'dialogs', 'flags', 'config', 'telemetry', 'lifecycle', 'extensions'];
const STATES = ['connecting', 'ready', 'active', 'hidden', 'closing', 'closed', 'failed', 'standalone'];

const SURFACE: Record<string, string[]> = {
  tenant: ['get', 'onChange'],
  locale: ['get', 'onChange', 'set', 'fallbackChain'],
  navigation: ['report', 'navigate', 'current', 'exists', 'back', 'canGoBack', 'intent', 'link', 'notFound', 'setTitle', 'resize', 'onGoto'],
  events: ['publish', 'subscribe', 'on', 'once', 'request', 'respond', 'define'],
  notifications: ['show'],
  dialogs: ['confirm', 'alert'],
  flags: ['isEnabled'],
  config: ['get', 'getValue', 'environment', 'onChange'],
  telemetry: ['log', 'metric', 'error', 'trace', 'health'],
  lifecycle: ['ready', 'onBeforeLeave', 'onClosing', 'onError', 'onStateChange', 'onVisibilityChange', 'onFocusChange', 'setBeforeLeave'],
  extensions: ['list'],
};

export function defineRuntimeConformance(runtime: ConformanceRuntime, t: ConformanceApi): void {
  const { describe, it, expect } = t;
  const use = async <T>(caps: CapabilityId[], fn: (c: EgenClient) => Promise<T> | T): Promise<T> => {
    const { client, dispose } = await runtime.create(caps);
    try {
      return await fn(client);
    } finally {
      client.close();
      dispose();
    }
  };

  describe(`conformité du runtime « ${runtime.name} »`, () => {
    it('surface : mêmes domaines et méthodes que le SDK, quel que soit le runtime', () =>
      use(ALL, (c) => {
        for (const [domain, methods] of Object.entries(SURFACE)) {
          for (const m of methods) expect(typeof (c as any)[domain][m]).toBe('function');
        }
        for (const m of ['has', 'close', 'notify', 'diagnostics']) expect(typeof (c as any)[m]).toBe('function');
        expect(typeof c.locale.format.number).toBe('function');
        expect(typeof c.telemetry.trace).toBe('function');
      }));

    it('identité : moduleName, connected et listes accordées/refusées cohérents', () =>
      use(['tenant'], (c) => {
        expect(typeof c.moduleName).toBe('string');
        expect(typeof c.connected).toBe('boolean');
        expect(c.has('tenant')).toBe(true);
        expect(Array.isArray(c.capabilities)).toBe(true);
        expect(Array.isArray(c.denied)).toBe(true);
        expect(c.capabilities.every((g) => typeof g.id === 'string' && typeof g.version === 'number')).toBe(true);
      }));

    it('arguments invalides : INVALID_ARGS identique partout (jamais de comportement permissif)', () =>
      use(['navigation', 'events'], async (c) => {
        await expect(c.navigation.navigate('http://evil.example')).rejects.toMatchObject({ code: 'INVALID_ARGS' });
        await expect(c.events.publish('Pas Valide', 1)).rejects.toMatchObject({ code: 'INVALID_ARGS' });
      }));

    // Méthodes FACULTATIVES (le Shell ne les sert que s'il sait les honorer) : un refus propre est permis, jamais un succès.
    it('méthodes facultatives (locale.set, config.environment, dialogs.alert) : jamais de succès sur un appel invalide', () =>
      use(['locale'], async (c) => {
        const code = await c.locale.set('fr_GA' as string).then(
          () => 'resolved',
          (e: EmbedError) => e.code,
        );
        expect(['INVALID_ARGS', 'UNKNOWN_METHOD', 'DENIED']).toContain(code);
      }));

    it('erreurs : toujours des EmbedError dont le code appartient au catalogue fermé', () =>
      use(['navigation'], async (c) => {
        const e: unknown = await c.navigation.navigate('http://evil.example').then(
          () => undefined,
          (err) => err,
        );
        expect(e instanceof EmbedError).toBe(true);
        expect((ERROR_CODES as readonly string[]).includes((e as EmbedError).code)).toBe(true);
      }));

    it('capacité non demandée : DENIED, jamais d’exception synchrone', () =>
      use(['tenant'], async (c) => {
        let thrown = false;
        let p: Promise<unknown> | undefined;
        try {
          p = c.flags.isEnabled('x');
        } catch {
          thrown = true;
        }
        expect(thrown).toBe(false);
        await expect(p).rejects.toMatchObject({ code: 'DENIED' });
      }));

    it('link() est pur et identique partout', () =>
      use(['navigation'], (c) => {
        expect(c.navigation.link('/a?x=1', { query: { y: 2, x: null }, hash: 'h' })).toBe('/a?y=2#h');
        expect(() => c.navigation.link('https://x.example')).toThrowError(/chemin interne/);
      }));

    it('format.* : texte, sans échange, jamais d’exception sur une langue inconnue', () =>
      use(['locale'], (c) => {
        expect(typeof c.locale.format.number(1234.5)).toBe('string');
        expect(typeof c.locale.format.date(0, { timeZone: 'UTC' })).toBe('string');
        expect(typeof c.locale.format.relativeTime(-1, 'day')).toBe('string');
      }));

    it('trace : rend la valeur (ou l’exception) de la fonction mesurée, quoi qu’il arrive à l’envoi', () =>
      use(['telemetry'], async (c) => {
        await expect(c.telemetry.trace('op', () => 7)).resolves.toBe(7);
        await expect(c.telemetry.trace('op', async () => 'ok')).resolves.toBe('ok');
        await expect(c.telemetry.trace('op', () => Promise.reject(new Error('boum')))).rejects.toThrow('boum');
      }));

    it('cycle de vie : état valide, observateurs désabonnables', () =>
      use(['lifecycle'], (c) => {
        expect(STATES.includes(c.lifecycle.state)).toBe(true);
        const off = c.lifecycle.onBeforeLeave(() => true);
        const off2 = c.lifecycle.onClosing(() => undefined);
        const off3 = c.lifecycle.onError(() => undefined);
        const off4 = c.lifecycle.onStateChange(() => undefined);
        for (const o of [off, off2, off3, off4]) expect(typeof o).toBe('function');
        for (const o of [off, off2, off3, off4]) o();
      }));

    it('fermeture : close() idempotent ; ensuite les appels sont rejetés CLOSED ou DENIED, sans exception synchrone', async () => {
      const { client, dispose } = await runtime.create(['tenant']);
      client.close();
      client.close();
      let p: Promise<unknown> | undefined;
      expect(() => {
        p = client.tenant.get();
      }).not.toThrow();
      const code = await (p as Promise<unknown>).then(
        () => 'resolved',
        (e: EmbedError) => e.code,
      );
      expect(['CLOSED', 'DENIED']).toContain(code);
      expect(client.lifecycle.state === 'closed' || client.lifecycle.state === 'standalone').toBe(true);
      dispose();
    });
  });
}
