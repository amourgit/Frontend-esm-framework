/**
 * Sécurité et structure des TOKENS (`styles.tokens`).
 *
 * Un token finit dans une variable CSS : mêmes garanties que les clés de mode — grammaire stricte par
 * type de valeur, et en plus :
 *  - les groupes du catalogue sont connus ; tout autre groupe est refusé par défaut (surcharges d'un utilisateur) ou conservé
 *    avec avertissement quand le document vient d'une source de confiance (voir `policy.ts`) ;
 *  - le nom de variable produit ne doit JAMAIS coïncider avec celui d'une couleur ou d'une variable
 *    du thème (un token `border.subtle` écraserait la couleur `--border-subtle` et contournerait la
 *    liste blanche des surcharges) ;
 *  - profondeur, nombre de feuilles et longueur des valeurs bornés.
 */
import { getTokenDefinition, TOKEN_GROUPS, inferKind, type TokenKind } from './catalog.js';
import { tokenCssVarName } from './css-vars.js';
import { DERIVED_COLOR_KEYS } from './derive.js';
import { COLOR_RE, FORBIDDEN_RE, GENERIC_RE, MAX_THEME_VALUE_LENGTH } from './grammar.js';
import { flatten, isPlainObject, type Primitive } from './object-path.js';
import { BASE_STYLE_KEYS } from './resolve.js';
import { DEFAULT_THEME_POLICY, getThemePolicy } from '../policy.js';
import { jsonProblem } from '../json-safe.js';
import { parseColor } from './color-math.js';

/** Valeurs par défaut de la politique (les plafonds réellement appliqués viennent de `getThemePolicy()`). */
export const MAX_TOKEN_LEAVES = DEFAULT_THEME_POLICY.maxTokenLeaves;
export const MAX_TOKEN_DEPTH = DEFAULT_THEME_POLICY.maxTokenDepth;
const SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,47}$/;
const TOKEN_GROUP_IDS = new Set(TOKEN_GROUPS.map((g) => g.id));

/** Noms de variables (sans `--`) que seuls les clés de mode et le calcul des ombres ont le droit de produire. */
export const RESERVED_VARIABLES: ReadonlySet<string> = new Set([
  ...BASE_STYLE_KEYS,
  ...DERIVED_COLOR_KEYS,
  'tracking-normal',
  'shadow',
  'shadow-x',
  'shadow-y',
  'shadow-2xs',
  'shadow-xs',
  'shadow-sm',
  'shadow-md',
  'shadow-lg',
  'shadow-xl',
  'shadow-2xl',
]);

const LENGTH_RE = /^-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|%|vh|vw|ch|pt)$/;
const DURATION_RE = /^-?(?:\d+\.?\d*|\.\d+)(?:ms|s)$/;
const NUMBER_RE = /^-?(?:\d+\.?\d*|\.\d+)$/;
const EASING_RE =
  /^(?:linear|ease|ease-in|ease-out|ease-in-out)$|^cubic-bezier\(\s*-?[\d.]+(?:\s*,\s*-?[\d.]+){3}\s*\)$|^steps\(\s*\d+(?:\s*,\s*[a-z-]+)?\s*\)$/;
/** Ombre / filtre : nombres, unités, mots, couleurs fonctionnelles et var(). */
const SHADOW_RE = /^[A-Za-z0-9\s.,()%/#_+-]+$/;
/** Expression CSS : valeur calculée ou référence à une variable (accepte `*` pour calc). */
const EXPRESSION_RE = /^(?:calc|var|min|max|clamp)\([A-Za-z0-9\s#%(),.+/*_-]*\)$/;

const isExpression = (v: string) => EXPRESSION_RE.test(v);

/** null si la valeur est sûre pour ce token, sinon le motif du refus. */
export function tokenValueProblem(path: string[], value: unknown): string | null {
  const id = path.join('.');
  if (id === 'shadow.override' || path[0] === 'meta') return null; // meta : structure seulement (voir validateTokens)
  if (typeof value === 'boolean') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? null : 'nombre fini attendu';
  if (typeof value !== 'string') return 'doit être une chaîne, un nombre ou un booléen';
  const v = value.trim();
  if (v === '') return 'ne doit pas être vide';
  if (v.length > MAX_THEME_VALUE_LENGTH) return `trop longue (${MAX_THEME_VALUE_LENGTH} caractères max)`;
  if (FORBIDDEN_RE.test(v)) return 'contient un caractère ou une construction interdits (; { } < > @ \\ url() /* */)';

  const known = getTokenDefinition(id);
  const kind: TokenKind = known && !known.optional ? known.kind : path[1] === 'override' ? 'shadow' : inferKind(id, v);
  switch (kind) {
    case 'color':
      return COLOR_RE.test(v) && parseColor(v) ? null : `couleur non reconnue ("${v}")`;
    case 'length':
      return LENGTH_RE.test(v) || isExpression(v) ? null : `dimension non reconnue ("${v}")`;
    case 'duration':
      return DURATION_RE.test(v) || isExpression(v) ? null : `durée non reconnue ("${v}")`;
    case 'number':
      return NUMBER_RE.test(v) || isExpression(v) ? null : `nombre attendu ("${v}")`;
    case 'easing':
      return EASING_RE.test(v) ? null : `fonction d'accélération non reconnue ("${v}")`;
    case 'shadow':
      return SHADOW_RE.test(v) ? null : `ombre non reconnue ("${v}")`;
    case 'enum':
      return known?.options?.includes(v) ? null : `valeur attendue parmi : ${(known?.options ?? []).join(', ')}`;
    case 'boolean':
      return v === 'true' || v === 'false' || v === '1' || v === '0' ? null : 'booléen attendu';
    default:
      return GENERIC_RE.test(v) ? null : 'caractères non autorisés';
  }
}

export interface TokensValidation {
  errors: string[];
  warnings: string[];
}

export interface TokenValidationOptions {
  /** Groupe absent du catalogue : 'reject' (défaut : surcharges d'un utilisateur) ou 'preserve' (document de confiance). */
  unknownGroups?: 'preserve' | 'reject';
  /** Groupes supplémentaires considérés comme connus. */
  extraGroups?: readonly string[];
  /** `tokens.meta` : objets et listes admis (JSON pur, taille bornée) au lieu des seules valeurs simples. */
  structuredMeta?: boolean;
}

/** Options d'un DOCUMENT de thème rédigé par une source de confiance : celles de la politique du déploiement. */
export function documentTokenOptions(): TokenValidationOptions {
  const policy = getThemePolicy();
  return { unknownGroups: policy.unknownTokenGroups, extraGroups: policy.extraTokenGroups, structuredMeta: true };
}

/** Structure (groupes, profondeur, noms), collisions de variables et grammaire de chaque feuille. */
export function validateTokens(
  tokens: unknown,
  label = 'tokens',
  options: TokenValidationOptions = {},
): TokensValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const policy = getThemePolicy();
  const unknownGroups = options.unknownGroups ?? 'reject';
  const known = new Set<string>([...TOKEN_GROUP_IDS, ...(options.extraGroups ?? [])]);
  if (!isPlainObject(tokens)) return { errors: [`${label} doit être un objet`], warnings };

  for (const [group, value] of Object.entries(tokens)) {
    if (group === 'meta') {
      if (!isPlainObject(value)) errors.push(`${label}.meta doit être un objet`);
      else if (options.structuredMeta) {
        const problem = jsonProblem(value);
        if (problem) errors.push(`${label}.meta : ${problem}`);
        else if (JSON.stringify(value).length > policy.maxMetaBytes)
          errors.push(`${label}.meta : trop volumineux (${policy.maxMetaBytes} octets max)`);
      } else if (Object.values(value).some((v) => v !== null && typeof v === 'object'))
        errors.push(`${label}.meta : valeurs simples uniquement`);
      else if (JSON.stringify(value).length > 4096) errors.push(`${label}.meta : trop volumineux`);
      continue;
    }
    if (!known.has(group)) {
      if (unknownGroups === 'reject') {
        errors.push(`${label}.${group} : groupe inconnu (groupes : ${[...known].join(', ')})`);
        continue;
      }
      if (!isPlainObject(value)) errors.push(`${label}.${group} doit être un objet`);
      else warnings.push(`${label}.${group} : groupe personnalisé (conservé tel quel, hors catalogue)`);
      continue;
    }
    if (!isPlainObject(value)) errors.push(`${label}.${group} doit être un objet`);
  }
  if (errors.length) return { errors, warnings };

  const leaves = flatten(tokens).filter((l) => l.path[0] !== 'meta');
  if (leaves.length > policy.maxTokenLeaves) {
    return { errors: [`${label} : trop de tokens (${policy.maxTokenLeaves} max)`], warnings };
  }
  for (const { path, value } of leaves) {
    const where = `${label}.${path.join('.')}`;
    if (path.length > policy.maxTokenDepth) {
      errors.push(`${where} : trop profond (${policy.maxTokenDepth} niveaux max)`);
      continue;
    }
    if (path.some((s) => !SEGMENT_RE.test(s))) {
      errors.push(`${where} : nom de token invalide`);
      continue;
    }
    if (value === null) {
      errors.push(`${where} : valeur nulle non admise`);
      continue;
    }
    const isOverride = path[0] === 'shadow' && path[1] === 'override';
    if (!isOverride && RESERVED_VARIABLES.has(tokenCssVarName(path).slice(2))) {
      errors.push(`${where} : produirait la variable réservée ${tokenCssVarName(path)}`);
      continue;
    }
    if (isOverride && !['2xs', 'xs', 'sm', 'default', 'md', 'lg', 'xl', '2xl'].includes(path[2])) {
      errors.push(`${where} : taille d'ombre inconnue`);
      continue;
    }
    const problem = tokenValueProblem(path, value as Primitive);
    if (problem) errors.push(`${where} : ${problem}`);
    else if (!isOverride && !getTokenDefinition(path.join('.')))
      warnings.push(`${where} : token inconnu (conservé tel quel)`);
  }
  return { errors, warnings };
}

export function assertSafeTokens(tokens: unknown, label = 'tokens', options: TokenValidationOptions = {}): void {
  const { errors } = validateTokens(tokens, label, options);
  if (errors.length) throw new Error(errors[0]);
}
