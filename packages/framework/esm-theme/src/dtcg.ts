/**
 * Projection DTCG (Design Tokens Community Group) du contrat de thème EGEN.
 *
 * Le document stocké reste le format Tweakcn, sans perte. Le DTCG en est une PROJECTION générée, lisible par Penpot
 * (import/export natif du JSON DTCG) et par Style Dictionary v4 (→ SCSS, TS, Android, Compose, Swift…).
 *
 * Choix : `$value` en chaîne pour les dimensions (forme largement acceptée ; le rapport 2025.10 prévoit un objet
 * { value, unit } et évolue — la version de schéma est portée par `$extensions`). Un jeu de tokens par mode.
 * L'opération inverse (`dtcgToThemeStyles`) est exacte : projeter puis relire redonne le thème d'origine.
 */
import { THEME_COLOR_KEYS, type ThemeMode, type ThemeStyleProps, type ThemeStyles } from './theme-styles.js';
import { themeValueProblem } from './theme-styles.js';
import { coerceTokenValue, getTokenDefinition } from './skeleton/catalog.js';
import { DERIVED_COLOR_KEYS } from './skeleton/derive.js';
import { flatten, isPlainObject, setPath, type TokenTree } from './skeleton/object-path.js';
import { resolveTheme } from './skeleton/resolve.js';
import { documentTokenOptions, tokenValueProblem, validateTokens } from './skeleton/safety.js';

/** Version du document de thème stocké (format Tweakcn, niveau sémantique). */
/**
 * 1 : format Tweakcn (les 44 clés, niveau sémantique). 2 : + couleurs étendues et `tokens` (squelette EGEN).
 * Un document v1 est un document v2 valide : la migration est purement additive (rien à réécrire en base).
 */
export const THEME_SCHEMA_VERSION = 2;
export const SUPPORTED_THEME_SCHEMA_VERSIONS: readonly number[] = [1, 2];

export const DTCG_EXTENSION_KEY = 'com.egen.theme';

export interface DtcgToken {
  $value: string;
  $type?: string;
  $description?: string;
}
export type DtcgGroup = { [name: string]: DtcgToken | DtcgGroup | Record<string, unknown> };

/** Couleurs du contrat : les 32 de Tweakcn + les couleurs étendues du squelette. */
const COLOR_KEYS = new Set<string>([...THEME_COLOR_KEYS, ...DERIVED_COLOR_KEYS]);
/** Correspondance fixe clé du contrat ⇄ chemin DTCG (versionnée dans le code, testée : jamais configurable en production). */
const FIXED_PATHS: Record<string, { path: [string, string]; type: string }> = {
  'shadow-color': { path: ['shadow', 'color'], type: 'color' },
  'font-sans': { path: ['font', 'sans'], type: 'fontFamily' },
  'font-serif': { path: ['font', 'serif'], type: 'fontFamily' },
  'font-mono': { path: ['font', 'mono'], type: 'fontFamily' },
  radius: { path: ['radius', 'default'], type: 'dimension' },
  spacing: { path: ['spacing', 'base'], type: 'dimension' },
  'letter-spacing': { path: ['typography', 'letter-spacing'], type: 'dimension' },
  'shadow-opacity': { path: ['shadow', 'opacity'], type: 'number' },
  'shadow-blur': { path: ['shadow', 'blur'], type: 'dimension' },
  'shadow-spread': { path: ['shadow', 'spread'], type: 'dimension' },
  'shadow-offset-x': { path: ['shadow', 'offset-x'], type: 'dimension' },
  'shadow-offset-y': { path: ['shadow', 'offset-y'], type: 'dimension' },
};
const PATH_TO_KEY = new Map<string, string>(Object.entries(FIXED_PATHS).map(([key, v]) => [v.path.join('.'), key]));

export interface DtcgProjectionOptions {
  /**
   * false (défaut) : projection SANS PERTE du thème tel qu'enregistré (relecture exacte).
   * true : thème RÉSOLU (couleurs étendues dérivées et tokens par défaut inclus) — ce que lisent Penpot / Style Dictionary.
   */
  resolved?: boolean;
}

export function themeStylesToDtcg(
  styles: ThemeStyles,
  mode: ThemeMode,
  options: DtcgProjectionOptions = {},
): DtcgGroup {
  const source: ThemeStyleProps = options.resolved ? resolveTheme(styles)[mode] : (styles[mode] ?? {});
  const out: Record<string, Record<string, unknown>> = {};
  const put = (group: string, name: string, token: DtcgToken) => {
    (out[group] ??= {})[name] = token;
  };
  for (const [key, value] of Object.entries(source)) {
    if (COLOR_KEYS.has(key)) put('color', key, { $value: value, $type: 'color' });
    else if (FIXED_PATHS[key])
      put(FIXED_PATHS[key].path[0], FIXED_PATHS[key].path[1], { $value: value, $type: FIXED_PATHS[key].type });
    else put('custom', key, { $value: value });
  }
  return {
    $extensions: { [DTCG_EXTENSION_KEY]: { schemaVersion: THEME_SCHEMA_VERSION, mode } },
    ...out,
  } as DtcgGroup;
}

export interface DtcgImportResult {
  styles: ThemeStyles;
  warnings: string[];
}

function removeLeaf(tree: TokenTree | undefined, path: string[]): TokenTree | undefined {
  if (!tree) return tree;
  const [head, ...rest] = path;
  const next: TokenTree = { ...tree };
  if (rest.length === 0) delete next[head];
  else if (isPlainObject(next[head])) {
    const child = removeLeaf(next[head] as TokenTree, rest);
    if (child && Object.keys(child).length) next[head] = child;
    else delete next[head];
  }
  return Object.keys(next).length ? next : undefined;
}

const isToken = (v: unknown): v is DtcgToken => !!v && typeof v === 'object' && '$value' in (v as object);

function readMode(set: DtcgGroup | undefined, label: string, warnings: string[]): ThemeStyleProps {
  const props: ThemeStyleProps = {};
  if (!set) return props;
  for (const [group, members] of Object.entries(set)) {
    if (group.startsWith('$')) continue;
    if (!members || typeof members !== 'object' || isToken(members)) {
      warnings.push(`${label}.${group} : groupe attendu`);
      continue;
    }
    for (const [name, token] of Object.entries(members as Record<string, unknown>)) {
      if (!isToken(token)) {
        warnings.push(`${label}.${group}.${name} : jeton attendu (groupes imbriqués non pris en charge)`);
        continue;
      }
      const raw = (token as DtcgToken).$value;
      const value = typeof raw === 'number' ? String(raw) : raw;
      if (typeof value !== 'string') {
        warnings.push(`${label}.${group}.${name} : $value de type non pris en charge (chaîne ou nombre attendu)`);
        continue;
      }
      if (group === 'color' && COLOR_KEYS.has(name)) props[name] = value;
      else if (group === 'custom') props[name] = value;
      else {
        const key = PATH_TO_KEY.get(`${group}.${name}`);
        if (key) props[key] = value;
        else warnings.push(`${label}.${group}.${name} : jeton inconnu (ignoré)`);
      }
    }
  }
  return props;
}

/**
 * Relit deux jeux DTCG (clair/sombre) en document de thème. Les valeurs sont revérifiées (grammaire de sécurité) :
 * un fichier DTCG venu de l'extérieur n'est pas plus fiable qu'un autre.
 */
export function dtcgToThemeStyles(sets: { light?: DtcgGroup; dark?: DtcgGroup; tokens?: DtcgGroup }): DtcgImportResult {
  const warnings: string[] = [];
  const styles: ThemeStyles = {
    light: readMode(sets.light, 'light', warnings),
    dark: readMode(sets.dark, 'dark', warnings),
  };
  const tokens = readTokens(sets.tokens, warnings);
  if (tokens) {
    // Les tokens relus sont revérifiés (grammaire de chaque valeur, puis structure et collisions) :
    // un DTCG venu de l'extérieur n'est pas plus fiable qu'un autre.
    let kept: TokenTree | undefined = tokens;
    for (const { path, value } of flatten(tokens)) {
      const problem = tokenValueProblem(path, value);
      if (problem) {
        warnings.push(`tokens.${path.join('.')} : ${problem} (valeur retirée)`);
        kept = removeLeaf(kept, path);
      }
    }
    if (kept) {
      const { errors } = validateTokens(kept, 'tokens', documentTokenOptions());
      if (errors.length) {
        for (const e of errors) warnings.push(`${e} (tokens ignorés)`);
        kept = undefined;
      }
    }
    if (kept && Object.keys(kept).length) styles.tokens = kept;
  }
  for (const mode of ['light', 'dark'] as const) {
    for (const [key, value] of Object.entries(styles[mode])) {
      const problem = themeValueProblem(key, value);
      if (problem) {
        warnings.push(`${mode}.${key} : ${problem} (valeur retirée)`);
        delete styles[mode][key];
      }
    }
  }
  return { styles, warnings };
}

// ---------------------------------------------------------------------------------------------------------------------
// Tokens (indépendants du mode) : un arbre de groupes imbriqués, comme le DTCG le prévoit
// ---------------------------------------------------------------------------------------------------------------------

/** Type DTCG d'un token : seulement quand il a un équivalent exact ; sinon aucun (jeton sans type, valeur CSS brute). */
function dtcgTypeOf(path: string[], id: string): string | undefined {
  if (path[0] === 'typography' && path[1] === 'fontFamily') return 'fontFamily';
  if (path[0] === 'typography' && path[1] === 'fontWeight') return 'fontWeight';
  const kind = getTokenDefinition(id)?.kind;
  switch (kind) {
    case 'color':
      return 'color';
    case 'length':
      return 'dimension';
    case 'duration':
      return 'duration';
    case 'number':
      return 'number';
    default:
      return undefined;
  }
}

/** Projection DTCG des tokens : `typography.fontSize.xs.size` → groupes imbriqués, `$value` + `$type`. */
export function themeTokensToDtcg(styles: ThemeStyles, options: DtcgProjectionOptions = {}): DtcgGroup {
  const tokens: unknown = options.resolved ? resolveTheme(styles).tokens : (styles.tokens ?? {});
  let tree: TokenTree = {};
  for (const { path, value } of flatten(tokens)) {
    if (path[0] === 'meta') continue;
    const type = dtcgTypeOf(path, path.join('.'));
    const token: DtcgToken = {
      // Un nombre reste un nombre (z-index) ; un booléen devient "true"/"false" : le DTCG n'a pas de type booléen.
      $value: (typeof value === 'number' ? value : String(value)) as unknown as string,
      ...(type ? { $type: type } : {}),
    };
    tree = setPath(tree, path, token as unknown as TokenTree);
  }
  return {
    $extensions: { [DTCG_EXTENSION_KEY]: { schemaVersion: THEME_SCHEMA_VERSION, set: 'tokens' } },
    ...(tree as object),
  } as DtcgGroup;
}

function readTokens(set: DtcgGroup | undefined, warnings: string[]): TokenTree | undefined {
  if (!set) return undefined;
  let tokens: TokenTree | undefined;
  const walk = (node: Record<string, unknown>, path: string[]) => {
    for (const [name, child] of Object.entries(node)) {
      if (name.startsWith('$')) continue;
      const here = [...path, name];
      if (isToken(child)) {
        const raw = (child as DtcgToken).$value as unknown;
        if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') {
          warnings.push(`tokens.${here.join('.')} : $value de type non pris en charge`);
          continue;
        }
        const definition = getTokenDefinition(here.join('.'));
        const value = definition
          ? coerceTokenValue(definition, String(raw))
          : typeof raw === 'number'
            ? String(raw)
            : raw;
        tokens = setPath(tokens, here, value);
      } else if (isPlainObject(child)) {
        walk(child, here);
      } else {
        warnings.push(`tokens.${here.join('.')} : groupe ou jeton attendu`);
      }
    }
  };
  walk(set as Record<string, unknown>, []);
  return tokens;
}
