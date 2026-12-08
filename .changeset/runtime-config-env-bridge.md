---
'@egen-civitas/esm-runtime-config': minor
---

Pont d'environnement (FW-22a) : les globales `window` posées par le shell (`offlineEnabled`, `serviceWorkerEnabled`, `egenDevNoAuth`, `spaEnv`) alimentent quatre nouvelles clés (`offline.enabled`, `offline.serviceWorker.enabled`, `dev.authBypass`, `dev.environment`) comme source `env-bridge`, avec synchronisation paresseuse et idempotente. `ConfigStore` gagne `set` et `unset`. `framework-configurables.json` expose la table de pont.
