import { describe, expect, it } from 'vitest';
import { ERROR_CODES, EmbedError, fromWireError, toWireError, validateManifest } from './index.js';

const base = {
  manifestVersion: 1,
  name: '@acme/dossier-app',
  version: '1.2.3',
  title: 'Dossiers',
  url: 'https://dossiers.example.org',
  route: 'dossiers',
  technology: 'react',
  navigation: { mode: 'history' },
  capabilities: { tenant: {} },
};
const v2 = (extra: Record<string, unknown> = {}) => ({ ...base, manifestVersion: 2, ...extra });
const errs = (m: unknown) => {
  const r = validateManifest(m);
  return r.ok ? [] : r.errors;
};

describe('manifeste v2 (additif)', () => {
  it('un manifeste v1 reste valide, inchangé', () => {
    expect(validateManifest(base).ok).toBe(true);
  });
  it('un v2 sans champ additionnel est valide', () => {
    expect(validateManifest(v2()).ok).toBe(true);
  });
  it('un v2 complet est valide', () => {
    const m = v2({
      description: 'Gestion des dossiers',
      publisher: { name: 'Acme', url: 'https://acme.example.org' },
      integration: 'embedded',
      entry: '/liste',
      sdk: { range: '^0.8.0' },
      provides: [{ intent: 'dossier-ouvrir', path: '/dossiers/:id' }],
      configSchema: { type: 'object', properties: { pageSize: { type: 'number' } } },
      locales: ['fr', 'en-GB'],
      technology: 'svelte',
    });
    expect(errs(m)).toEqual([]);
  });
  it('refuse les champs v2 dans un manifeste v1', () => {
    expect(errs({ ...base, description: 'x' })).toContain('description : champ réservé à manifestVersion 2');
    expect(errs({ ...base, provides: [] }).some((e) => e.startsWith('provides'))).toBe(true);
  });
  it('rejette les valeurs invalides de la v2', () => {
    expect(errs(v2({ manifestVersion: 3 })).some((e) => e.startsWith('manifestVersion'))).toBe(true);
    expect(errs(v2({ integration: 'iframe' })).some((e) => e.startsWith('integration'))).toBe(true);
    expect(errs(v2({ entry: '//evil.example' })).some((e) => e.startsWith('entry'))).toBe(true);
    expect(errs(v2({ sdk: { range: 'latest' } })).some((e) => e.startsWith('sdk.range'))).toBe(true);
    expect(errs(v2({ publisher: { name: 'A', url: 'http://x.example' } })).some((e) => e.startsWith('publisher.url'))).toBe(true);
    expect(errs(v2({ locales: ['fr_FR'] })).some((e) => e.startsWith('locales'))).toBe(true);
    expect(errs(v2({ configSchema: { big: 'x'.repeat(9000) } })).some((e) => e.startsWith('configSchema'))).toBe(true);
  });
  it('provides : intents au format objet-action, sans doublon, avec chemin interne', () => {
    expect(errs(v2({ provides: [{ intent: 'ouvrir', path: '/a' }] })).some((e) => e.includes('provides[0].intent'))).toBe(true);
    expect(errs(v2({ provides: [{ intent: 'a-b', path: '/a' }, { intent: 'a-b', path: '/b' }] })).some((e) => e.includes('doublon'))).toBe(true);
    expect(errs(v2({ provides: [{ intent: 'a-b', path: 'http://x' }] })).some((e) => e.includes('provides[0].path'))).toBe(true);
  });
});

describe('codes d’erreur additionnels (B2)', () => {
  const added = ['NOT_FOUND', 'CANCELLED', 'QUOTA_EXCEEDED', 'UNSUPPORTED_IN_MODE'] as const;
  it('sont dans le catalogue fermé et traversent le fil', () => {
    for (const code of added) {
      expect(ERROR_CODES).toContain(code);
      const back = fromWireError(toWireError(new EmbedError(code, 'm')));
      expect(back.code).toBe(code);
    }
  });
  it('un code inconnu (hôte plus récent) retombe sur INTERNAL', () => {
    expect(fromWireError({ code: 'FUTUR_CODE', message: 'x' }).code).toBe('INTERNAL');
  });
});
