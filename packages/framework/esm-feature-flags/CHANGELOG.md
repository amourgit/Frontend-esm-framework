# @egen-civitas/esm-feature-flags

## 1.0.6

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0
  - @egen-civitas/esm-state@1.0.6

## 1.0.5

### Patch Changes

- 2c0df84: Lecture de `spaBase`, `egenBase` et `egenTarget` via `getFrameworkConfig()` et du pont natif via `getHostBridgeObject()` (FW-22), au lieu des globales `window`. Comportement inchangé, y compris quand `egenBase` est absent (`makeUrl` produit toujours `undefined/…`, `interpolateUrl` reçoit `undefined`). `esm-context`, `esm-feature-flags`, `esm-navigation`, `esm-offline` et `esm-platform` déclarent la dépendance de pair `@egen-civitas/esm-runtime-config`.
- Updated dependencies [2c0df84]
- Updated dependencies [173cef8]
  - @egen-civitas/esm-globals@3.0.2
  - @egen-civitas/esm-runtime-config@0.4.0
  - @egen-civitas/esm-state@1.0.5

## 1.0.4

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-state@1.0.4

## 1.0.3

### Patch Changes

- f56b2de: Premiers tests du paquet (enregistrement, persistance, restauration, abonnement, nettoyage) ; aucun changement de comportement.

## 1.0.2

### Patch Changes

- Updated dependencies [159db44]
  - @egen-civitas/esm-globals@2.0.0
  - @egen-civitas/esm-state@1.0.3
