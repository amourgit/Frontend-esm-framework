/** @module @category UI */
import { loaderMarkup } from './loader-markup.js';
import { mountLoadingScreen } from './loading-screen.js';

export { loaderMarkup } from './loader-markup.js';
export { Loader, type LoaderProps } from './loader.component.js';
export { LoadingScreen, mountLoadingScreen, type LoadingScreenProps } from './loading-screen.js';
export { showPageLoader } from './page-loader.js';
export { usePageLoading } from './use-page-loading.js';
export { setupPageTransitions, playPageEnter } from './page-transitions.js';

/**
 * Affiche le loader EGEN plein écran dans `target` (démarrage du shell). Retourne la fonction
 * qui le retire avec une sortie en fondu.
 *
 * Le contenu vient du slot d'extension `loading-screen-slot` quand une app y contribue
 * (ex. le logo glass d'`esm-branding-app`) ; sinon le pictogramme SVG historique.
 */
export function renderLoadingSpinner(target: HTMLElement) {
  const host = document.createElement('div');
  host.className = 'egen-loader-overlay egen-anim-fade-in';
  // Rendu immédiat du pictogramme historique ; l'écran React prend le relais avec le même
  // rendu en repli tant qu'aucune extension n'est assignée au slot.
  host.innerHTML = loaderMarkup();
  target.appendChild(host);
  const unmountScreen = mountLoadingScreen(host, { source: 'boot' });

  return () => {
    host.className = 'egen-loader-overlay egen-anim-fade-out';
    window.setTimeout(() => {
      unmountScreen();
      host.remove();
    }, 300);
  };
}
