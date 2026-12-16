# @egen-civitas/esm-state

## 1.1.0

### Minor Changes

- 070b18a: feat(regions): les pages se placent dans les régions (`region`), vivent à la navigation (`lifecycle` : route, kept, permanent), règles de visibilité par route, instantanés d'état liés à l'utilisateur (`useSnapshotState`)

### Patch Changes

- Updated dependencies [070b18a]
  - @egen-civitas/esm-globals@4.3.0

## 1.0.6

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0
  - @egen-civitas/esm-utils@2.0.3

## 1.0.5

### Patch Changes

- dc0da4a: Lecture de la configuration d'exécution via `getFrameworkConfig()` (FW-22a) au lieu des globales `window` (`offlineEnabled`, `egenDevNoAuth`, `spaEnv`). Comportement inchangé : les globales sont lues par le pont d'environnement d'`esm-runtime-config`. Nouvelle dépendance de pair `@egen-civitas/esm-runtime-config` (`>=0.2.0 <1.0.0`).
- Updated dependencies [dc0da4a]
- Updated dependencies [d8bf0e0]
  - @egen-civitas/esm-globals@3.0.1
  - @egen-civitas/esm-utils@2.0.2
  - @egen-civitas/esm-runtime-config@0.3.0

## 1.0.4

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-utils@2.0.1

## 1.0.3

### Patch Changes

- Updated dependencies [159db44]
  - @egen-civitas/esm-utils@2.0.0
  - @egen-civitas/esm-globals@2.0.0

## 1.0.2

### Patch Changes

- d69a61c: Les fichiers `mock.ts` / `mock-jest.ts` de ces paquets importent `./src/...`, mais `src` n'était pas publié sur npm : tout test consommateur qui utilisait `@egen-civitas/esm-framework/mock` échouait avec « Failed to resolve import ./src/index ». `src` est désormais publié (sans les fichiers `*.test.*`). `esm-api` : les mocks exportent aussi `isDevAuthBypassEnabled` et `applyDevAuthBypassForLogin` (désactivés par défaut), absents jusqu'ici alors qu'ils font partie de l'API publique.
- Updated dependencies [d69a61c]
  - @egen-civitas/esm-utils@1.0.2
