import { afterEach, describe, expect, it } from 'vitest';
import presets from './__fixtures__/tweakcn-presets.json';
import { configureThemePolicy, DEFAULT_THEME_POLICY, getThemePolicy, resetThemePolicy } from './policy.js';
import {
  canonicalizeThemeStyles,
  defaultThemeStyles,
  extensionsOf,
  validateThemeStyles,
  type ThemeStyles,
} from './theme-styles.js';
import { buildEgenTokensDocument, parseEgenTokensDocument } from './skeleton/document.js';
import { resolveTheme } from './skeleton/resolve.js';
import { getTokenVars } from './skeleton/css-vars.js';
import { validateTokens } from './skeleton/safety.js';

afterEach(() => resetThemePolicy());

const base = (extra: Record<string, unknown> = {}): ThemeStyles =>
  ({ light: { ...defaultThemeStyles.light }, dark: { ...defaultThemeStyles.dark }, ...extra }) as ThemeStyles;
const errorsOf = (s: unknown) => validateThemeStyles(s).errors;

describe('politique : groupes de tokens personnalisés', () => {
  it('par défaut un groupe hors catalogue est CONSERVÉ avec un avertissement (le thème reste valide)', () => {
    const r = validateThemeStyles(
      base({ tokens: { brand: { logo: { height: '32px' } }, motion: { duration: { fast: '80ms' } } } }),
    );
    expect(r.valid).toBe(true);
    expect(r.warnings.join(' ')).toMatch(/tokens\.brand : groupe personnalisé/);
  });

  it('un groupe personnalisé produit ses variables CSS (--<groupe>-<chemin>) comme les autres', () => {
    const vars = Object.fromEntries(getTokenVars(base({ tokens: { brand: { logo: { height: '32px' } } } })));
    expect(vars['--brand-logo-height']).toBe('32px');
  });

  it("politique « reject » : l'ancien comportement strict", () => {
    configureThemePolicy({ unknownTokenGroups: 'reject' });
    expect(errorsOf(base({ tokens: { brand: { a: '1px' } } })).join(' ')).toMatch(/groupe inconnu/);
  });

  it('groupes déclarés par le déploiement : connus, sans avertissement', () => {
    configureThemePolicy({ unknownTokenGroups: 'reject', extraTokenGroups: ['brand'] });
    const r = validateThemeStyles(base({ tokens: { brand: { a: '1px' } } }));
    expect(r.valid).toBe(true);
    expect(r.warnings.join(' ')).not.toMatch(/groupe personnalisé/);
  });

  it('sécurité inchangée pour un groupe personnalisé : collision de variable, grammaire, structure', () => {
    expect(errorsOf(base({ tokens: { sidebar: { primary: '#fff' } } })).join(' ')).toMatch(/variable réservée/);
    expect(errorsOf(base({ tokens: { brand: { a: 'url(javascript:alert(1))' } } })).length).toBeGreaterThan(0);
    expect(errorsOf(base({ tokens: { brand: 'x' } })).join(' ')).toMatch(/doit être un objet/);
    expect(errorsOf(base({ tokens: { 'bad name': { a: '1px' } } })).length).toBeGreaterThan(0);
  });

  it("les surcharges d'un utilisateur restent strictes (aucun groupe hors catalogue par défaut)", () => {
    expect(validateTokens({ brand: { a: '1px' } }).errors.join(' ')).toMatch(/groupe inconnu/);
  });

  it('plafonds configurables dans des limites absolues', () => {
    configureThemePolicy({ maxTokenLeaves: 2 });
    expect(errorsOf(base({ tokens: { brand: { a: '1px', b: '2px', c: '3px' } } })).join(' ')).toMatch(
      /trop de tokens \(2 max\)/,
    );
    expect(() => configureThemePolicy({ maxTokenLeaves: 10_000_000 })).toThrow();
    expect(() => configureThemePolicy({ extraTokenGroups: ['bad name'] })).toThrow();
    expect(getThemePolicy().maxTokenDepth).toBe(DEFAULT_THEME_POLICY.maxTokenDepth);
  });

  it('tokens.meta : structure libre (JSON pur, borné) dans un document ; simple seulement côté surcharges', () => {
    const meta = { owner: { team: 'design', contacts: ['a@x.org'] }, notes: 'ok' };
    expect(validateThemeStyles(base({ tokens: { meta } })).valid).toBe(true);
    expect(validateTokens({ meta }).errors.join(' ')).toMatch(/valeurs simples/);
    configureThemePolicy({ maxMetaBytes: 10 });
    expect(errorsOf(base({ tokens: { meta } })).join(' ')).toMatch(/trop volumineux/);
  });
});

describe("clés d'extension de premier niveau", () => {
  const ext = { billing: { plan: 'pro', seats: 12 }, 'x-tenant': ['a', 'b'] };

  it('conservées avec avertissement ; noms et contenu contrôlés', () => {
    const r = validateThemeStyles(base(ext));
    expect(r.valid).toBe(true);
    expect(r.warnings.join(' ')).toMatch(/billing/);
    expect(errorsOf(base({ 'Bad Key': 1 })).join(' ')).toMatch(/nom de clé d'extension invalide/);
    expect(errorsOf(base({ ok: { fn: () => 1 } })).join(' ')).toMatch(/type non JSON/);
    configureThemePolicy({ maxExtensionBytes: 20 });
    expect(errorsOf(base(ext)).join(' ')).toMatch(/trop volumineuses/);
  });

  it("comptent dans l'empreinte ; absentes, l'empreinte est identique à celle d'avant", () => {
    const plain = base();
    expect(canonicalizeThemeStyles(plain)).not.toContain('extensions');
    expect(canonicalizeThemeStyles(base(ext))).not.toBe(canonicalizeThemeStyles(plain));
    expect(canonicalizeThemeStyles(base({ billing: { seats: 13 } }))).not.toBe(
      canonicalizeThemeStyles(base({ billing: { seats: 12 } })),
    );
    expect(canonicalizeThemeStyles(base({ b: 1, a: 2 }))).toBe(canonicalizeThemeStyles(base({ a: 2, b: 1 })));
  });

  it('traversent le document egen-tokens.json (export puis import) sans perte', () => {
    const styles = base({ ...ext, tokens: { brand: { logo: { height: '32px' } } } });
    const doc = buildEgenTokensDocument(styles);
    expect(doc.extensions).toEqual(ext);
    const parsed = parseEgenTokensDocument(JSON.parse(JSON.stringify(doc)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(extensionsOf(parsed.styles)).toEqual(ext);
    expect((parsed.styles.tokens as Record<string, unknown>).brand).toEqual({ logo: { height: '32px' } });
    expect(resolveTheme(parsed.styles).tokens.brand).toEqual({ logo: { height: '32px' } });
  });
});

describe('les thèmes existants de Tweakcn restent valides et inchangés', () => {
  it("toutes les presets : valides, sans nouvel avertissement de groupe ou d'extension", () => {
    const list = Object.values(presets as unknown as Record<string, ThemeStyles>).map((styles) => ({ styles }));
    expect(list.length).toBeGreaterThan(30);
    for (const p of list) {
      const r = validateThemeStyles(p.styles);
      expect(r.valid).toBe(true);
      expect(r.warnings.join(' ')).not.toMatch(/groupe personnalisé|extension/);
    }
  });
});

describe('les puits acceptent un thème de confiance personnalisé (CSS, DTCG, runtime), sans rien perdre', () => {
  const styles = (): ThemeStyles =>
    base({
      tokens: { brand: { logo: { height: '32px' } }, motion: { duration: { fast: '80ms' } } },
      billing: { seats: 12 },
    });

  it('CSS « complete » : le groupe personnalisé produit sa variable', async () => {
    const { themeStylesToCss } = await import('./theme-styles');
    expect(themeStylesToCss(styles(), { scope: 'complete' })).toContain('--brand-logo-height: 32px');
  });

  it('DTCG : aller-retour du groupe personnalisé', async () => {
    const { themeStylesToDtcg, themeTokensToDtcg, dtcgToThemeStyles } = await import('./dtcg');
    const s = styles();
    const back = dtcgToThemeStyles({
      light: themeStylesToDtcg(s, 'light'),
      dark: themeStylesToDtcg(s, 'dark'),
      tokens: themeTokensToDtcg(s),
    });
    expect(back.warnings.join(' ')).not.toMatch(/tokens ignorés/);
    expect((back.styles.tokens as Record<string, unknown>)?.brand).toEqual({ logo: { height: '32px' } });
    // Le DTCG ne porte que couleurs et tokens : les clés d'extension voyagent par egen-tokens.json / l'API (voir docs).
    expect(Object.keys(extensionsOf(back.styles))).toEqual([]);
  });

  it('runtime : un thème de base personnalisé est appliqué ; une surcharge hors catalogue reste refusée', async () => {
    const { assertSafeThemeStyles } = await import('./theme-styles');
    expect(() => assertSafeThemeStyles(styles())).not.toThrow();
    expect(() => validateTokensStrict({ brand: { a: '1px' } })).toThrow(/groupe inconnu/);
  });
});

function validateTokensStrict(tokens: Record<string, unknown>) {
  const r = validateTokens(tokens, 'tokens');
  if (r.errors.length) throw new Error(r.errors[0]);
}
