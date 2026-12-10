# @egen-civitas/esm-runtime-config

## 0.5.0

### Minor Changes

- 72fd864: Registre de services remplaçables (FW-24, ADR-24). `esm-runtime-config` : `defineService`, `getService`, `overrideService` (remplacer, ou envelopper avec une fonction `(previous) => impl`, annulation idempotente) et `listServices`. `esm-api` : trois services par défaut, au comportement inchangé : `session` (`SessionProvider`, lecture REST de la session), `authorization` (`AccessPolicy` : super-utilisateur et privilèges, rôle « System Developer » par défaut) et `http.transport` (`HttpTransport`, `window.fetch` résolu à chaque appel). `egenFetch`, `refetchCurrentUser` et `userHasAccess` passent par ces services.

## 0.4.0

### Minor Changes

- 173cef8: Globales de l'hôte (FW-22) : trois nouvelles clés issues de `window` (`paths.spaBase` ← `spaBase`, `paths.apiBase` ← `egenBase`, `platform.target` ← `egenTarget`) avec les conversions `string` et `target` du pont d'environnement ; une transformation qui retourne `undefined` signifie « absente » (la clé retombe sur son défaut). Nouvel accesseur de capacité `getHostBridgeObject()` pour le pont natif, hors du magasin qui gèle en profondeur. `getEgenSpaBase()` reste une API du shell (ADR-23).

## 0.3.0

### Minor Changes

- d8bf0e0: Pont d'environnement (FW-22a) : les globales `window` posées par le shell (`offlineEnabled`, `serviceWorkerEnabled`, `egenDevNoAuth`, `spaEnv`) alimentent quatre nouvelles clés (`offline.enabled`, `offline.serviceWorker.enabled`, `dev.authBypass`, `dev.environment`) comme source `env-bridge`, avec synchronisation paresseuse et idempotente. `ConfigStore` gagne `set` et `unset`. `framework-configurables.json` expose la table de pont.

## 0.2.0

### Minor Changes

- 3eb3df8: Liste publiée des clés (FW-21, règle C5) : `framework-configurables.json` généré depuis les définitions de clés (chemin, type, défaut, propriétaire, dynamique, version, `guarded`), exporté par le paquet, avec un générateur et un test de synchronisation. La règle ESLint interne `configurables-complete` et le contrôle `no-business-code` s'appuient dessus.

## 0.1.0

### Minor Changes

- 22b5b29: Nouveau paquet `esm-runtime-config` (FW-20) : configuration d'exécution du framework avec clés typées et valeurs par défaut, priorité déterministe des sources, validation atomique, verrouillage des clés statiques, notifications pour les clés dynamiques et rapport de configuration effective. Aucune dépendance. Contrat initial : quatre clés (`paths.restBase`, `paths.themeEndpoint`, `paths.themeAppliedEndpoint`, `http.suppressAuthChallengeHeader`) dont les défauts reproduisent les valeurs actuelles.
