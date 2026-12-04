---
'@egen-civitas/esm-globals': minor
'@egen-civitas/esm-app-shell': minor
'@egen-civitas/egen': minor
---

Canal `.env` `EGEN_CTX_*` : deux variables de plus relayées vers `window` — `EGEN_CTX_DEFAULT_SPACE_NAME` (`egenCtxDefaultSpaceName`) et `EGEN_CTX_DEFAULT_SITE_NAME` (`egenCtxDefaultSiteName`), les noms affichés de l'Espace et du Site par défaut du système de contexte (Core). Le framework ne fait que les transporter (aucun défaut, aucune validation : le Core exige leur présence dès que son système est actif).
