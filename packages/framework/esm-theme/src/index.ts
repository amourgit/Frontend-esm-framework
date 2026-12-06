// ============================================================================
//  @egen-civitas/esm-theme — Point d'entrée public
// ============================================================================

// Contrat de thème (format Tweakcn), validation, contrastes, diff, forme canonique, sortie CSS
export * from './theme-styles.js';

// Runtime navigateur : variables CSS sur :root, classe .dark, surcharges, abonnements
export {
  ThemeStylesRuntime,
  themeKeyToVariable,
  type ThemeStylesRuntimeOptions,
  type ThemeRuntimeEvent,
  type PartialThemeStyles,
} from './theme-styles-runtime.js';

// Projection DTCG sans perte
export * from './dtcg.js';

// Client du backend du Core (même origine uniquement)
export {
  THEME_ENDPOINT,
  THEME_APPLIED_ENDPOINT,
  assertSameOriginPath,
  fetchTheme,
  parseResolvedTheme,
  reportThemeApplied,
  type FetchThemeResult,
  type ResolvedTheme,
  type ResolvedThemeSources,
  type ThemeClientOptions,
} from './client.js';

// Squelette étendu : résolution (défauts ← dérivations ← overrides), catalogue de tokens, variables CSS, document egen-tokens.json
export {
  resolveTheme,
  resolveModeStyles,
  resolveTokens,
  BASE_STYLE_KEYS,
  isColorOverridden,
  type ResolvedTheme as ResolvedThemeTokens,
} from './skeleton/resolve.js';
export { DERIVED_COLORS, DERIVED_COLOR_KEYS, EXTENDED_COLOR_GROUPS } from './skeleton/derive.js';
export { DEFAULT_TOKENS } from './skeleton/defaults.js';
export {
  getTokenDefinitions,
  getTokenDefinition,
  coerceTokenValue,
  type TokenDefinition,
  type TokenKind,
} from './skeleton/catalog.js';
export { getExtendedColorVars, getTokenVars, getExtendedCssVariableMap, tokenCssVarName } from './skeleton/css-vars.js';
export {
  validateTokens,
  tokenValueProblem,
  assertSafeTokens,
  documentTokenOptions,
  RESERVED_VARIABLES,
  type TokenValidationOptions,
} from './skeleton/safety.js';
export {
  configureThemePolicy,
  normalizeThemePolicy,
  getThemePolicy,
  resetThemePolicy,
  DEFAULT_THEME_POLICY,
  HARD_LIMITS,
  type ThemePolicy,
} from './policy.js';
export { jsonProblem } from './json-safe.js';
export {
  buildEgenTokensDocument,
  parseEgenTokensDocument,
  minimizeStyles,
  mergeImportedStyles,
  EGEN_TOKENS_VERSION,
  type EgenTokensDocument,
  type ParsedTokens,
} from './skeleton/document.js';
export { flatten, setPath, getPath, deepMerge, isPlainObject, type TokenTree } from './skeleton/object-path.js';

// Assainissement tolérant (rien n'est perdu à cause d'une valeur), polices du thème, cache de démarrage
export { sanitizeThemeStyles, type SanitizedTheme } from './sanitize.js';
export {
  extractFontFamilies,
  extractFontWeights,
  loadThemeFonts,
  googleFontHref,
  type ThemeFontOptions,
  type FontHrefResolver,
} from './fonts.js';
export {
  THEME_CACHE_KEY,
  THEME_CACHE_VERSION,
  readThemeCache,
  writeThemeCache,
  clearThemeCache,
  type ThemeCacheEntry,
} from './theme-cache.js';

// Instance unique, partagée par le shell et les applications
export {
  THEME_MODE_STORAGE_KEY,
  setupTheme,
  getTheme,
  getThemeMode,
  getThemeState,
  resetThemeCache,
  setThemeMode,
  toggleThemeMode,
  reloadTheme,
  type SetupThemeOptions,
  type ThemeState,
  type ThemeOrigin,
} from './singleton.js';
