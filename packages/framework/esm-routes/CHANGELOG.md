# @egen-civitas/esm-routes

## 1.10.0

### Minor Changes

- 9839b8d: Une seule page montée dans `page.principal` ; pages de service (`region: false`) et de repli (`fallback`) ; les régions internes d'une page sont de nouveau atteignables en mode édition.

### Patch Changes

- Updated dependencies [9839b8d]
  - @egen-civitas/esm-globals@4.5.0

## 1.9.1

### Patch Changes

- c9e1bc1: `esm-regions` : un nœud inchangé garde son identité d'un arbre à l'autre (`ResolveOptions.previous`) et les nœuds sont mémoïsés avec un contexte réduit à ce qu'ils lisent : une navigation, un survol ou une mise à jour d'une région ne redessine plus tout l'arbre.
  `esm-routes` : les anciens conteneurs d'`index.ejs` (`egen-apps-container`, rails, zones, footer…) sont traduits en régions de l'ossature `page.*` tant qu'aucun élément du DOM n'a cet identifiant ; une page dont le conteneur est introuvable n'empêche plus l'enregistrement des autres.

## 1.9.0

### Minor Changes

- 9c0cebd: feat(routes): clé `regionsRank` de `routes.json` — rang de la composition `regions` de l'app

### Patch Changes

- Updated dependencies [9c0cebd]
  - @egen-civitas/esm-globals@4.4.0

## 1.8.0

### Minor Changes

- 070b18a: feat(regions): les pages se placent dans les régions (`region`), vivent à la navigation (`lifecycle` : route, kept, permanent), règles de visibilité par route, instantanés d'état liés à l'utilisateur (`useSnapshotState`)

### Patch Changes

- Updated dependencies [070b18a]
  - @egen-civitas/esm-extensions@3.3.0
  - @egen-civitas/esm-globals@4.3.0

## 1.7.0

### Minor Changes

- a783034: feat(extensions): les apps contribuent des sous-arborescences de régions (clé `regions` de `routes.json`, registre `registerComposition`) ; une extension sans slot qui déclare `meta.region` ou `meta.regions` est posée d'office dans l'arbre

### Patch Changes

- Updated dependencies [a783034]
  - @egen-civitas/esm-extensions@3.2.0
  - @egen-civitas/esm-globals@4.2.0

## 1.6.0

### Minor Changes

- b8b8403: La dimension active fait partie de la base du SPA (`/egen/espace/bibliotheque-universitaire/…`) : contrôle strict de
  l'adresse, `slug` et `access` sur les instances, vérification serveur branchable. Les paramètres `?dim.*` sont retirés.
  Le shell doit fournir `window.setEgenSpaScope`.

### Patch Changes

- Updated dependencies [b8b8403]
  - @egen-civitas/esm-globals@4.1.0

## 1.5.0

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

## 1.4.1

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0
  - @egen-civitas/esm-extensions@3.0.0
  - @egen-civitas/esm-config@2.0.3
  - @egen-civitas/esm-dynamic-loading@2.2.4
  - @egen-civitas/esm-feature-flags@1.0.6
  - @egen-civitas/esm-utils@2.0.3

## 1.4.0

### Minor Changes

- cd734e7: Système de dimensions générique (`docs/dimensions/ARCHITECTURE.md`) :

  - nouveau paquet `esm-dimensions` : templates versionnés, instances, hiérarchie calculée, contexte actif, commandes d'administration, ports remplaçables ;
  - pipeline de visibilité neutre (`registerVisibilityPolicy`, `explainVisibility`, `invalidateVisibility`) appliqué aux extensions, pages et modals ;
  - `meta` sur les pages et les modals.

### Patch Changes

- Updated dependencies [cd734e7]
  - @egen-civitas/esm-extensions@2.8.0
  - @egen-civitas/esm-globals@3.1.0

## 1.3.3

### Patch Changes

- dc0da4a: Lecture de la configuration d'exécution via `getFrameworkConfig()` (FW-22a) au lieu des globales `window` (`offlineEnabled`, `egenDevNoAuth`, `spaEnv`). Comportement inchangé : les globales sont lues par le pont d'environnement d'`esm-runtime-config`. Nouvelle dépendance de pair `@egen-civitas/esm-runtime-config` (`>=0.2.0 <1.0.0`).
- Updated dependencies [dc0da4a]
- Updated dependencies [d8bf0e0]
  - @egen-civitas/esm-config@2.0.2
  - @egen-civitas/esm-dynamic-loading@2.2.2
  - @egen-civitas/esm-extensions@2.7.2
  - @egen-civitas/esm-globals@3.0.1
  - @egen-civitas/esm-utils@2.0.2
  - @egen-civitas/esm-runtime-config@0.3.0

## 1.3.2

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-extensions@2.7.1
  - @egen-civitas/esm-config@2.0.1
  - @egen-civitas/esm-dynamic-loading@2.2.1
  - @egen-civitas/esm-feature-flags@1.0.4
  - @egen-civitas/esm-utils@2.0.1

## 1.3.1

### Patch Changes

- 486e320: Enregistre les alias de module dans le système de configuration. Une app est connue sous son nom de paquet (clé du registre et de l'import map) et sous un alias (son espace de noms de traduction et de configuration, clé `aliases` de l'import map). Seul le nom du paquet était enregistré : une fois les alias résolus par `importDynamic`, la lecture des surcharges de traduction de l'alias (`getTranslationOverrides`) attendait indéfiniment un module jamais enregistré sous ce nom, et les composants qui suspendent sur les traductions (panneaux « Accès rapide », « Logs », composants de la TopBar…) restaient vides. `registerApp(appName, routes, aliases?)` enregistre désormais le nom du paquet ET chaque alias, `loadLifeCycles` les marque « chargés » ensemble, et le Shell fournit les alias lus dans l'import map (`invertAliases`). Sans alias, le comportement est inchangé.

## 1.3.0

### Minor Changes

- 12be954: Schéma JSON de `routes.json` (F3) publié avec le package (`@egen-civitas/esm-routes/routes.schema.json`) : pages, extensions, modals, workspaces, feature flags, dépendances backend, et les champs du contrat multiplateforme (`platforms`, `requiredCapabilities`, `frameworkRange`). Rejette les clés inconnues.
- cc6cd1a: Compatibilité vérifiable entre apps et framework (F4) : `routes.json` est estampillé avec `frameworkRange` (peerDependency valide sur `esm-framework`) ; `registerApp` écarte au démarrage, en le journalisant, une app dont la plage n'est pas satisfaite par le framework du shell. `esm-globals` : type `BuildManifest` et `validateBuildManifest()`. Une app sans `frameworkRange` (ancien format) reste acceptée.

### Patch Changes

- Updated dependencies [cc6cd1a]
  - @egen-civitas/esm-globals@2.4.0

## 1.2.0

### Minor Changes

- d1d2d7d: Contrat d'app multiplateforme (F2) : `EgenAppRoutes.platforms` et `requiredCapabilities`. `registerApp` écarte (sans rien enregistrer) une app non éligible à la plateforme ou dont une capacité requise manque. `esm-globals` : `setCapabilityResolver` / `hasCapability`. `esm-platform` : `registerPlatformCapabilities()`. Shell : capacités rendues consultables avant l'enregistrement des apps. Sans champs dans `routes.json`, comportement inchangé.

### Patch Changes

- Updated dependencies [d1d2d7d]
- Updated dependencies [669cbd6]
- Updated dependencies [5958a56]
  - @egen-civitas/esm-globals@2.1.0
  - @egen-civitas/esm-dynamic-loading@2.1.0
  - @egen-civitas/esm-extensions@2.4.1

## 1.1.0

### Minor Changes

- 8a39e13: Rails et zones ouverts aux apps distantes/fédérées : `ToolWindowMeta.iconUrl` (icône personnalisée sûre, rendue en masque monochrome), `getToolWindowMetaProblems` + avertissement précis à l'enregistrement quand une `meta` de rail est invalide (plus d'entrée ignorée en silence), `registerToolWindow` (déclaration par le code, sans `routes.json`), `openToolWindow` (ouverture sans bascule). Guide : `packages/framework/esm-extensions/TOOL-WINDOWS.md`.

### Patch Changes

- Updated dependencies [8a39e13]
- Updated dependencies [159db44]
  - @egen-civitas/esm-extensions@2.1.0
  - @egen-civitas/esm-config@2.0.0
  - @egen-civitas/esm-utils@2.0.0
  - @egen-civitas/esm-globals@2.0.0
  - @egen-civitas/esm-dynamic-loading@2.0.1
  - @egen-civitas/esm-feature-flags@1.0.2

## 1.0.3

### Patch Changes

- Updated dependencies [b8a56e7]
  - @egen-civitas/esm-extensions@2.0.0

## 1.0.2

### Patch Changes

- Updated dependencies [25b41d1]
  - @egen-civitas/esm-dynamic-loading@2.0.0
