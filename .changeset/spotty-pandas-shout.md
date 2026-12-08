---
'@egen-civitas/esm-framework': major
---

Retrait d'`@egen-civitas/esm-styleguide` du framework : le design system et les composants UI ne sont plus développés ni ré-exportés ici.

- `esm-framework` ne fait plus `export * from '@egen-civitas/esm-styleguide'` (index et internal).
- Les mocks `@egen-civitas/esm-framework/mock` et `/mock-jest` n'exposent plus les composants ni les mocks du styleguide (`esm-styleguide/ui`, `esm-styleguide/mock`, `showNotification`, `showToast`, `showSnackbar`, `showModal`, workspaces, datepickers, etc.). Les consommateurs de tests doivent importer `@egen-civitas/esm-styleguide/mock` directement pour les mocks UI.
- Le package `@egen-civitas/esm-styleguide` et l'outillage `@egen-civitas/storybook` (privé) sont retirés du workspace : ils ne seront plus publiés depuis ce dépôt. La dernière version npm reste disponible pour les consommateurs existants.

**Migration** : importer les composants UI depuis `@egen-civitas/esm-styleguide` (npm) au lieu de `@egen-civitas/esm-framework`. À terme, le styleguide est repris en charge par le repo Core.
