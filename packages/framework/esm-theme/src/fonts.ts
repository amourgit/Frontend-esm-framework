/**
 * Polices du thème : un thème qui nomme « Poppins » ne change rien à l'écran tant que la police n'est pas chargée.
 * Ce module déduit les familles à charger de TOUT le document (clés `font-*` de chaque mode, y compris inconnues, et
 * `tokens.typography.fontFamily.*`) et injecte une feuille Google Fonts par famille (une famille inconnue de Google
 * ne bloque pas les autres). Les polices système et génériques ne déclenchent rien.
 *
 * Réseau : uniquement `fonts.googleapis.com/css2` avec un nom de famille validé et encodé ; un résolveur
 * (`resolveHref`) permet d'héberger les polices soi-même (CSP stricte, mode natif, hors-ligne).
 */
import type { ThemeStyles } from './theme-styles.js';
import { flatten, getPath, isPlainObject } from './skeleton/object-path.js';

export type FontHrefResolver = (family: string, weights: readonly string[]) => string | null;

export interface ThemeFontOptions {
  /** `false` : ne rien charger. Défaut : Google Fonts. */
  enabled?: boolean;
  /** Renvoie l'URL de la feuille de style d'une famille (ou `null` pour ne pas la charger). */
  resolveHref?: FontHrefResolver;
  /** Graisses demandées en plus de celles du thème. Défaut : 400, 500, 600, 700. */
  baseWeights?: readonly string[];
  /** Plafond de familles chargées. Défaut : 8. */
  maxFamilies?: number;
}

const GENERIC = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'emoji',
  'math',
  'fangsong',
  'inherit',
  'initial',
  'unset',
  'revert',
]);
const SYSTEM = new Set([
  'arial',
  'helvetica',
  'helvetica neue',
  'times',
  'times new roman',
  'georgia',
  'courier',
  'courier new',
  'verdana',
  'tahoma',
  'trebuchet ms',
  'impact',
  'segoe ui',
  'segoe ui emoji',
  'segoe ui symbol',
  '-apple-system',
  'blinkmacsystemfont',
  'menlo',
  'monaco',
  'consolas',
  'sf mono',
  'sfmono-regular',
  'lucida console',
  'apple color emoji',
  'noto color emoji',
  'liberation mono',
  'dejavu sans mono',
  'cambria',
  'calibri',
  'candara',
  'palatino',
  'palatino linotype',
  'book antiqua',
  'garamond',
  'lucida sans',
  'lucida grande',
  'gill sans',
  'optima',
  'rockwell',
  'baskerville',
  'didot',
]);
const FAMILY_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,63}$/;
const WEIGHT_RE = /^[1-9]00$/;

/** Découpe une liste `font-family` sur les virgules hors guillemets. */
function splitFamilies(value: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quote = '';
  for (const ch of value) {
    if (quote) {
      if (ch === quote) quote = '';
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out
    .map((s) =>
      s
        .trim()
        .replace(/^["']|["']$/g, '')
        .trim(),
    )
    .filter(Boolean);
}

/** Familles à charger : la police principale de chaque pile `font-*` (ordre d'apparition, sans doublon). */
export function extractFontFamilies(styles: Pick<ThemeStyles, 'light' | 'dark' | 'tokens'>, max = 8): string[] {
  const values: string[] = [];
  for (const mode of [styles.light, styles.dark]) {
    for (const [key, value] of Object.entries(mode ?? {}))
      if (key.startsWith('font-') && typeof value === 'string') values.push(value);
  }
  const families = getPath(styles.tokens, ['typography', 'fontFamily']);
  for (const leaf of flatten(families)) if (typeof leaf.value === 'string') values.push(leaf.value);

  // Une pile = une police principale ; les suivantes ne sont que des replis (pas de requête réseau pour elles).
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const primary = splitFamilies(value).find((name) => {
      const lower = name.toLowerCase();
      return !name.startsWith('var(') && !GENERIC.has(lower) && !SYSTEM.has(lower) && FAMILY_RE.test(name);
    });
    if (!primary || seen.has(primary.toLowerCase())) continue;
    seen.add(primary.toLowerCase());
    out.push(primary);
    if (out.length >= max) break;
  }
  return out;
}

/** Graisses numériques déclarées par le thème (`typography.fontWeight.*`, `typography.scale.*.weight`). */
export function extractFontWeights(
  styles: Pick<ThemeStyles, 'tokens'>,
  base: readonly string[] = ['400', '500', '600', '700'],
): string[] {
  const set = new Set(base);
  const typo = getPath(styles.tokens, ['typography']);
  if (isPlainObject(typo)) {
    for (const leaf of flatten(typo)) {
      const last = leaf.path[leaf.path.length - 1];
      const inWeights = leaf.path.includes('fontWeight') || last === 'weight';
      const v = String(leaf.value);
      if (inWeights && WEIGHT_RE.test(v)) set.add(v);
    }
  }
  return [...set].sort();
}

export const googleFontHref = (family: string, weights: readonly string[]): string =>
  `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}${
    weights.length ? `:wght@${weights.join(';')}` : ''
  }&display=swap`;

const slug = (family: string) => family.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/**
 * Injecte une `<link rel="stylesheet">` par famille (idempotent : même famille = même élément). Si les graisses demandées
 * ne sont pas toutes proposées (Google répond 400), une seconde tentative charge la famille sans axe de graisse.
 * Renvoie les URL demandées (pour le cache de démarrage).
 */
export function loadThemeFonts(
  styles: Pick<ThemeStyles, 'light' | 'dark' | 'tokens'>,
  options: ThemeFontOptions = {},
  doc: Document | null = typeof document === 'undefined' ? null : document,
): string[] {
  if (options.enabled === false) return [];
  const weights = extractFontWeights(styles, options.baseWeights);
  const resolve = options.resolveHref ?? googleFontHref;
  const hrefs: string[] = [];
  for (const family of extractFontFamilies(styles, options.maxFamilies ?? 8)) {
    const href = resolve(family, weights);
    if (!href) continue;
    hrefs.push(href);
    if (!doc) continue;
    const id = `egen-theme-font-${slug(family)}`;
    // Lien déjà posé par le script de démarrage du shell (même URL) : on l'adopte au lieu d'en créer un second.
    const early = Array.from(doc.querySelectorAll('link[data-egen-theme-font]')).find(
      (l) => l.getAttribute('href') === href,
    );
    if (early) {
      if (!early.id) early.id = id;
      early.setAttribute('data-egen-theme-font', family);
      continue;
    }
    const existing = doc.getElementById(id) as HTMLLinkElement | null;
    if (existing?.getAttribute('href') === href) continue;
    const link = existing ?? doc.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.setAttribute('data-egen-theme-font', family);
    link.href = href;
    if (!options.resolveHref) {
      link.onerror = () => {
        link.onerror = null;
        link.href = googleFontHref(family, []);
      };
    }
    if (!existing) doc.head.appendChild(link);
  }
  // Polices d'un thème précédent qui ne sont plus demandées.
  doc?.querySelectorAll('link[data-egen-theme-font]').forEach((l) => {
    if (!hrefs.includes(l.getAttribute('href') ?? '')) l.remove();
  });
  return hrefs;
}
