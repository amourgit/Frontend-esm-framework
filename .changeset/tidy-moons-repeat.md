---
'@egen-civitas/esm-offline': patch
---

`service-worker.ts` : `workbox-window` passe d'un import statique à un import dynamique dans `registerEgenServiceWorker`. Le paquet UMD n'expose pas d'export ESM nommé `Workbox` sous Node : le module `esm-offline` (et donc `esm-framework` qui le ré-exporte) redevient importable hors bundler, et la librairie n'est chargée qu'à l'enregistrement du service worker. Aucun changement d'API.
