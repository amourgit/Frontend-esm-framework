# @egen-civitas/esm-vue-utils

## 0.2.1

### Patch Changes

- 131d274: Nettoyage de lint sans changement de comportement : import dupliqué fusionné (`egen`, `devserver`), commentaire `eslint-disable` visant une règle inexistante retiré (`esm-styleguide`, loader), expression sans effet rendue explicite et exceptions de lint justifiées (`esm-vue-utils`, `esm-styleguide`).

## 0.2.0

### Minor Changes

- f71c7f8: Nouveaux paquets : `esm-integration-utils` (socle d'intégration indépendant de la technologie d'interface : contrat de lifecycle, config, session, drapeaux, traductions, slots et parcels d'extensions) et `esm-vue-utils` (lifecycles `getSyncLifecycle`/`getAsyncLifecycle`, composables et composants `ExtensionSlot`/`Extension` pour Vue 3, par-dessus `single-spa-vue`). Aucun changement dans `esm-react-utils` ni dans les paquets existants.

### Patch Changes

- Updated dependencies [d9b2c40]
- Updated dependencies [f71c7f8]
  - @egen-civitas/esm-globals@2.5.0
  - @egen-civitas/esm-integration-utils@0.2.0
