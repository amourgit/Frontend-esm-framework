/**
 * Démarrage du service worker et du mode hors ligne après le boot du shell.
 *
 * Trois choses distinctes :
 * - le SERVICE WORKER (cache des ressources, précache des dépendances statiques, détection des
 *   nouveaux déploiements) : `window.serviceWorkerEnabled` — actif partout où un SW peut vivre ;
 * - les DONNÉES hors ligne (mode, synchronisation, UI sensible à la connectivité) : `window.offlineEnabled` ;
 * - le PRÉCACHE des dépendances statiques : nécessite le service worker ET le mode hors ligne.
 *
 * Une cible native embarque ses fichiers dans le binaire : ni service worker ni précache, mais les
 * données hors ligne restent actives.
 */
export interface OfflineSetupDeps {
  serviceWorkerEnabled: boolean;
  offlineEnabled: boolean;
  registerServiceWorker(): Promise<unknown>;
  activateOfflineCapability(): Promise<unknown>;
  startStaticDependencyPrecaching(): void;
}

export async function setupOfflineMode(deps: OfflineSetupDeps): Promise<void> {
  if (deps.serviceWorkerEnabled) {
    await deps.registerServiceWorker();
  }

  if (!deps.offlineEnabled) {
    return;
  }

  await deps.activateOfflineCapability();

  // Le précache passe par le service worker : sans lui, il n'y a rien à précacher (les fichiers sont embarqués).
  if (deps.serviceWorkerEnabled) {
    deps.startStaticDependencyPrecaching();
  }
}
