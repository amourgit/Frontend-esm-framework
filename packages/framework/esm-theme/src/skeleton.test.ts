import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import golden from './__fixtures__/egen-skeleton-golden.json';
import presets from './__fixtures__/tweakcn-presets.json';
import { dtcgToThemeStyles, themeStylesToDtcg, themeTokensToDtcg } from './dtcg.js';
import { ThemeStylesRuntime } from './theme-styles-runtime.js';
import {
  canonicalizeThemeStyles,
  defaultThemeStyles,
  diffThemeStyles,
  themeStylesToCss,
  themeStylesToVariables,
  validateThemeStyles,
  type ThemeStyles,
} from './theme-styles.js';
import { getTokenDefinitions } from './skeleton/catalog.js';
import { getExtendedColorVars, getTokenVars } from './skeleton/css-vars.js';
import { DERIVED_COLOR_KEYS } from './skeleton/derive.js';
import { buildEgenTokensDocument, minimizeStyles, parseEgenTokensDocument } from './skeleton/document.js';
import { flatten, getPath, treeEquals } from './skeleton/object-path.js';
import { resolveTheme } from './skeleton/resolve.js';
import { assertSafeTokens, validateTokens } from './skeleton/safety.js';

type GoldenTheme = { styles: ThemeStyles; documentSha: string; variablesSha: string };
const themes = golden.themes as unknown as Record<string, GoldenTheme>;
const NAMES = Object.keys(themes);

/** Même canonisation que scripts/export-parity-fixtures.ts de Tweakcn. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, (v as Record<string, unknown>)[k]]),
        )
      : v,
  );
const sha = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex');
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const base = (): ThemeStyles => clone(defaultThemeStyles);

describe('parité avec Tweakcn (fixtures générées par son résolveur)', () => {
  it('couvre les 43 thèmes intégrés', () => {
    expect(NAMES).toHaveLength(43);
    expect(golden.schema).toBe('1.0.0');
  });

  it.each(NAMES)('« %s » : le document egen-tokens.json et les variables sont identiques', (name) => {
    const { styles, documentSha, variablesSha } = themes[name];
    expect(sha(buildEgenTokensDocument(styles, { name })), `${name} document`).toBe(documentSha);
    const variables = {
      light: Object.fromEntries(getExtendedColorVars(styles, 'light')),
      dark: Object.fromEntries(getExtendedColorVars(styles, 'dark')),
      tokens: Object.fromEntries(getTokenVars(styles)),
    };
    expect(sha(variables), `${name} variables`).toBe(variablesSha);
  });

  it.each(Object.keys(golden.documents))('document complet « %s » identique valeur par valeur', (name) => {
    const entry = (golden.documents as unknown as Record<string, { document: unknown; variables: unknown }>)[name];
    const styles = themes[name].styles;
    expect(canonical(buildEgenTokensDocument(styles, { name }))).toBe(canonical(entry.document));
  });

  it('le catalogue de tokens est identique (id, variable CSS, groupe, type, défaut)', () => {
    const mine = getTokenDefinitions().map((d) => ({
      id: d.id,
      cssVar: d.cssVar,
      group: d.group,
      kind: d.kind,
      optional: d.optional ?? false,
      defaultValue: d.defaultValue,
    }));
    expect(mine).toEqual(golden.catalog);
  });
});

describe('compatibilité v1', () => {
  it('les 42 thèmes Tweakcn historiques restent valides, sans nouvel avertissement', () => {
    for (const [name, styles] of Object.entries(presets as unknown as Record<string, ThemeStyles>)) {
      const r = validateThemeStyles(styles);
      expect(r.valid, name).toBe(true);
    }
  });

  it("l'empreinte d'un thème sans tokens est inchangée (aucune nouvelle version fantôme)", () => {
    const styles = base();
    const sort = (o: Record<string, string>) =>
      Object.fromEntries(
        Object.keys(o)
          .sort()
          .map((k) => [k, o[k]]),
      );
    expect(canonicalizeThemeStyles(styles)).toBe(
      JSON.stringify({ light: sort(styles.light), dark: sort(styles.dark) }),
    );
    expect(canonicalizeThemeStyles({ ...styles, tokens: {} })).toBe(canonicalizeThemeStyles(styles));
  });

  it("un changement de tokens change l'empreinte (avant : ignoré silencieusement)", () => {
    const a = base();
    const b = { ...base(), tokens: { motion: { duration: { fast: '80ms' } } } };
    expect(canonicalizeThemeStyles(a)).not.toBe(canonicalizeThemeStyles(b));
    // indépendant de l'ordre des clés
    const c = { ...base(), tokens: { layout: { header: { height: '5rem' }, sidebar: { width: '18rem' } } } };
    const d = { ...base(), tokens: { layout: { sidebar: { width: '18rem' }, header: { height: '5rem' } } } };
    expect(canonicalizeThemeStyles(c)).toBe(canonicalizeThemeStyles(d));
  });

  it('le diff signale les tokens ajoutés, retirés et modifiés', () => {
    const a = { ...base(), tokens: { motion: { duration: { fast: '80ms', slow: '600ms' } } } };
    const b = { ...base(), tokens: { motion: { duration: { fast: '90ms' } }, zIndex: { modal: 450 } } };
    const d = diffThemeStyles(a, b);
    expect(d.changed).toEqual([{ path: 'tokens.motion.duration.fast', from: '80ms', to: '90ms' }]);
    expect(d.added).toEqual(['tokens.zIndex.modal']);
    expect(d.removed).toEqual(['tokens.motion.duration.slow']);
    expect(diffThemeStyles(base(), base()).identical).toBe(true);
  });
});

describe('validation et sécurité des tokens', () => {
  const ok = (tokens: unknown) => validateTokens(tokens).errors;

  it('accepte des tokens partiels valides de tous les types', () => {
    expect(
      ok({
        motion: { duration: { fast: '80ms' }, easing: { spring: 'cubic-bezier(0.3, 1.5, 0.6, 1)' } },
        layout: { sidebar: { width: '18rem', position: 'right' }, header: { sticky: false } },
        zIndex: { modal: 450 },
        typography: {
          fontFamily: { heading: "Georgia, 'Times New Roman', serif" },
          fontSize: { base: { size: 'calc(1rem + 1px)' } },
        },
        palette: { primary: { '500': 'oklch(0.5 0.2 280)' } },
        shadow: { override: { md: '0 4px 0 0 oklch(0 0 0 / 0.5)' } },
        radius: { md: 'calc(var(--radius) - 2px)' },
      }),
    ).toEqual([]);
  });

  it('refuse un groupe inconnu et une structure invalide', () => {
    expect(ok({ primary: { x: '1' } })[0]).toMatch(/groupe inconnu/);
    expect(ok('x')[0]).toMatch(/doit être un objet/);
    expect(ok({ motion: 'x' })[0]).toMatch(/doit être un objet/);
  });

  it('refuse les tokens dont la variable CSS écraserait une couleur ou une ombre du thème (contournement de la politique)', () => {
    expect(ok({ border: { subtle: '1px' } })[0]).toMatch(/variable réservée --border-subtle/);
    expect(ok({ shadow: { md: '0 0 0 0 red' } })[0]).toMatch(/variable réservée --shadow-md/);
    expect(ok({ radius: { md: '4px' } })).toEqual([]); // --radius-md n'est pas réservée : l'échelle de radius est un token
  });

  it('refuse toute injection CSS dans une valeur', () => {
    for (const value of [
      '1rem; --primary: red',
      'red } body { display:none',
      'url(https://x/y)',
      '1rem /* x */',
      '</style>',
      'a\\b',
      '@import x',
    ]) {
      expect(ok({ layout: { sidebar: { width: value } } }).length, value).toBeGreaterThan(0);
      expect(ok({ typography: { fontFamily: { body: value } } }).length, value).toBeGreaterThan(0);
    }
  });

  it('grammaire par type : durée, easing, couleur, enum, nombre', () => {
    expect(ok({ motion: { duration: { fast: 'vite' } } })[0]).toMatch(/durée/);
    expect(ok({ motion: { easing: { in: 'zigzag' } } })[0]).toMatch(/accélération/);
    expect(ok({ palette: { primary: { '500': 'pas-une-couleur-x1' } } })[0]).toMatch(/couleur/);
    expect(ok({ layout: { sidebar: { position: 'top' } } })[0]).toMatch(/parmi/);
    expect(ok({ zIndex: { modal: Number.POSITIVE_INFINITY } })[0]).toMatch(/nombre fini/);
    expect(ok({ zIndex: { modal: null } })[0]).toMatch(/nulle/);
  });

  it('borne la profondeur, le nombre de tokens et les noms', () => {
    // Plafonds par défaut de la politique : profondeur 8, 4000 feuilles (configurables, voir policy.ts).
    expect(ok({ component: { a: { b: { c: { d: { e: { f: { g: { h: '1rem' } } } } } } } } })[0]).toMatch(
      /trop profond/,
    );
    expect(ok({ component: { a: { b: { c: { d: { e: '1rem' } } } } } })).toEqual([]);
    expect(ok({ component: { 'a b': '1rem' } })[0]).toMatch(/nom de token invalide/);
    const many = Object.fromEntries(Array.from({ length: 4100 }, (_, i) => [`t${i}`, '1rem']));
    expect(ok({ component: many })[0]).toMatch(/trop de tokens/);
  });

  it('un token inconnu dans un groupe connu est conservé avec un avertissement', () => {
    const v = validateTokens({ typography: { scale: { hero: { size: '5rem' } } } });
    expect(v.errors).toEqual([]);
    expect(v.warnings[0]).toMatch(/token inconnu/);
  });

  it('meta : structure simple seulement', () => {
    expect(ok({ meta: { name: 'x', version: '1.0.0' } })).toEqual([]);
    expect(ok({ meta: { nested: { a: 1 } } })[0]).toMatch(/valeurs simples/);
  });

  it('validateThemeStyles : tokens validés, couleurs étendues strictes, plus de clé « tokens » ignorée', () => {
    const good = { ...base(), tokens: { motion: { duration: { fast: '80ms' } } } };
    (good.light as Record<string, string>).overlay = 'oklch(0 0 0 / 0.5)';
    const r = validateThemeStyles(good);
    expect(r.valid).toBe(true);
    expect(r.warnings.join()).not.toMatch(/tokens|overlay/);

    const bad = { ...base(), tokens: { motion: { duration: { fast: '80ms; x' } } } };
    expect(validateThemeStyles(bad).valid).toBe(false);
    const badColor = base();
    (badColor.light as Record<string, string>).success = 'url(https://x)';
    expect(validateThemeStyles(badColor).errors.join()).toMatch(/light\.success/);
    expect(() => assertSafeTokens({ motion: { duration: { fast: '1ms; x' } } })).toThrow();
  });
});

describe('sortie CSS', () => {
  it('standard : seules les 44 variables historiques (inchangé) ; complete : + couleurs étendues et tokens résolus', { timeout: 20000 }, () => {
    const styles = base();
    const names = (scope: 'standard' | 'complete') =>
      themeStylesToVariables(styles, 'light', { scope }).map(([n]) => n);
    expect(themeStylesToVariables(styles, 'light')).toEqual(
      themeStylesToVariables(styles, 'light', { scope: 'standard' }),
    );
    expect(names('standard')).not.toContain('success');
    for (const key of DERIVED_COLOR_KEYS) expect(names('complete'), key).toContain(key);
    for (const def of getTokenDefinitions().filter((d) => !d.optional))
      expect(names('complete'), def.cssVar).toContain(def.cssVar.slice(2));
    // les tokens ne sont émis qu'une fois (bloc clair)
    expect(
      themeStylesToVariables(styles, 'dark', { scope: 'complete' }).some(([n]) => n === 'motion-duration-fast'),
    ).toBe(false);
  });

  it('les couleurs dérivées suivent le thème ; une valeur personnalisée gagne', () => {
    const violet = (presets as unknown as Record<string, ThemeStyles>)['violet-bloom'];
    const vars = Object.fromEntries(themeStylesToVariables(violet, 'light', { scope: 'complete' }));
    expect(vars['primary-hover']).not.toBe(
      Object.fromEntries(themeStylesToVariables(base(), 'light', { scope: 'complete' }))['primary-hover'],
    );
    const custom = clone(violet);
    (custom.light as Record<string, string>).success = '#123456';
    expect(Object.fromEntries(themeStylesToVariables(custom, 'light', { scope: 'complete' })).success).toBe('#123456');
  });

  it("l'alpha est conservé dans tous les formats ; l'ombre l'ignore (portée par shadow-opacity)", () => {
    const css = (fmt: 'raw' | 'hsl' | 'oklch' | 'hex' | 'rgb') =>
      themeStylesToCss(base(), { colorFormat: fmt, scope: 'complete' });
    expect(css('hsl')).toMatch(/--overlay: hsl\(0 0% 0% \/ 0\.45\);/);
    expect(css('oklch')).toMatch(/--overlay: oklch\(0 0 0 \/ 0\.45\);/);
    expect(css('hex')).toMatch(/--overlay: #00000073;/);
    expect(css('rgb')).toMatch(/--overlay: rgba\(0, 0, 0, 0\.45\);/);
    const translucentShadow = base();
    (translucentShadow.light as Record<string, string>)['shadow-color'] = 'rgba(29,161,242,0.15)';
    expect(themeStylesToCss(translucentShadow)).toMatch(/--shadow-md: [^;]*hsl\(\d[\d. %]*\/ 0\.\d\d\)/); // une seule opacité, pas « / 0.15 / 0.xx »
    expect(themeStylesToCss(translucentShadow)).not.toMatch(/\/ 0\.15 \//);
  });

  it('les ombres imposées par le thème remplacent le calcul', () => {
    const styles = { ...base(), tokens: { shadow: { override: { md: '0 4px 0 0 oklch(0 0 0 / 0.5)' } } } };
    expect(themeStylesToCss(styles)).toContain('--shadow-md: 0 4px 0 0 oklch(0 0 0 / 0.5);');
  });

  it('refuse d’écrire du CSS pour des tokens dangereux (le CSS est le puits)', () => {
    const evil = { ...base(), tokens: { layout: { sidebar: { width: '1rem; } body { x: y' } } } } as ThemeStyles;
    expect(() => themeStylesToCss(evil, { scope: 'complete' })).toThrow();
  });
});

describe('document egen-tokens.json', () => {
  it.each(NAMES)('« %s » : aller-retour sans perte, forme minimale retrouvée', (name) => {
    const styles = themes[name].styles;
    const parsed = parseEgenTokensDocument(JSON.parse(JSON.stringify(buildEgenTokensDocument(styles, { name }))));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.extendedCount + parsed.tokenCount).toBe(0);
    const a = resolveTheme(styles);
    const b = resolveTheme(parsed.styles);
    expect(treeEquals(a.light, b.light) && treeEquals(a.dark, b.dark) && treeEquals(a.tokens, b.tokens)).toBe(true);
  });

  it('les vraies personnalisations survivent ; un document partiel est accepté ; le reste est invalide', () => {
    const styles = { ...clone(themes['violet-bloom'].styles), tokens: { motion: { duration: { fast: '70ms' } } } };
    (styles.light as Record<string, string>).success = '#10002b';
    const parsed = parseEgenTokensDocument(JSON.parse(JSON.stringify(buildEgenTokensDocument(styles))));
    expect(parsed.ok && parsed.styles.tokens).toEqual({ motion: { duration: { fast: '70ms' } } });
    expect(parsed.ok && (parsed.styles.light as Record<string, string>).success).toBe('#10002b');
    expect(parsed.ok && (parsed.styles.light as Record<string, string>)['success-hover']).toBeUndefined();
    expect(parseEgenTokensDocument({ tokens: { motion: { duration: { fast: '60ms' } } } }).ok).toBe(true);
    expect(parseEgenTokensDocument({}).ok).toBe(false);
    expect(parseEgenTokensDocument({ light: { primary: 3 } }).ok).toBe(false);
  });

  it('minimizeStyles retire exactement ce qui est dérivable', () => {
    const full = clone(themes.default.styles);
    const resolved = resolveTheme(full);
    Object.assign(full.light, Object.fromEntries(DERIVED_COLOR_KEYS.map((k) => [k, resolved.light[k]])));
    expect(Object.keys(minimizeStyles(full).light)).toHaveLength(44);
  });
});

describe('projection DTCG du squelette', () => {
  const styles = (): ThemeStyles => {
    const s = clone(themes['violet-bloom'].styles);
    (s.light as Record<string, string>).success = '#10002b';
    (s.dark as Record<string, string>).overlay = 'oklch(0 0 0 / 0.8)';
    s.tokens = {
      motion: { duration: { fast: '70ms' } },
      zIndex: { modal: 450 },
      layout: { header: { sticky: false } },
      palette: { primary: { '500': '#ff0000' } },
    };
    return s;
  };

  it('projection fidèle (stockée) : relecture exacte, couleurs étendues dans le groupe color, tokens typés', () => {
    const s = styles();
    const light = themeStylesToDtcg(s, 'light');
    const dark = themeStylesToDtcg(s, 'dark');
    const tokens = themeTokensToDtcg(s);
    expect((light.color as Record<string, { $value: string }>).success.$value).toBe('#10002b');
    expect((light as Record<string, unknown>).custom).toBeUndefined();
    expect(getPath(tokens, ['motion', 'duration', 'fast'])).toEqual({ $value: '70ms', $type: 'duration' });
    expect(getPath(tokens, ['zIndex', 'modal'])).toEqual({ $value: 450, $type: 'number' });
    expect(getPath(tokens, ['palette', 'primary', '500'])).toEqual({ $value: '#ff0000', $type: 'color' });
    expect(getPath(tokens, ['typography', 'fontFamily', 'heading'])).toBeUndefined(); // non renseigné : pas dans la projection fidèle

    const back = dtcgToThemeStyles({ light, dark, tokens });
    expect(back.warnings).toEqual([]);
    expect(back.styles).toEqual(s);
  });

  it('projection résolue : tout le squelette (couleurs étendues dérivées, tokens par défaut)', () => {
    const s = styles();
    const light = themeStylesToDtcg(s, 'light', { resolved: true });
    const tokens = themeTokensToDtcg(s, { resolved: true });
    for (const key of DERIVED_COLOR_KEYS) expect((light.color as Record<string, unknown>)[key], key).toBeDefined();
    expect(flatten(tokens).filter((l) => String(l.path[l.path.length - 1]) === '$value').length).toBeGreaterThan(380);
    expect(getPath(tokens, ['typography', 'fontWeight', 'bold'])).toEqual({ $value: '700', $type: 'fontWeight' });
    expect(getPath(tokens, ['typography', 'fontFamily', 'code'])).toEqual({
      $value: 'var(--font-mono)',
      $type: 'fontFamily',
    });
  });

  it('un DTCG externe est revérifié : valeur dangereuse retirée, collision refusée', () => {
    const hostile = {
      layout: { sidebar: { width: { $value: '1rem; } body {' } } },
      motion: { duration: { fast: { $value: '90ms', $type: 'duration' } } },
    };
    const r = dtcgToThemeStyles({ tokens: hostile as never });
    expect(r.styles.tokens).toEqual({ motion: { duration: { fast: '90ms' } } });
    expect(r.warnings.join()).toMatch(/layout\.sidebar\.width/);
    const collision = dtcgToThemeStyles({ tokens: { border: { subtle: { $value: '1px' } } } as never });
    expect(collision.styles.tokens).toBeUndefined();
    expect(collision.warnings.join()).toMatch(/--border-subtle/);
  });
});

describe('runtime', () => {
  const root = () => document.head.querySelector('#egen-theme')?.textContent ?? '';
  const setup = (opts = {}) => new ThemeStylesRuntime({ root: document.documentElement, ...opts });

  it('applique par défaut le squelette complet (couleurs étendues + tokens), « standard » reste possible', () => {
    const rt = setup();
    rt.apply({ ...base(), tokens: { motion: { duration: { fast: '70ms' } } } }, 'light');
    expect(root()).toContain('--primary-hover:');
    expect(root()).toContain('--motion-duration-fast: 70ms;');
    expect(root()).toContain('--typography-font-size-xs-size: 0.75rem;');
    rt.destroy();
    const std = setup({ scope: 'standard' });
    std.apply(base(), 'light');
    expect(root()).not.toContain('--primary-hover');
    std.destroy();
  });

  it('getResolved lit une valeur sans relire le CSS', () => {
    const rt = setup();
    expect(rt.getResolved()).toBeNull();
    rt.apply({ ...base(), tokens: { layout: { sidebar: { width: '19rem' } } } });
    expect(getPath(rt.getResolved()!.tokens, ['layout', 'sidebar', 'width'])).toBe('19rem');
    expect(getPath(rt.getResolved()!.tokens, ['layout', 'sidebar', 'collapsedWidth'])).toBe('4rem');
    rt.destroy();
  });

  it('refuse un thème avec des tokens dangereux avant toute écriture', () => {
    const rt = setup();
    expect(() => rt.apply({ ...base(), tokens: { layout: { sidebar: { width: 'x; y' } } } })).toThrow();
    expect(root()).toBe('');
    rt.destroy();
  });

  it('surcharges : tokens et couleurs étendues, globaux ou limités à une zone', () => {
    const rt = setup();
    rt.apply(base());
    rt.setOverride('perso', {
      light: { success: '#00aa55' },
      dark: { overlay: 'oklch(0 0 0 / 0.9)' },
      tokens: { density: { default: 'compact' }, shadow: { override: { md: '0 1px 0 0 red' } } },
    });
    const css = document.head.querySelector('style[data-egen-override="perso"]')!.textContent!;
    expect(css).toContain('--success: #00aa55;');
    expect(css).toContain('--density-default: compact;');
    expect(css).toContain('--shadow-md: 0 1px 0 0 red;');
    expect(css).toMatch(/\.dark \{\n {2}--overlay: oklch\(0 0 0 \/ 0\.9\);/);
    rt.setOverride('zone', { tokens: { motion: { duration: { fast: '10ms' } } } }, { scope: '.panneau' });
    expect(document.head.querySelector('style[data-egen-override="zone"]')!).toHaveTextContent(
      /\.panneau \{ --motion-duration-fast: 10ms;/,
    );
    expect(() => rt.setOverride('x', { tokens: { border: { subtle: '1px' } } })).toThrow(/réservée/);
    expect(() => rt.setOverride('x', { tokens: { primary: { a: '1' } } })).toThrow(/groupe inconnu/);
    rt.destroy();
  });
});
