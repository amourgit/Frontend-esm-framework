---
'@egen-civitas/esm-api': patch
'@egen-civitas/esm-config': patch
'@egen-civitas/esm-dynamic-loading': patch
'@egen-civitas/esm-extensions': patch
'@egen-civitas/esm-globals': patch
'@egen-civitas/esm-react-utils': patch
'@egen-civitas/esm-routes': patch
'@egen-civitas/esm-state': patch
'@egen-civitas/esm-utils': patch
'@egen-civitas/esm-framework': patch
---

Lecture de la configuration d'exécution via `getFrameworkConfig()` (FW-22a) au lieu des globales `window` (`offlineEnabled`, `egenDevNoAuth`, `spaEnv`). Comportement inchangé : les globales sont lues par le pont d'environnement d'`esm-runtime-config`. Nouvelle dépendance de pair `@egen-civitas/esm-runtime-config` (`>=0.2.0 <1.0.0`).
