# @egen-civitas/esm-navigation

## 1.1.4

### Patch Changes

- 623b3d9: `navigate()` : un chemin qui partage seulement le **préfixe** de la base du SPA (ex. `/egen-civitas/...` pour une base
  `/egen`) n'est plus pris pour une page de l'application.

## 1.1.3

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0
  - @egen-civitas/esm-platform@1.3.4
  - @egen-civitas/esm-state@1.0.6

## 1.1.2

### Patch Changes

- 2c0df84: Lecture de `spaBase`, `egenBase` et `egenTarget` via `getFrameworkConfig()` et du pont natif via `getHostBridgeObject()` (FW-22), au lieu des globales `window`. Comportement inchangé, y compris quand `egenBase` est absent (`makeUrl` produit toujours `undefined/…`, `interpolateUrl` reçoit `undefined`). `esm-context`, `esm-feature-flags`, `esm-navigation`, `esm-offline` et `esm-platform` déclarent la dépendance de pair `@egen-civitas/esm-runtime-config`.
- Updated dependencies [2c0df84]
- Updated dependencies [173cef8]
  - @egen-civitas/esm-globals@3.0.2
  - @egen-civitas/esm-platform@1.3.3
  - @egen-civitas/esm-runtime-config@0.4.0
  - @egen-civitas/esm-state@1.0.5

## 1.1.1

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-platform@1.3.2
  - @egen-civitas/esm-state@1.0.4

## 1.1.0

### Minor Changes

- 42d5a4e: Sécurité (G1, G3) : le build du shell échoue si un nom des ponts `EGEN_AI_*` / `EGEN_TENANT_*` évoque un secret. En natif, `navigate()` envoie les URL absolues par `platform.openExternal` au lieu de remplacer le SPA dans le WebView, et `switch_tenant` (changement d'établissement par sous-domaine) est refusé. Web inchangé.

### Patch Changes

- Updated dependencies [cc6cd1a]
  - @egen-civitas/esm-globals@2.4.0

## 1.0.2

### Patch Changes

- c82f723: Corrige une série de dépendances manquantes/mal déclarées trouvées en débloquant la CI (l'installation était bloquée depuis fin août, masquant ces problèmes) :

  - `esm-tenant` : `happy-dom` manquait alors que ses tests l'utilisent (ni dep, ni peerDep) → ajouté en devDependency.
  - `esm-ai-tools` : `swr` est chargé via un `import()` dynamique dans `native/index.ts` mais n'était déclaré nulle part → ajouté en peerDependency (`2.x`, cohérent avec `esm-styleguide`/`esm-react-utils`/`esm-framework`).
  - `esm-api`, `esm-data-api` : `rxjs` utilisé au runtime mais absent de peerDependencies → ajouté (`7.x`).
  - `esm-navigation`, `esm-styleguide`, `esm-react-utils` : `single-spa` utilisé au runtime mais absent de peerDependencies → ajouté (`6.x`).
  - `esm-extensions` : `react` utilisé au runtime mais absent de peerDependencies → ajouté (`18.x`).
  - `esm-ai-framework` : `framework.test.ts` faisait `require('@egen-civitas/esm-ai-tools')` en plein milieu du corps de 3 tests (au lieu d'un import statique en haut de fichier) — ce require contournait le mock de `@egen-civitas/esm-styleguide` et déclenchait une résolution Node native qui tentait de charger pour de vrai des fichiers `.module.scss` compilés (`Unknown file extension ".scss"`). Remplacé par un import statique de `hasTool`/`getTool`/`overrideTool`, et ajout d'un `vi.mock('@egen-civitas/esm-styleguide', ...)` en tête de fichier (même pattern déjà utilisé dans `esm-ai-tools/src/native/native.test.ts`).

  Tous les fixes vérifiés par reproduction isolée réelle (installation + exécution effective des tests concernés), pas seulement par lecture de code.
