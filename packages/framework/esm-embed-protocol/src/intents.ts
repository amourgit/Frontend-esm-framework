import { isInternalPath } from './capabilities.js';
import { isPlainObject } from './guards.js';

/** Un paramètre de chemin : `:nom` (lettres, chiffres, `_`), jamais en début de segment sans `:`. */
const PARAM_RE = /:([A-Za-z_][A-Za-z0-9_]*)/g;

export type IntentPathResult = { ok: true; path: string; ignored: string[] } | { ok: false; reason: string };

/** Valeur transportable dans une adresse : texte non vide ou nombre fini (jamais objet, booléen, `null`). */
function textOf(v: unknown): string | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'string' && v.length > 0) return v;
  return undefined;
}

/**
 * Construit le chemin d'un intent (`provides[]`) à partir de ses paramètres.
 *
 * - **Chemin** : les `:nom` de `template` (ex. `/dossiers/:id`) sont remplacés par les valeurs de même nom, encodées
 *   (`encodeURIComponent`) : un `/`, `?` ou `#` dans une valeur ne sort jamais de son segment. Un paramètre manquant ou de type refusé
 *   est une erreur (`ok: false`), jamais un chemin à moitié rempli.
 * - **Requête** (`query`, liste fermée déclarée par l'app fournisseuse) : seuls les noms listés sont transportés en `?nom=valeur`, dans
 *   l'ordre de la liste. Un paramètre listé mais absent (ou `null`/`undefined`) est simplement omis ; fourni avec un type refusé, c'est
 *   une erreur. Les valeurs sont encodées comme celles du chemin.
 * - **Ignorés** : tout paramètre fourni qui n'est ni dans le chemin ni dans `query` est écarté et listé dans `ignored`
 *   (l'appelant ne peut pas faire entrer d'état arbitraire dans l'adresse d'une autre app).
 * - Le résultat est toujours un chemin interne valide (`isInternalPath`).
 */
export function expandIntentPath(template: string, params: Record<string, unknown> = {}, query: readonly string[] = []): IntentPathResult {
  if (!isInternalPath(template)) return { ok: false, reason: 'chemin d’intent invalide' };
  const values: Record<string, unknown> = isPlainObject(params) ? params : {};
  const own = (name: string): unknown => (Object.prototype.hasOwnProperty.call(values, name) ? values[name] : undefined);
  const used = new Set<string>();

  let missing: string | undefined;
  // Le fragment (`#…`) d'un gabarit est conservé tel quel, après la requête.
  const hashAt = template.indexOf('#');
  const body = hashAt === -1 ? template : template.slice(0, hashAt);
  const fragment = hashAt === -1 ? '' : template.slice(hashAt);
  let path = body.replace(PARAM_RE, (_m, name: string) => {
    used.add(name);
    const text = textOf(own(name));
    if (text === undefined) {
      missing ??= name;
      return '';
    }
    return encodeURIComponent(text);
  });
  if (missing !== undefined) return { ok: false, reason: `paramètre « ${missing} » manquant ou invalide` };

  const pairs: string[] = [];
  for (const name of query) {
    const raw = own(name);
    if (raw === undefined || raw === null) continue;
    const text = textOf(raw);
    if (text === undefined) return { ok: false, reason: `paramètre « ${name} » : texte ou nombre attendu` };
    used.add(name);
    pairs.push(`${encodeURIComponent(name)}=${encodeURIComponent(text)}`);
  }
  if (pairs.length) path += (path.includes('?') ? '&' : '?') + pairs.join('&');

  const full = path + fragment;
  if (!isInternalPath(full)) return { ok: false, reason: 'chemin résultant invalide' };
  return { ok: true, path: full, ignored: Object.keys(values).filter((k) => !used.has(k)) };
}
