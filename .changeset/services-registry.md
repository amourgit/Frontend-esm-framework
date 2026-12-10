---
'@egen-civitas/esm-runtime-config': minor
'@egen-civitas/esm-api': minor
---

Registre de services remplaçables (FW-24, ADR-24). `esm-runtime-config` : `defineService`, `getService`, `overrideService` (remplacer, ou envelopper avec une fonction `(previous) => impl`, annulation idempotente) et `listServices`. `esm-api` : trois services par défaut, au comportement inchangé : `session` (`SessionProvider`, lecture REST de la session), `authorization` (`AccessPolicy` : super-utilisateur et privilèges, rôle « System Developer » par défaut) et `http.transport` (`HttpTransport`, `window.fetch` résolu à chaque appel). `egenFetch`, `refetchCurrentUser` et `userHasAccess` passent par ces services.
