# @egen-civitas/esm-platform

## 1.3.4

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0

## 1.3.3

### Patch Changes

- 2c0df84: Lecture de `spaBase`, `egenBase` et `egenTarget` via `getFrameworkConfig()` et du pont natif via `getHostBridgeObject()` (FW-22), au lieu des globales `window`. Comportement inchangé, y compris quand `egenBase` est absent (`makeUrl` produit toujours `undefined/…`, `interpolateUrl` reçoit `undefined`). `esm-context`, `esm-feature-flags`, `esm-navigation`, `esm-offline` et `esm-platform` déclarent la dépendance de pair `@egen-civitas/esm-runtime-config`.
- Updated dependencies [2c0df84]
- Updated dependencies [173cef8]
  - @egen-civitas/esm-globals@3.0.2
  - @egen-civitas/esm-runtime-config@0.4.0

## 1.3.2

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-globals@3.0.0

## 1.3.1

### Patch Changes

- 97e3565: Documentation (C10) : table des codes d'erreur et schéma du pont Host ↔ WebView (protocole v1) dans le README ; état d'avancement des mocks corrigé.

## 1.3.0

### Minor Changes

- 522d154: Capacités natives P0 (C7) : `session`, `secureStorage`, `openExternal` et `lifecycle` branchées sur le client de pont, avec validation des réponses du Host (en-tête d'autorisation sans CR/LF, types stricts) et des arguments avant envoi. Session native (D4) : le Shell pose, de façon synchrone au début de `run()`, un fournisseur d'autorisation d'`egenFetch` qui attend le handshake ; sans effet en Web.

### Patch Changes

- Updated dependencies [a5d28d9]
  - @egen-civitas/esm-globals@2.3.0

## 1.2.0

### Minor Changes

- c5d96c9: Client du protocole Host v1 (C5) : `createBridgeClient` (handshake mémorisé, délais, concurrence, messages invalides ignorés et comptés), `getHostInfo()`, `getHostBridge()`, `createMockHost()` (testing). En natif, `getPlatform().ready` attend désormais le handshake et rejette `INCOMPATIBLE` si le Host est de version incompatible ou annonce une autre plateforme. Aucun changement en Web.
- 340f5fe: Registre de capacités (C6).

  - `esm-platform` : `src/registry.ts` devient l'unique description des capacités (version, méthodes, adaptateurs Web et natif) ; le gabarit « indisponible », les adaptateurs, le handshake et la disponibilité en sont dérivés. Une capacité n'est disponible que si le Host l'annonce dans une version supérieure ou égale à celle du registre. `Platform` est dérivé de `CapabilityInterfaces`, extensible par fusion de déclaration. Procédure « ajouter une capacité » dans le README ; comportement des 9 capacités v1 inchangé.
  - `esm-globals` : `EgenCapabilityExtensions` permet d'étendre `CapabilityName` sans modifier ce paquet. Les 9 noms v1 restent une union fermée.

### Patch Changes

- Updated dependencies [340f5fe]
  - @egen-civitas/esm-globals@2.2.0

## 1.1.0

### Minor Changes

- d1d2d7d: Contrat d'app multiplateforme (F2) : `EgenAppRoutes.platforms` et `requiredCapabilities`. `registerApp` écarte (sans rien enregistrer) une app non éligible à la plateforme ou dont une capacité requise manque. `esm-globals` : `setCapabilityResolver` / `hasCapability`. `esm-platform` : `registerPlatformCapabilities()`. Shell : capacités rendues consultables avant l'enregistrement des apps. Sans champs dans `routes.json`, comportement inchangé.

### Patch Changes

- Updated dependencies [d1d2d7d]
- Updated dependencies [669cbd6]
- Updated dependencies [5958a56]
  - @egen-civitas/esm-globals@2.1.0
