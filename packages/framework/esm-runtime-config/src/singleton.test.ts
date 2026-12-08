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
});
