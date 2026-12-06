/**
 * Assainissement TOLÉRANT d'un document de thème reçu du réseau ou lu dans le cache.
 *
 * Principe : ne jamais perdre un thème entier à cause d'une valeur. Chaque clé de mode, chaque feuille de token et chaque
 * clé d'extension est contrôlée séparément avec les MÊMES règles que le puits CSS ; ce qui est sûr est conservé (y compris
 * tout ce que le noyau ne connaît pas), ce qui ne l'est pas est écarté et listé dans `dropped`. Les noms de clés de mode
 * en camelCase / snake_case sont ramenés au kebab-case (`fontDisplay` → `font-display`) au lieu d'être ignorés.
 *
 * `ThemeStylesRuntime.apply()` reste STRICT : il refuse tout document non assaini. Cette fonction est la porte d'entrée.
 */
import {
  extensionsOf,
  isSafeThemeKey,
  themeValueProblem,
  validateExtensions,
  type ThemeStyles,
  type ThemeStyleProps,
} from './theme-styles.js';
import { documentTokenOptions, validateTokens } from './skeleton/safety.js';
import { flatten, isPlainObject, setPath, type TokenTree } from './skeleton/object-path.js';
import { getThemePolicy } from './policy.js';

export interface SanitizedTheme {
  styles: ThemeStyles;
  /** Éléments écartés ou renommés, avec le motif (pour la console / l'audit). */
  dropped: string[];
}

const kebab = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .toLowerCase();

function sanitizeMode(input: unknown, mode: string, dropped: string[]): ThemeStyleProps {
  const out: ThemeStyleProps = {};
  if (!isPlainObject(input)) return out;
  for (const [rawKey, rawValue] of Object.entries(input)) {
    const key = isSafeThemeKey(rawKey) ? rawKey : kebab(rawKey);
    if (key !== rawKey) dropped.push(`${mode}.${rawKey} : renommée en « ${key} »`);
    if (!isSafeThemeKey(key)) {
      dropped.push(`${mode}.${rawKey.slice(0, 40)} : nom de clé invalide`);
      continue;
    }
    const value = typeof rawValue === 'number' && Number.isFinite(rawValue) ? String(rawValue) : rawValue;
    const problem = themeValueProblem(key, value);
    if (problem) {
      dropped.push(`${mode}.${key} : ${problem}`);
      continue;
    }
    out[key] = value as string;
  }
  return out;
}

function sanitizeTokens(input: unknown, dropped: string[]): TokenTree | undefined {
  if (!isPlainObject(input)) return undefined;
  const options = documentTokenOptions();
  let tree: TokenTree = {};
  let count = 0;
  const max = getThemePolicy().maxTokenLeaves;
  // `meta` : structure libre mais JSON pur et borné — contrôlée en bloc.
  if (input.meta !== undefined) {
    if (validateTokens({ meta: input.meta }, 'tokens', options).errors.length === 0)
      tree.meta = input.meta as TokenTree;
    else dropped.push('tokens.meta : refusé (JSON pur, taille bornée)');
  }
  const { meta: _meta, ...rest } = input;
  for (const { path, value } of flatten(rest)) {
    const where = `tokens.${path.join('.')}`;
    if (++count > max) {
      dropped.push(`${where} : au-delà de ${max} tokens`);
      continue;
    }
    const { errors } = validateTokens(setPath({}, path, value), 'tokens', options);
    if (errors.length) dropped.push(`${where} : ${errors[0].replace(/^tokens\.[^ ]+ : /, '')}`);
    else tree = setPath(tree, path, value);
  }
  return Object.keys(tree).length ? tree : undefined;
}

/** Accepte `{ light, dark, tokens?, … }` (ou `{ styles: {…} }`) ; tout le reste est conservé tel quel quand c'est sûr. */
export function sanitizeThemeStyles(input: unknown): SanitizedTheme {
  const dropped: string[] = [];
  const doc =
    isPlainObject(input) && isPlainObject(input.styles) && !('light' in input) && !('dark' in input)
      ? input.styles
      : input;
  if (!isPlainObject(doc)) return { styles: { light: {}, dark: {} }, dropped: ['document de thème : objet attendu'] };

  const styles: ThemeStyles = {
    light: sanitizeMode(doc.light, 'light', dropped),
    dark: sanitizeMode(doc.dark, 'dark', dropped),
  };
  const tokens = sanitizeTokens(doc.tokens, dropped);
  if (tokens) styles.tokens = tokens;

  // Clés d'extension : conservées (non rendues) si elles sont du JSON pur.
  for (const [key, value] of Object.entries(extensionsOf(doc))) {
    const { errors } = validateExtensions({ [key]: value });
    if (errors.length) dropped.push(`extension « ${key.slice(0, 40)} » : ${errors[0]}`);
    else (styles as unknown as Record<string, unknown>)[key] = value;
  }
  return { styles, dropped };
}
