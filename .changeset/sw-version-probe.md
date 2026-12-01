---
'@egen-civitas/esm-app-shell': minor
---

Correctif de la détection des déploiements : une SPA déjà chargée ne retélécharge pas ses modules, donc les ETag des ressources interceptées ne suffisent pas — le SW sonde désormais `version.json` (endpoint `serve-prod` : hash des `dist/` shell/apps/externes, `no-store`) toutes les 30 s d'activité et à son démarrage, en plus du suivi ETag/Last-Modified par ressource. Sans endpoint `version.json` (hôtes autres que `serve-prod`), la sonde est simplement inactive.
