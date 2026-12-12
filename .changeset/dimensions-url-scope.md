---
'@egen-civitas/esm-dimensions': minor
'@egen-civitas/esm-globals': minor
'@egen-civitas/esm-routes': minor
'@egen-civitas/esm-framework': minor
---

La dimension active fait partie de la base du SPA (`/egen/espace/bibliotheque-universitaire/…`) : contrôle strict de
l'adresse, `slug` et `access` sur les instances, vérification serveur branchable. Les paramètres `?dim.*` sont retirés.
Le shell doit fournir `window.setEgenSpaScope`.
