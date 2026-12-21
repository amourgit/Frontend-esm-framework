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
  capabilities: { locale: {} },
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
      auth: { silentSso: '/oauth/openid/login?prompt=none' },
      technology: 'svelte',
    });
    expect(errs(m)).toEqual([]);
  });
  it('refuse les champs v2 dans un manifeste v1', () => {
    expect(errs({ ...base, description: 'x' })).toContain('description : champ réservé à manifestVersion 2');
    expect(errs({ ...base, provides: [] }).some((e) => e.startsWith('provides'))).toBe(true);
    expect(errs({ ...base, auth: { silentSso: '/oauth/login?prompt=none' } }).some((e) => e.startsWith('auth'))).toBe(true);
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
  it('auth.silentSso : chemin interne avec query admise, jamais d’URL externe ni de champ inconnu', () => {
    expect(errs(v2({ auth: 'x' })).some((e) => e.startsWith('auth'))).toBe(true);
    expect(errs(v2({ auth: { silentSso: 'https://evil.example/x' } })).some((e) => e.startsWith('auth.silentSso'))).toBe(true);
    expect(errs(v2({ auth: { silentSso: '//evil.example/x' } })).some((e) => e.startsWith('auth.silentSso'))).toBe(true);
    expect(errs(v2({ auth: { silentSso: '/oauth/login?prompt=none', autre: 1 } })).some((e) => e.startsWith('auth.autre'))).toBe(true);
    expect(errs(v2({ auth: {} }))).toEqual([]);
  });
  it('provides : intents au format objet-action, sans doublon, avec chemin interne', () => {
    expect(errs(v2({ provides: [{ intent: 'ouvrir', path: '/a' }] })).some((e) => e.includes('provides[0].intent'))).toBe(true);
    expect(errs(v2({ provides: [{ intent: 'a-b', path: '/a' }, { intent: 'a-b', path: '/b' }] })).some((e) => e.includes('doublon'))).toBe(true);
    expect(errs(v2({ provides: [{ intent: 'a-b', path: 'http://x' }] })).some((e) => e.includes('provides[0].path'))).toBe(true);
  });
});

describe('provides[].query — paramètres de requête d’un intent', () => {
  const withQuery = (query: unknown, extra: Record<string, unknown> = {}) => v2({ provides: [{ intent: 'dossier-ouvrir', path: '/dossiers/:id', query }], ...extra });
  const bad = (query: unknown, extra?: Record<string, unknown>) => errs(withQuery(query, extra)).filter((e) => e.startsWith('provides[0].query'));

  it('liste valide acceptée ; absente : sans effet', () => {
    expect(bad(['onglet', 'page'])).toEqual([]);
    expect(bad([])).toEqual([]);
    expect(errs(v2({ provides: [{ intent: 'a-b', path: '/x' }] })).filter((e) => e.startsWith('provides'))).toEqual([]);
  });
  it('forme : tableau ≤ 20 de noms simples', () => {
    for (const q of ['onglet', {}, null, Array.from({ length: 21 }, (_, i) => `p${i}`), [1], ['1abc'], ['a b'], ['a=b'], ['a&b'], ['a#'], [''], ['x'.repeat(65)]]) {
      expect(bad(q).length, JSON.stringify(q)).toBeGreaterThan(0);
    }
  });
  it('doublon (casse ignorée), paramètre du chemin, paramètre sensible : refusés', () => {
    expect(bad(['onglet', 'Onglet'])[0]).toMatch(/doublon/);
    expect(bad(['id'])[0]).toMatch(/déjà un paramètre du chemin/);
    expect(bad(['ID'])[0]).toMatch(/déjà un paramètre du chemin/);
    for (const s of ['token', 'Code', 'access_token', 'password']) expect(bad([s])[0], s).toMatch(/sensible/);
  });
  it('les paramètres sensibles déclarés par l’app (navigation.sensitiveParams) sont refusés aussi', () => {
    expect(bad(['dossierSecret'], { navigation: { mode: 'history', sensitiveParams: ['dossierSecret'] } })[0]).toMatch(/sensible/);
  });
  it('v1 : provides (donc query) reste réservé à la v2', () => {
    const r = validateManifest({ ...withQuery(['onglet']), manifestVersion: 1 });
    expect(r.ok).toBe(false);
    expect(errs({ ...withQuery(['onglet']), manifestVersion: 1 }).join(' ')).toMatch(/provides : champ réservé à manifestVersion 2/);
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
