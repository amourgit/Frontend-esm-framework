---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-host': minor
---

SSO silencieux des apps embarquées (`auth.silentSso`, manifeste v2). L'app déclare un chemin
interne qui démarre son propre flux OIDC silencieux (ex. `/oauth/openid/login?prompt=none`) ; le Shell
le charge dans une iframe cachée au montage via la nouvelle option `silentSso` du host, puis recharge
l'app une fois : une session Keycloak existante donne une session app sans UI, sinon l'app retombe sur
sa page de login. Aucun jeton ne transite par le Core — l'identité vient toujours de Keycloak
(règle d'or inchangée). `auth` est un champ réservé à `manifestVersion: 2` et validé comme chemin
interne (query admise, jamais d'URL externe).
