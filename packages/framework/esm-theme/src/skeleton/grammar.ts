/**
 * Grammaire de sécurité partagée : les valeurs d'un thème sont écrites TELLES QUELLES dans du CSS.
 * Les expressions régulières vivent ici pour que les clés de mode (`theme-styles.ts`) et les tokens
 * (`safety.ts`) appliquent exactement les mêmes règles.
 */
export const MAX_THEME_VALUE_LENGTH = 512;

/** Jamais admis, quelle que soit la clé : sortie de règle, @-règles, ressources distantes, échappements. */
// Les caractères de contrôle sont volontairement dans cette expression : ils sont interdits dans toute valeur de thème.
// eslint-disable-next-line no-control-regex
export const FORBIDDEN_RE = /[;{}<>\\@\u0000-\u001f]|url\s*\(|expression|javascript:|\/\*|\*\//i;
export const COLOR_RE =
  /^(?:#[0-9a-fA-F]{3,8}|[a-zA-Z]+|(?:oklch|oklab|lab|lch|hsl|hsla|rgb|rgba|hwb)\([0-9a-zA-Z%\s,./+-]*\))$/;
export const DIMENSION_RE = /^(?:-?(?:\d+\.?\d*|\.\d+)(?:px|rem|em|%|vw|vh|ch|ex|pt|cm|mm|in)?|normal)$/;
export const FONT_RE = /^[A-Za-z0-9 ,'"_.-]+$/;
export const GENERIC_RE = /^[A-Za-z0-9 #%(),.+/'"_-]*$/;
