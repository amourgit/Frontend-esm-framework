# @egen-civitas/esm-state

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
