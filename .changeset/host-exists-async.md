---
'@egen-civitas/esm-embed-host': patch
---

Correctif : `navigation.exists` renvoyait toujours `true` lorsque `routeExists` est asynchrone (la promesse était convertie en booléen au lieu d'être attendue). Le résultat est maintenant celui de la promesse.
