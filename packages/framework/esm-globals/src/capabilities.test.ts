import { afterEach, describe, expect, it } from 'vitest';
import { hasCapability, hasPlatformFeature, setCapabilityResolver, setPlatformFeatureResolver } from './capabilities';

describe('hasCapability', () => {
  afterEach(() => setCapabilityResolver(null));

  it("ne suppose aucune capacité tant qu'aucun résolveur n'est posé", () => {
    expect(hasCapability('camera')).toBe(false);
  });

  it('délègue au résolveur', () => {
    setCapabilityResolver((c) => c === 'camera');
    expect(hasCapability('camera')).toBe(true);
    expect(hasCapability('push')).toBe(false);
  });

  it('retire le résolveur avec null', () => {
    setCapabilityResolver(() => true);
    setCapabilityResolver(null);
    expect(hasCapability('camera')).toBe(false);
  });
});

describe('vocabulaire « platform feature » (D-04)', () => {
  afterEach(() => setPlatformFeatureResolver(null));

  it('les alias sont les mêmes fonctions que les noms historiques (aucune rupture)', () => {
    expect(hasPlatformFeature).toBe(hasCapability);
    expect(setPlatformFeatureResolver).toBe(setCapabilityResolver);
  });

  it('un résolveur posé par un nom est lu par l’autre', () => {
    setPlatformFeatureResolver((c) => c === 'camera');
    expect(hasCapability('camera')).toBe(true);
    expect(hasPlatformFeature('push')).toBe(false);
  });
});
