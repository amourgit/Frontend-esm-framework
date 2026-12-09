---
'@egen-civitas/esm-api': patch
'@egen-civitas/esm-context': patch
'@egen-civitas/esm-dynamic-loading': patch
'@egen-civitas/esm-feature-flags': patch
'@egen-civitas/esm-globals': patch
'@egen-civitas/esm-navigation': patch
'@egen-civitas/esm-offline': patch
'@egen-civitas/esm-platform': patch
---

Lecture de `spaBase`, `egenBase` et `egenTarget` via `getFrameworkConfig()` et du pont natif via `getHostBridgeObject()` (FW-22), au lieu des globales `window`. Comportement inchangé, y compris quand `egenBase` est absent (`makeUrl` produit toujours `undefined/…`, `interpolateUrl` reçoit `undefined`). `esm-context`, `esm-feature-flags`, `esm-navigation`, `esm-offline` et `esm-platform` déclarent la dépendance de pair `@egen-civitas/esm-runtime-config`.
