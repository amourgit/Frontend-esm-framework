import { beforeEach, describe, expect, it } from 'vitest';
import { THEME_CACHE_KEY, clearThemeCache, readThemeCache, writeThemeCache } from './theme-cache.js';
import { defaultThemeStyles } from './theme-styles.js';

const theme = {
  styles: defaultThemeStyles,
  checksum: 'c1',
  sources: { scope: 'global', theme: 't', version: 1, overridden: false, user: 'none' },
};
beforeEach(() => window.localStorage.clear());

describe('theme-cache', () => {
  it('écrit puis relit une entrée', () => {
    expect(writeThemeCache({ app: null, etag: '"e"', theme, css: ':root{}', fonts: ['f'] })).toBe(true);
    const e = readThemeCache(null);
    expect(e).toMatchObject({ v: 1, etag: '"e"', css: ':root{}', fonts: ['f'] });
    expect(e?.theme.checksum).toBe('c1');
  });
  it('clé distincte par application ; entrée d’une autre app ignorée', () => {
    writeThemeCache({ app: 'a', etag: null, theme });
    expect(window.localStorage.getItem(`${THEME_CACHE_KEY}:a`)).not.toBeNull();
    expect(readThemeCache('b')).toBeNull();
    expect(readThemeCache('a')).not.toBeNull();
  });
  it.each(['{', '[]', '{"v":2}', '{"v":1,"theme":{}}'])('contenu corrompu %j = pas de cache', (raw) => {
    window.localStorage.setItem(THEME_CACHE_KEY, raw);
    expect(readThemeCache(null)).toBeNull();
  });
  it('stockage plein : réessaie sans le CSS, puis abandonne sans lever', () => {
    let calls = 0;
    const storage = {
      getItem: () => null,
      removeItem: () => {},
      setItem: (_k: string, v: string) => {
        calls++;
        if (v.includes('"css"')) throw new Error('quota');
      },
    } as unknown as Storage;
    expect(writeThemeCache({ app: null, etag: null, theme, css: 'x' }, { storage })).toBe(true);
    expect(calls).toBe(2);
    const full = {
      ...storage,
      setItem: () => {
        throw new Error('quota');
      },
    } as unknown as Storage;
    expect(writeThemeCache({ app: null, etag: null, theme }, { storage: full })).toBe(false);
    expect(readThemeCache(null, { storage: null })).toBeNull();
  });
  it('clearThemeCache', () => {
    writeThemeCache({ app: null, etag: null, theme });
    clearThemeCache(null);
    expect(readThemeCache(null)).toBeNull();
  });
});
