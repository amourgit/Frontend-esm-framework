/** @module @category API */

/**
 * En-tête anti-CSRF des requêtes d'écriture. Rien n'est envoyé tant qu'un nom n'est pas configuré
 * (`csrf.headerName` de `@egen-civitas/esm-api`) : le framework ne suppose aucun backend en particulier.
 * Sa seule présence protège : une autre origine ne peut pas poser un en-tête personnalisé sans CORS.
 */
let headerName = '';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'TRACE']);

/** @internal */
export function setCsrfHeaderName(name: string | null | undefined) {
  headerName = name?.trim() ?? '';
}

/**
 * En-têtes à ajouter à une requête de même origine faite sans `egenFetch`.
 *
 * @category API
 */
export function getCsrfHeaders(method = 'POST'): Record<string, string> {
  return headerName && !SAFE_METHODS.has(method.toUpperCase()) ? { [headerName]: '1' } : {};
}
