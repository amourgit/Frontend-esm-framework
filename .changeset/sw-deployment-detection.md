---
'@egen-civitas/esm-app-shell': minor
---

Le service worker Workbox est de nouveau produit et fonctionnel : le code `src/service-worker/` (mort jusqu'ici — dépendances workbox manquantes, aucun build n'émettait `service-worker.js`) est bundlé par `tools/build-service-worker.js` dans `dist/` (production) et `lib/` (développement), avec le manifeste de précache `__WB_MANIFEST` généré depuis les fichiers réellement émis.

- **SW partout, plus seulement en offline** : `serviceWorker` est désormais indépendant d'`offline` dans `initializeSpa` ; le shell enregistre le SW dès que `window.serviceWorkerEnabled` est vrai, tandis que les données hors ligne et le précache des dépendances restent conditionnés à `offlineEnabled` (cible native inchangée).
- **Détection des nouveaux déploiements** : le SW enregistre l'ETag/Last-Modified des ressources servies sous le scope SPA (table Dexie `resourceVersions`) ; quand une version change, il notifie les fenêtres contrôlées (`egen:update-available`), et le shell affiche un toast « Reload » — les sessions SPA longues ne restent plus sur l'ancien code jusqu'au prochain rechargement manuel.
