import { isInternalPath } from './capabilities.js';
import { isPlainObject } from './guards.js';

/** Un paramètre de chemin : `:nom` (lettres, chiffres, `_`), jamais en début de segment sans `:`. */
const PARAM_RE = /:([A-Za-z_][A-Za-z0-9_]*)/g;

export type IntentPathResult = { ok: true; path: string } | { ok: false; reason: string };

/**
 * Remplace les paramètres `:nom` d'un chemin d'intent (`provides[].path`, ex. `/dossiers/:id`) par les valeurs fournies.
 *
 * - Valeurs acceptées : texte non vide ou nombre fini ; elles sont encodées (`encodeURIComponent`) : un `/` ou un `?` dans une valeur
 *   ne peut jamais sortir de son segment.
 * - Paramètre manquant ou de type refusé → `{ ok: false }` (jamais de chemin à moitié rempli).
 * - Les paramètres fournis mais absents du chemin sont ignorés : un intent ne transporte pas d'état arbitraire dans l'URL.
 * - Le résultat est toujours un chemin interne valide (`isInternalPath`).
 */
export function expandIntentPath(template: string, params: Record<string, unknown> = {}): IntentPathResult {
  if (!isInternalPath(template)) return { ok: false, reason: 'chemin d’intent invalide' };
  const values: Record<string, unknown> = isPlainObject(params) ? params : {};
  let missing: string | undefined;
  const path = template.replace(PARAM_RE, (_m, name: string) => {
    const v = Object.prototype.hasOwnProperty.call(values, name) ? values[name] : undefined;
    const text = typeof v === 'number' && Number.isFinite(v) ? String(v) : typeof v === 'string' && v.length > 0 ? v : undefined;
    if (text === undefined) {
      missing ??= name;
      return '';
    }
    return encodeURIComponent(text);
  });
  if (missing !== undefined) return { ok: false, reason: `paramètre « ${missing} » manquant ou invalide` };
  return isInternalPath(path) ? { ok: true, path } : { ok: false, reason: 'chemin résultant invalide' };
}
