import { beforeEach, describe, expect, it } from 'vitest';
import { extractFontFamilies, extractFontWeights, googleFontHref, loadThemeFonts } from './fonts.js';
import { ThemeStylesRuntime } from './theme-styles-runtime.js';
import { defaultThemeStyles, type ThemeStyles } from './theme-styles.js';

const styles = (over: Partial<ThemeStyles> & { sans?: string; mono?: string } = {}): ThemeStyles => ({
  light: {
    ...defaultThemeStyles.light,
    'font-sans': over.sans ?? 'Poppins, ui-sans-serif, system-ui, sans-serif',
    'font-mono': over.mono ?? 'Menlo, monospace',
  },
  dark: { ...defaultThemeStyles.dark },
  ...(over.tokens ? { tokens: over.tokens } : {}),
});

beforeEach(() => {
  document.head.innerHTML = '';
});

describe('extractFontFamilies', () => {
  it('garde les familles web, écarte génériques, système et var()', () => {
    const s = styles({ sans: "'Open Sans', Arial, sans-serif", mono: 'var(--x), Menlo, monospace' });
    s.light['font-serif'] = 'Georgia, serif';
    s.dark['font-sans'] = "'Open Sans', sans-serif";
    expect(extractFontFamilies(s)).toEqual(['Open Sans']);
  });
  it('lit aussi les clés font-* inconnues et tokens.typography.fontFamily', () => {
    const s = styles({
      tokens: { typography: { fontFamily: { heading: "'Playfair Display', serif", body: 'var(--font-sans)' } } },
    });
    s.light['font-display'] = 'Lobster, cursive';
    expect(extractFontFamilies(s)).toEqual(expect.arrayContaining(['Poppins', 'Playfair Display', 'Lobster']));
  });
  it('refuse un nom suspect et plafonne le nombre de familles', () => {
    const s = styles({ sans: 'Bad;Name, Good Font' });
    s.light['font-serif'] = 'serif';
    s.dark['font-sans'] = 'serif';
    s.dark['font-serif'] = 'serif';
    s.dark['font-mono'] = 'monospace';
    s.light['font-mono'] = 'monospace';
    expect(extractFontFamilies(s)).toEqual(['Good Font']);
    const many = styles({ sans: 'Aa Font', mono: 'Bb Font' });
    many.light['font-serif'] = 'Cc Font';
    expect(extractFontFamilies(many, 2)).toHaveLength(2);
  });
});

describe('extractFontWeights', () => {
  it('ajoute les graisses du thème aux graisses de base, triées', () => {
    const w = extractFontWeights({
      tokens: { typography: { fontWeight: { thin: '100', black: '900' }, scale: { h1: { weight: '800' } } } },
    });
    expect(w).toEqual(['100', '400', '500', '600', '700', '800', '900']);
  });
});

describe('loadThemeFonts', () => {
  it('une <link> par famille, idempotente, URL Google encodée', () => {
    const s = styles();
    const hrefs = loadThemeFonts(s);
    loadThemeFonts(s);
    const links = document.head.querySelectorAll('link[data-egen-theme-font]');
    expect(links.length).toBe(hrefs.length);
    expect(hrefs[0]).toBe(googleFontHref('Poppins', ['400', '500', '600', '700']));
    expect(hrefs[0]).toMatch(
      /^https:\/\/fonts\.googleapis\.com\/css2\?family=Poppins:wght@400;500;600;700&display=swap$/,
    );
  });
  it('enabled:false et resolveHref:null ne chargent rien ; resolveHref permet l’auto-hébergement', () => {
    expect(loadThemeFonts(styles(), { enabled: false })).toEqual([]);
    expect(loadThemeFonts(styles(), { resolveHref: () => null })).toEqual([]);
    expect(document.head.querySelectorAll('link').length).toBe(0);
    loadThemeFonts(styles(), { resolveHref: (f) => `/fonts/${f}.css` });
    expect(document.head.querySelector('link')?.getAttribute('href')).toBe('/fonts/Poppins.css');
  });
  it('le runtime charge les polices à apply() et les retire à destroy()', () => {
    const rt = new ThemeStylesRuntime();
    rt.apply(styles());
    expect(document.head.querySelector('link[data-egen-theme-font="Poppins"]')).not.toBeNull();
    expect(rt.getFontHrefs().length).toBeGreaterThan(0);
    rt.destroy();
    expect(document.head.querySelector('link[data-egen-theme-font]')).toBeNull();
  });
});
