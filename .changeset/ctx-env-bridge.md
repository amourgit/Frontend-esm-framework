---
'@egen-civitas/esm-globals': minor
'@egen-civitas/rspack-config': minor
'@egen-civitas/esm-app-shell': minor
'@egen-civitas/egen': minor
---

Ajout du canal `.env` `EGEN_CTX_*` (système de contexte organisationnel Espace/Site, côté Core) : le préfixe devient public (`PUBLIC_ENV_PREFIXES`), le shell et `egen develop` relaient les 13 variables vers `window.egenCtx*` (mêmes mécaniques que `EGEN_TENANT_*`), les globals sont typés dans `esm-globals`, et `.env.defaults` fixe `EGEN_CTX_MODE=off` (système éteint par défaut, aucune trace dans le rendu quand rien n'est défini). Un test de dérive verrouille la synchronisation des tables du pont.
