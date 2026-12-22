---
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/esm-embed-protocol': patch
---

SSO silencieux : l'iframe visible passe une seule fois par l'entrée SSO de l'app (`?egen_return=`). Suppression de la sonde cachée et des trois rechargements (lenteur, clignotement, flux OIDC concurrents).
