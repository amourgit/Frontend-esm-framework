# @egen-civitas/esm-dimensions

## 0.3.1

### Patch Changes

- 95e5bc6: La racine du SPA est lue par `getFrameworkConfig()` (règle FW-22) et non plus directement sur `window.spaBase`.

## 0.3.0

### Minor Changes

- b8b8403: La dimension active fait partie de la base du SPA (`/egen/espace/bibliotheque-universitaire/…`) : contrôle strict de
  l'adresse, `slug` et `access` sur les instances, vérification serveur branchable. Les paramètres `?dim.*` sont retirés.
  Le shell doit fournir `window.setEgenSpaScope`.

## 0.2.0

### Minor Changes

- e615b13: Le placement d'une app ne vient que de l'administration (`docs/dimensions/ARCHITECTURE.md`, règle 7).

  - `esm-dimensions` : une affectation désigne une app (`module`) ou une contribution (`module/nom`, prioritaire) ; sans affectation,
    l'app est dans la dimension par défaut. `meta.dimensions` déclaré par une app n'est lu que si le réglage `declarations` est actif
    (faux par défaut : **changement de comportement**). Nouvelle commande `updateSettings` et réglages effectifs dans le contexte
    (`settings`), pour tout administrer à chaud. `setAssignment` refuse une instance inconnue. `placementOf` donne l'origine du placement.
  - `esm-extensions` : inventaire des contributions connues (`noteContribution`, `getKnownContributions`, `subscribeContributions`).
  - `esm-routes` : chaque page, extension et modal d'une app est inventoriée dès son enregistrement.

### Patch Changes

- Updated dependencies [e615b13]
  - @egen-civitas/esm-extensions@3.1.0

## 0.1.1

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-extensions@3.0.0
  - @egen-civitas/esm-state@1.0.6

## 0.1.0

### Minor Changes

- cd734e7: Système de dimensions générique (`docs/dimensions/ARCHITECTURE.md`) :

  - nouveau paquet `esm-dimensions` : templates versionnés, instances, hiérarchie calculée, contexte actif, commandes d'administration, ports remplaçables ;
  - pipeline de visibilité neutre (`registerVisibilityPolicy`, `explainVisibility`, `invalidateVisibility`) appliqué aux extensions, pages et modals ;
  - `meta` sur les pages et les modals.

### Patch Changes

- Updated dependencies [cd734e7]
  - @egen-civitas/esm-extensions@2.8.0
