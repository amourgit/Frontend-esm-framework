/** @module @category Extension */

/**
 * Slot de l'écran de chargement du shell.
 *
 * Le shell affiche un loader plein écran au démarrage (`renderLoadingSpinner`) puis à chaque
 * transition de page / montage d'application (`showPageLoader`, `usePageLoading`). Par défaut il
 * rend son pictogramme SVG historique ; une app peut prendre le relais en déclarant une extension
 * sur ce slot, qui remplace entièrement le contenu de l'écran de chargement :
 *
 * `{ "slot": "loading-screen-slot", "component": "monLoader", "meta": { "global": true } }`
 *
 * Le shell transmet un état au slot (`LoadingScreenSlotState`) qui arrive en props du composant :
 * `source` vaut `'boot'` pour le splash de démarrage et `'page'` pour les chargements suivants.
 */
export const LOADING_SCREEN_SLOT = 'loading-screen-slot';

/** État transmis par le shell aux extensions du {@link LOADING_SCREEN_SLOT} (arrive en props). */
export type LoadingScreenSlotState = {
  /** `boot` : splash de démarrage du shell. `page` : transition de page / contenu en chargement. */
  source?: 'boot' | 'page';
};
