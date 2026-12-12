# @egen-civitas/esm-offline

## 1.0.8

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0
  - @egen-civitas/esm-api@4.1.1
  - @egen-civitas/esm-state@1.0.6

## 1.0.7

### Patch Changes

- 2c0df84: Lecture de `spaBase`, `egenBase` et `egenTarget` via `getFrameworkConfig()` et du pont natif via `getHostBridgeObject()` (FW-22), au lieu des globales `window`. Comportement inchangé, y compris quand `egenBase` est absent (`makeUrl` produit toujours `undefined/…`, `interpolateUrl` reçoit `undefined`). `esm-context`, `esm-feature-flags`, `esm-navigation`, `esm-offline` et `esm-platform` déclarent la dépendance de pair `@egen-civitas/esm-runtime-config`.
- Updated dependencies [2c0df84]
- Updated dependencies [173cef8]
  - @egen-civitas/esm-api@4.0.2
  - @egen-civitas/esm-globals@3.0.2
  - @egen-civitas/esm-runtime-config@0.4.0
  - @egen-civitas/esm-state@1.0.5

## 1.0.6

### Patch Changes

- c35a1e0: `service-worker.ts` : `workbox-window` passe d'un import statique à un import dynamique dans `registerEgenServiceWorker`. Le paquet UMD n'expose pas d'export ESM nommé `Workbox` sous Node : le module `esm-offline` (et donc `esm-framework` qui le ré-exporte) redevient importable hors bundler, et la librairie n'est chargée qu'à l'enregistrement du service worker. Aucun changement d'API.

## 1.0.5

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-api@4.0.0
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-state@1.0.4

## 1.0.4

### Patch Changes

- Updated dependencies [d1d2d7d]
- Updated dependencies [669cbd6]
- Updated dependencies [5958a56]
  - @egen-civitas/esm-globals@2.1.0
  - @egen-civitas/esm-api@3.0.0

## 1.0.3

### Patch Changes

- Updated dependencies [159db44]
  - @egen-civitas/esm-api@2.0.0
  - @egen-civitas/esm-globals@2.0.0
  - @egen-civitas/esm-state@1.0.3

## 1.0.2

### Patch Changes

- bf22033: `uuid` passe en 14 (ESM, types intégrés ; `@types/uuid` retiré). Seul `v4()` est utilisé. `esm-styleguide` importe `uuid` (workspaces2) sans le déclarer : la dépendance est maintenant déclarée.
