import { describe, it, expect } from 'vitest';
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
