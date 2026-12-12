/** @module @category Extension */

/**
 * Nom du slot sur lequel chaque app déclare ses entrées de navigation de la TopBar. Déclaré dans le
 * `routes.json` de l'app : `{ "slot": "topbar-nav-slot", "component": "navEntry", "meta": NavEntryMeta }`.
 *
 * Le nom ne désigne aucun niveau : la TopBar est une pile de N niveaux et la navigation peut être placée dans
 * n'importe lequel (c'est la config de la TopBar qui décide).
 */
export const TOPBAR_NAV_SLOT = 'topbar-nav-slot';

/**
 * Métadonnées d'une entrée de navigation de la TopBar.
 * Partagé par les apps (qui le déclarent dans `meta`) et par la TopBar
 * (qui le lit sur {@link TOPBAR_NAV_SLOT}).
 */
export interface NavEntryMeta {
  /** Section de navigation (ex. `informations`) ; regroupe les colonnes du méga-menu. */
  section: string;
  /**
   * Colonne du méga-menu (ex. `news`). Facultative : une entrée sans `group` est un lien simple.
   * Une section dont toutes les entrées sont sans `group` et qui n'en a qu'une devient un bouton
   * direct (sans menu déroulant) ; avec plusieurs, un menu à une seule colonne sans titre.
   */
  group?: string;
  /** Texte par défaut, utilisé si `labelKey` n'a pas de traduction. */
  label: string;
  /** Clé de traduction du libellé (optionnelle). */
  labelKey?: string;
  /** Description par défaut. */
  description?: string;
  /** Clé de traduction de la description (optionnelle). */
  descriptionKey?: string;
  /** Nom d'icône lucide (ex. `Star`), résolu par la TopBar dans une liste blanche. */
  icon?: string;
  /** Route cible, relative à la base SPA (ex. `informations/news`). Doit exister dans un `pages[].route`. */
  route: string;
  /** Libellé/clé de la section et du groupe, si différents de leur identifiant. */
  sectionLabel?: string;
  sectionLabelKey?: string;
  groupLabel?: string;
  groupLabelKey?: string;
  /**
   * Route du bouton de la section lui-même (cliquable en plus de son menu), relative à la base SPA.
   * Doit exister dans un `pages[].route`. Si plusieurs entrées d'une section la renseignent, la
   * première dans l'ordre du slot l'emporte.
   */
  sectionRoute?: string;
}

/** Valide une `meta` d'extension : vrai si c'est une `NavEntryMeta` exploitable. */
export function isNavEntryMeta(meta: unknown): meta is NavEntryMeta {
  if (!meta || typeof meta !== 'object') return false;
  const m = meta as Record<string, unknown>;
  if (!['section', 'label', 'route'].every((k) => typeof m[k] === 'string' && (m[k] as string).length > 0)) {
    return false;
  }
  if (m.group !== undefined && (typeof m.group !== 'string' || m.group.length === 0)) return false;
  if (m.sectionRoute !== undefined && (typeof m.sectionRoute !== 'string' || m.sectionRoute.length === 0)) return false;
  return true;
}
