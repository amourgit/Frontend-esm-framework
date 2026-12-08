# @egen-civitas/esm-runtime-config

## 0.3.0

### Minor Changes

- d8bf0e0: Pont d'environnement (FW-22a) : les globales `window` posées par le shell (`offlineEnabled`, `serviceWorkerEnabled`, `egenDevNoAuth`, `spaEnv`) alimentent quatre nouvelles clés (`offline.enabled`, `offline.serviceWorker.enabled`, `dev.authBypass`, `dev.environment`) comme source `env-bridge`, avec synchronisation paresseuse et idempotente. `ConfigStore` gagne `set` et `unset`. `framework-configurables.json` expose la table de pont.

## 0.2.0

### Minor Changes

- 3eb3df8: Liste publiée des clés (FW-21, règle C5) : `framework-configurables.json` généré depuis les définitions de clés (chemin, type, défaut, propriétaire, dynamique, version, `guarded`), exporté par le paquet, avec un générateur et un test de synchronisation. La règle ESLint interne `configurables-complete` et le contrôle `no-business-code` s'appuient dessus.

## 0.1.0

### Minor Changes

- 22b5b29: Nouveau paquet `esm-runtime-config` (FW-20) : configuration d'exécution du framework avec clés typées et valeurs par défaut, priorité déterministe des sources, validation atomique, verrouillage des clés statiques, notifications pour les clés dynamiques et rapport de configuration effective. Aucune dépendance. Contrat initial : quatre clés (`paths.restBase`, `paths.themeEndpoint`, `paths.themeAppliedEndpoint`, `http.suppressAuthChallengeHeader`) dont les défauts reproduisent les valeurs actuelles.
