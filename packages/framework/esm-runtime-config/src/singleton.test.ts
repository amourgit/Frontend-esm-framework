import { describe, it, expect, afterEach } from 'vitest';
import * as api from './index.js';
import pkg from '../package.json' with { type: 'json' };

describe('défauts du framework (valeurs actuelles, defaults-unchanged)', () => {
  it('reprend exactement les valeurs actuellement en dur dans le framework', () => {
    const c = api.getFrameworkConfig();
    expect(c.paths.restBase).toBe('/ws/rest/v1'); // esm-api/egen-fetch.ts : restBaseUrl
    expect(c.paths.themeEndpoint).toBe('/api/theme'); // esm-theme/client.ts : THEME_ENDPOINT
    expect(c.paths.themeAppliedEndpoint).toBe('/api/theme/applied'); // esm-theme/client.ts
    expect(c.http.suppressAuthChallengeHeader).toBe('Disable-WWW-Authenticate'); // esm-api/egen-fetch.ts
  });

  it('FW-22a : sans globale, les clés issues de globales valent leur comportement historique (absent = faux / production)', () => {
    const c = api.getFrameworkConfig();
    expect(c.offline.enabled).toBe(false); // `if (window.offlineEnabled)` : undefined est faux
    expect(c.offline.serviceWorker.enabled).toBe(false); // `if (window.serviceWorkerEnabled)`
    expect(c.dev.authBypass).toBe(false); // `window.egenDevNoAuth === true`
    expect(c.dev.environment).toBe('production'); // `window.spaEnv === 'development'` : undefined n'est pas development
  });

  it('FW-22b : valeurs par défaut des chemins et de la cible', () => {
    const c = api.getFrameworkConfig();
    expect(c.paths.apiBase).toBeNull(); // `egenBase` absent : egenFetch lève une erreur explicite, conservée
    expect(c.paths.spaBase).toBe('/');
    expect(c.platform.target).toBe('web'); // getEgenTarget : « absente ou invalide ⇒ web »
  });

  it('expose l’API publique prévue (XIV.3 bis.3)', () => {
    for (const name of [
      'configureFramework',
      'getFrameworkConfig',
      'getEffectiveConfiguration',
      'onFrameworkConfigChange',
      'lockFrameworkConfig',
      'createConfigStore',
      'FRAMEWORK_CONFIG_KEYS',
    ]) {
      expect(api, name).toHaveProperty(name);
    }
  });

  it('ne déclare aucune dépendance d’exécution', () => {
    expect((pkg as any).dependencies ?? {}).toEqual({});
    expect((pkg as any).peerDependencies ?? {}).toEqual({});
  });

  it('chaque clé déclarée a un propriétaire et une version d’apparition', () => {
    for (const k of api.FRAMEWORK_CONFIG_KEYS) {
      expect(k.owner, k.path).toMatch(/^[a-z-]+$/);
      expect(k.since, k.path).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});

describe('pont d’environnement sur le vrai window (FW-22a)', () => {
  const g = globalThis as any;
  afterEach(() => {
    delete g.window;
    api.getFrameworkConfig(); // resynchronise : plus de globale, retour aux défauts
  });

  it('lit les globales du shell et suit leurs changements', () => {
    g.window = { offlineEnabled: true, serviceWorkerEnabled: true, egenDevNoAuth: true, spaEnv: 'development' };
    const c = api.getFrameworkConfig();
    expect(c.offline.enabled).toBe(true);
    expect(c.offline.serviceWorker.enabled).toBe(true);
    expect(c.dev.authBypass).toBe(true);
    expect(c.dev.environment).toBe('development');
    g.window.spaEnv = 'production';
    expect(api.getFrameworkConfig().dev.environment).toBe('production');
  });

  it('le Core garde la priorité sur les globales', () => {
    g.window = { offlineEnabled: false };
    api.configureFramework({ offline: { enabled: true } });
    expect(api.getFrameworkConfig().offline.enabled).toBe(true);
    const entry = api.getEffectiveConfiguration().find((e) => e.path === 'offline.enabled');
    expect(entry?.source).toBe('core-code');
  });

  it('lit egenBase, spaBase et egenTarget sur le vrai window', () => {
    g.window = { egenBase: '/egen', spaBase: '/egen-civitas/spa', egenTarget: 'ios' };
    const c = api.getFrameworkConfig();
    expect(c.paths.apiBase).toBe('/egen');
    expect(c.paths.spaBase).toBe('/egen-civitas/spa'); // sans `/` final : valeur brute, comme `window.spaBase`
    expect(c.platform.target).toBe('ios');
  });
});

describe('pont natif : accesseur de capacité (FW-22b)', () => {
  const g = globalThis as any;
  afterEach(() => {
    delete g.window;
  });

  it('retourne l’objet posé par l’hôte, sans le geler ni le copier', () => {
    const send = () => {};
    const bridge = { send, subscribe: () => {} };
    g.window = { egenHostBridge: bridge };
    const got = api.getHostBridgeObject() as typeof bridge;
    expect(got).toBe(bridge); // même référence
    expect(Object.isFrozen(got)).toBe(false); // le magasin de configuration gèlerait en profondeur : l'accesseur, non
  });

  it('retourne undefined sans hôte ou sans window', () => {
    expect(api.getHostBridgeObject()).toBeUndefined();
    g.window = {};
    expect(api.getHostBridgeObject()).toBeUndefined();
  });

  it('n’apparaît pas dans la configuration', () => {
    g.window = { egenHostBridge: { send() {}, subscribe() {} } };
    expect(JSON.stringify(api.getFrameworkConfig())).not.toContain('Bridge');
    expect(api.FRAMEWORK_CONFIG_KEYS.some((k) => /host|bridge/i.test(k.path))).toBe(false);
  });
});
