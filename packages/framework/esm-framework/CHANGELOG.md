# @egen-civitas/esm-framework

## 9.12.6

### Patch Changes

- Updated dependencies [9839b8d]
  - @egen-civitas/esm-routes@1.10.0
  - @egen-civitas/esm-regions@0.14.0
  - @egen-civitas/esm-globals@4.5.0

## 9.12.5

### Patch Changes

- Updated dependencies [73775b9]
  - @egen-civitas/esm-regions@0.13.0

## 9.12.4

### Patch Changes

- Updated dependencies [c9e1bc1]
  - @egen-civitas/esm-regions@0.12.0
  - @egen-civitas/esm-routes@1.9.1

## 9.12.3

### Patch Changes

- 9c0cebd: feat(routes): clé `regionsRank` de `routes.json` — rang de la composition `regions` de l'app
- Updated dependencies [9c0cebd]
  - @egen-civitas/esm-routes@1.9.0
  - @egen-civitas/esm-globals@4.4.0

## 9.12.2

### Patch Changes

- 82a7436: feat(extensions): `registerComposition(source, document, rank)` — un rang départage les compositions (une disposition par défaut se pose à un rang négatif)
- Updated dependencies [82a7436]
  - @egen-civitas/esm-regions@0.11.1
  - @egen-civitas/esm-extensions@3.4.0

## 9.12.1

### Patch Changes

- Updated dependencies [4246307]
  - @egen-civitas/esm-regions@0.11.0

## 9.12.0

### Minor Changes

- 070b18a: feat(regions): les pages se placent dans les régions (`region`), vivent à la navigation (`lifecycle` : route, kept, permanent), règles de visibilité par route, instantanés d'état liés à l'utilisateur (`useSnapshotState`)

### Patch Changes

- Updated dependencies [070b18a]
  - @egen-civitas/esm-regions@0.10.0
  - @egen-civitas/esm-extensions@3.3.0
  - @egen-civitas/esm-routes@1.8.0
  - @egen-civitas/esm-globals@4.3.0
  - @egen-civitas/esm-state@1.1.0
  - @egen-civitas/esm-react-utils@3.3.0
  - @egen-civitas/esm-api@4.2.0

## 9.11.0

### Minor Changes

- a783034: feat(extensions): les apps contribuent des sous-arborescences de régions (clé `regions` de `routes.json`, registre `registerComposition`) ; une extension sans slot qui déclare `meta.region` ou `meta.regions` est posée d'office dans l'arbre

### Patch Changes

- Updated dependencies [a783034]
  - @egen-civitas/esm-regions@0.9.0
  - @egen-civitas/esm-extensions@3.2.0
  - @egen-civitas/esm-routes@1.7.0
  - @egen-civitas/esm-globals@4.2.0

## 9.10.0

### Minor Changes

- 9eaace4: feat(regions): régions en bloc (`rules.block`, `rules.lock`, règles fermes déclarées par les apps) ; masquer une région garde tout son contenu monté avec son état (`keepHidden`, `TreeNode.hidden`)

### Patch Changes

- Updated dependencies [9eaace4]
  - @egen-civitas/esm-regions@0.8.0

## 9.9.2

### Patch Changes

- Updated dependencies [875c439]
  - @egen-civitas/esm-regions@0.7.0

## 9.9.1

### Patch Changes

- Updated dependencies [aa2cc5a]
  - @egen-civitas/esm-regions@0.6.0

## 9.9.0

### Minor Changes

- 1498080: Une région contient tout : `<Region>` imbriquées comme des dossiers, tout composant comme un fichier déplaçable sans remontage (`RegionItem`), et secours `?regions=safe`.

### Patch Changes

- Updated dependencies [1498080]
  - @egen-civitas/esm-regions@0.5.0

## 9.8.0

### Minor Changes

- 0d0b9bd: Mode édition global (`setEditMode`/`useEditMode`), cadre et nom au survol seulement, panneau ouvert à côté de la région cliquée, clic droit libre.

### Patch Changes

- Updated dependencies [0d0b9bd]
  - @egen-civitas/esm-regions@0.4.0

## 9.7.0

### Minor Changes

- f395790: **Rupture** : les rôles et la politique de droits sont retirés ; `hideOn` et les appareils figés sont remplacés par
  des écrans définis explicitement (intervalle ou valeur unique) qui surchargent tout réglage, placement compris.
  Les apps configurent tout via `meta.region` / `meta.regions`, et la couche la plus haute (l'UI) prime toujours.

### Patch Changes

- Updated dependencies [f395790]
  - @egen-civitas/esm-regions@0.3.0

## 9.6.0

### Minor Changes

- 25e92aa: Registre des éléments non placés (`move` avec `parent: null`), glisser-déposer pendant l'édition, lot de commandes
  atomique, état transmis aux extensions, filtre de disponibilité et sources d'éléments multiples.

### Patch Changes

- Updated dependencies [25e92aa]
  - @egen-civitas/esm-regions@0.2.0

## 9.5.0

### Minor Changes

- 65fa40d: Moteur de régions : régions imbriquées en JSON, couches de surcharge, droits, brouillon avec conflits et historique, rendu React et interactions d'édition.

### Patch Changes

- Updated dependencies [65fa40d]
  - @egen-civitas/esm-regions@0.1.0

## 9.4.1

### Patch Changes

- 6fc30a4: L'entrée `src/internal`, celle que le shell partage aux apps, réexporte `esm-matching`, `esm-context` et
  `esm-dimensions` comme `index` : les apps ne meurent plus au chargement (`matchRule is not a function`).

## 9.4.0

### Minor Changes

- d0407a6: Mode immédiat `engine.test(donnée)` : même décision que `run`, sans attente ni action, pour filtrer pendant un rendu.

### Patch Changes

- Updated dependencies [d0407a6]
  - @egen-civitas/esm-matching@0.2.0

## 9.3.0

### Minor Changes

- 2278bc5: Nouveau moteur générique de matching : règles typées, groupes ET/OU imbriqués, catégories, progression en temps réel, actions contrôlées et hooks React.

### Patch Changes

- Updated dependencies [95e5bc6]
- Updated dependencies [2278bc5]
  - @egen-civitas/esm-dimensions@0.3.1
  - @egen-civitas/esm-matching@0.1.0

## 9.2.0

### Minor Changes

- b8b8403: La dimension active fait partie de la base du SPA (`/egen/espace/bibliotheque-universitaire/…`) : contrôle strict de
  l'adresse, `slug` et `access` sur les instances, vérification serveur branchable. Les paramètres `?dim.*` sont retirés.
  Le shell doit fournir `window.setEgenSpaScope`.

### Patch Changes

- Updated dependencies [b8b8403]
  - @egen-civitas/esm-dimensions@0.3.0
  - @egen-civitas/esm-globals@4.1.0
  - @egen-civitas/esm-routes@1.6.0

## 9.1.0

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
  - @egen-civitas/esm-dimensions@0.2.0
  - @egen-civitas/esm-extensions@3.1.0
  - @egen-civitas/esm-routes@1.5.0

## 9.0.0

### Major Changes

- e774d2a: Retrait complet de l'ancien modèle Espace / Site, remplacé par le système de dimensions (`docs/dimensions/ARCHITECTURE.md`).

  **Changements cassants**

  - `esm-globals` : suppression des types `Window.egenCtx*` (`egenCtxMode`, `egenCtxDefaultSpace`, …).
  - `esm-extensions` : suppression de `NavEntryMeta.workspaces`, de `NAV_ALL_WORKSPACES` et de `isNavEntryInWorkspace`. La visibilité d'une
    contribution se déclare avec `meta.dimensions` (identifiants d'instances) et se calcule avec le pipeline de visibilité.
  - `rspack-config` : `PUBLIC_ENV_PREFIXES` ne contient plus `EGEN_CTX_` ; `EGEN_CTX_MODE` n'a plus de défaut dans `.env.defaults`.
  - `esm-framework` : les exports ci-dessus disparaissent de la façade et des mocks.

  **Migration** : remplacer `workspaces: ['a']` par `dimensions: ['<idInstance>']`, et supprimer les variables `EGEN_CTX_*` des fichiers `.env`.

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0
  - @egen-civitas/esm-extensions@3.0.0
  - @egen-civitas/esm-api@4.1.1
  - @egen-civitas/esm-config@2.0.3
  - @egen-civitas/esm-context@1.0.6
  - @egen-civitas/esm-dimensions@0.1.1
  - @egen-civitas/esm-dynamic-loading@2.2.4
  - @egen-civitas/esm-error-handling@1.0.4
  - @egen-civitas/esm-feature-flags@1.0.6
  - @egen-civitas/esm-navigation@1.1.3
  - @egen-civitas/esm-offline@1.0.8
  - @egen-civitas/esm-platform@1.3.4
  - @egen-civitas/esm-react-utils@3.2.2
  - @egen-civitas/esm-routes@1.4.1
  - @egen-civitas/esm-state@1.0.6
  - @egen-civitas/esm-utils@2.0.3

## 8.1.1

### Patch Changes

- Updated dependencies [72fd864]
  - @egen-civitas/esm-runtime-config@0.5.0
  - @egen-civitas/esm-api@4.1.0

## 8.1.0

### Minor Changes

- cd734e7: Système de dimensions générique (`docs/dimensions/ARCHITECTURE.md`) :

  - nouveau paquet `esm-dimensions` : templates versionnés, instances, hiérarchie calculée, contexte actif, commandes d'administration, ports remplaçables ;
  - pipeline de visibilité neutre (`registerVisibilityPolicy`, `explainVisibility`, `invalidateVisibility`) appliqué aux extensions, pages et modals ;
  - `meta` sur les pages et les modals.

### Patch Changes

- Updated dependencies [cd734e7]
  - @egen-civitas/esm-dimensions@0.1.0
  - @egen-civitas/esm-extensions@2.8.0
  - @egen-civitas/esm-globals@3.1.0
  - @egen-civitas/esm-routes@1.4.0

## 8.0.2

### Patch Changes

- Updated dependencies [2c0df84]
- Updated dependencies [173cef8]
  - @egen-civitas/esm-api@4.0.2
  - @egen-civitas/esm-context@1.0.5
  - @egen-civitas/esm-dynamic-loading@2.2.3
  - @egen-civitas/esm-feature-flags@1.0.5
  - @egen-civitas/esm-globals@3.0.2
  - @egen-civitas/esm-navigation@1.1.2
  - @egen-civitas/esm-offline@1.0.7
  - @egen-civitas/esm-platform@1.3.3
  - @egen-civitas/esm-runtime-config@0.4.0

## 8.0.1

### Patch Changes

- dc0da4a: Lecture de la configuration d'exécution via `getFrameworkConfig()` (FW-22a) au lieu des globales `window` (`offlineEnabled`, `egenDevNoAuth`, `spaEnv`). Comportement inchangé : les globales sont lues par le pont d'environnement d'`esm-runtime-config`. Nouvelle dépendance de pair `@egen-civitas/esm-runtime-config` (`>=0.2.0 <1.0.0`).
- Updated dependencies [dc0da4a]
- Updated dependencies [d8bf0e0]
  - @egen-civitas/esm-api@4.0.1
  - @egen-civitas/esm-config@2.0.2
  - @egen-civitas/esm-dynamic-loading@2.2.2
  - @egen-civitas/esm-extensions@2.7.2
  - @egen-civitas/esm-globals@3.0.1
  - @egen-civitas/esm-react-utils@3.2.1
  - @egen-civitas/esm-routes@1.3.3
  - @egen-civitas/esm-state@1.0.5
  - @egen-civitas/esm-utils@2.0.2
  - @egen-civitas/esm-runtime-config@0.3.0

## 8.0.0

### Major Changes

- ec863f4: Retrait d'`@egen-civitas/esm-styleguide` du framework : le design system et les composants UI ne sont plus développés ni ré-exportés ici.

  - `esm-framework` ne fait plus `export * from '@egen-civitas/esm-styleguide'` (index et internal).
  - Les mocks `@egen-civitas/esm-framework/mock` et `/mock-jest` n'exposent plus les composants ni les mocks du styleguide (`esm-styleguide/ui`, `esm-styleguide/mock`, `showNotification`, `showToast`, `showSnackbar`, `showModal`, workspaces, datepickers, etc.). Les consommateurs de tests doivent importer `@egen-civitas/esm-styleguide/mock` directement pour les mocks UI.
  - Le package `@egen-civitas/esm-styleguide` et l'outillage `@egen-civitas/storybook` (privé) sont retirés du workspace : ils ne seront plus publiés depuis ce dépôt. La dernière version npm reste disponible pour les consommateurs existants.

  **Migration** : importer les composants UI depuis `@egen-civitas/esm-styleguide` (npm) au lieu de `@egen-civitas/esm-framework`. À terme, le styleguide est repris en charge par le repo Core.

### Patch Changes

- Updated dependencies [c35a1e0]
  - @egen-civitas/esm-offline@1.0.6

## 7.0.0

### Major Changes

- 59b3f83: Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-api@4.0.0
  - @egen-civitas/esm-react-utils@3.2.0
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-data-api@3.0.1
  - @egen-civitas/esm-extensions@2.7.1
  - @egen-civitas/esm-offline@1.0.5
  - @egen-civitas/esm-styleguide@7.8.1
  - @egen-civitas/esm-config@2.0.1
  - @egen-civitas/esm-context@1.0.4
  - @egen-civitas/esm-dynamic-loading@2.2.1
  - @egen-civitas/esm-error-handling@1.0.3
  - @egen-civitas/esm-feature-flags@1.0.4
  - @egen-civitas/esm-navigation@1.1.1
  - @egen-civitas/esm-platform@1.3.2
  - @egen-civitas/esm-routes@1.3.2
  - @egen-civitas/esm-state@1.0.4
  - @egen-civitas/esm-utils@2.0.1

## 6.1.0

### Minor Changes

- d425388: Restitue les sons d'interface (`playXboxSound`, `toggleXboxAudio`, `isXboxAudioMuted`, type `XboxSoundType`). Ce module de synthèse audio générique se trouvait dans l'ancien dossier `assistant/` et a été supprimé par erreur avec lui ; il est maintenant dans `esm-styleguide/src/ui-sound/`, sans aucun lien avec l'ancienne couche d'assistance. Les apps Annuaire, Informations et Sites l'utilisent.

### Patch Changes

- Updated dependencies [d425388]
  - @egen-civitas/esm-styleguide@7.1.0

## 6.0.0

### Major Changes

- b2d283e: Retrait radical de l'ancienne couche d'assistance par agent. Elle était trop rigide et sera reconstruite sur une base saine, selon la nouvelle architecture documentée dans le dépôt Core (dossier de documentation de l'intégration de l'agent).

  - **Packages supprimés** : les sept packages de l'ancienne couche (configuration, canal, contexte, événements, extensions, outils, façade). Le tag `pre-retrait-assistance-2026-11-25` conserve l'état précédent.
  - `esm-framework` : ne ré-exporte plus la façade de l'ancienne couche. **Rupture** pour tout consommateur qui l'importait via `esm-framework`.
  - `esm-styleguide` : le dossier `assistant/` est supprimé (orbe, robot 3D, scène Spline, saisie de prompt, fond d'érosion, modale « verre d'eau », audio), ainsi que les jetons CSS `--ui-*` dédiés à cette couche et les dépendances `three`, `@react-three/fiber`, `@splinetool/*`.
  - `esm-app-shell` : le pont des variables d'environnement de l'ancienne couche vers `window` est supprimé (configuration, gabarit `index.ejs`, bootstrap natif). Le garde-fou des ponts ne porte plus que sur `EGEN_TENANT_*`.
  - `rspack-config` : le préfixe de variable publique de l'ancienne couche est retiré de `PUBLIC_ENV_PREFIXES`.
  - `esm-embed-*` : la capacité d'outils pilotés par un agent est retirée du catalogue du SDK embed (protocole, hôte, client, simulateur et vérificateur de test).

### Patch Changes

- Updated dependencies [b2d283e]
  - @egen-civitas/esm-styleguide@7.0.0

## 5.0.2

### Patch Changes

- Updated dependencies [cfe1cd4]
  - @egen-civitas/esm-styleguide@6.0.0
  - @egen-civitas/esm-ai-framework@1.3.6

## 5.0.1

### Patch Changes

- 99d1025: `@egen-civitas/esm-framework/mock` (et `mock-jest`) ré-exportent les composants de base du module style (`Button`, `Tile`, `Dialog`, `Table`…) : les tests des apps rendent les vrais composants (Tailwind, sans effet de bord). Pour cela, `@egen-civitas/esm-styleguide` expose un sous-chemin `./ui`.
- Updated dependencies [99d1025]
  - @egen-civitas/esm-styleguide@5.2.4

## 5.0.0

### Major Changes

- aa66db3: **Retrait complet de Carbon et de SCSS.** Tailwind v4 est le seul système de style ; les composants de base sont les nôtres (`esm-styleguide/src/ui`, copiés de shadcn/ui et Radix, MIT).

  - `@egen-civitas/esm-styleguide` : plus de `@carbon/react`, `@carbon/charts` ni `sass`. Nouveaux composants exportés : `Button`, `IconButton`, `Link`, `Badge`, `Separator`, `Label`, `Input`, `TextInput`, `Switch`, `Spinner`, `InlineLoading`, `Layer`, `Tooltip`, `Tile*`, `Alert*`, `NotificationBanner`, `Dialog*`, `DropdownMenu*`, `Tabs*`, `Table*`, `ModalHeader` / `ModalBody` / `ModalFooter`, `AppHeader*`. `cn` utilise désormais `tailwind-merge`. Le type `CarbonTagColor` devient `TagColor` (et `carbonTagColors` → `tagColors`). Les composants du framework qui reposaient sur Carbon (modales, notifications, snackbars, tags, pagination, menu déroulant, barre d'actions par lots, sélecteur de dates, fenêtres d'espace de travail) sont réécrits sans lui.
  - Feuille globale : `@egen-civitas/esm-styleguide/styles` pointe sur un **fichier CSS standard** (`dist/styles.css`) ; l'export SCSS `./src/vars` et tous les partiels `.scss` disparaissent. Les modules `*.module.scss` sont devenus `*.module.css` (mêmes noms de classes). Les jetons `--cds-*` sont renommés `--ui-*`.
  - `@egen-civitas/rspack-config`, `@egen-civitas/webpack-config` : plus de règle `sass-loader`, `scssRuleConfig` supprimé, `.scss` retiré des extensions résolues.
  - `@egen-civitas/esm-app-shell` : la feuille globale est lue telle quelle (plus de compilation Sass) ; `@carbon/react` n'est plus une dépendance partagée ; la page d'erreur et le fil d'Ariane n'utilisent plus de classes Carbon.
  - `@egen-civitas/tailwind-preset` : importe `tw-animate-css` (animations des composants).
  - `@egen-civitas/esm-ai-tools` : l'identité des composants vient du `data-slot` des composants EGEN (`source: 'slot'`, champ `slot`) à la place du bloc Carbon (`source: 'carbon'`, champ `carbon`) ; `theme.carbonTheme` est supprimé.
  - `@egen-civitas/egen` : les dépendances `sass*` ne sont plus fournies.

  Guide de migration : `docs/MIGRATION-CARBON.md`.

### Patch Changes

- Updated dependencies [aa66db3]
- Updated dependencies [ad4ee68]
- Updated dependencies [3e0ab01]
  - @egen-civitas/esm-styleguide@5.0.0
  - @egen-civitas/esm-ai-framework@1.3.5

## 4.1.0

### Minor Changes

- c5d96c9: Client du protocole Host v1 (C5) : `createBridgeClient` (handshake mémorisé, délais, concurrence, messages invalides ignorés et comptés), `getHostInfo()`, `getHostBridge()`, `createMockHost()` (testing). En natif, `getPlatform().ready` attend désormais le handshake et rejette `INCOMPATIBLE` si le Host est de version incompatible ou annonce une autre plateforme. Aucun changement en Web.
- 74f778d: Conformité à la TopBar neutre du core (niveaux déclarés par les apps).

  - `esm-extensions` : nouveau `TOPBAR_SLOT` (`topbar-slot`, seul slot d'extension de la TopBar) et types `TopBarPlacementMeta` / `TopBarRegion` / `TopBarContentRegion` pour la déclaration `meta.topbar` (niveau, rang, région, ordre, before/after). Retrait de `TOPBAR_LEVEL2_NAV_SLOT` et `TOPBAR_NAV_SLOTS` : le slot de navigation est uniquement `TOPBAR_NAV_SLOT` (`topbar-nav-slot`).
  - `esm-styleguide` : `SectionNavPanel` ne lit plus l'ancien slot `topbar-level2-nav`.
  - `esm-framework` : mocks alignés. `esm-app-shell` : documentation du layout-sync sans notion de niveau figé.

### Patch Changes

- Updated dependencies [c5d96c9]
- Updated dependencies [340f5fe]
- Updated dependencies [74f778d]
  - @egen-civitas/esm-platform@1.2.0
  - @egen-civitas/esm-globals@2.2.0
  - @egen-civitas/esm-extensions@2.5.0
  - @egen-civitas/esm-styleguide@4.1.0

## 4.0.0

### Major Changes

- 5958a56: Framework neutre : suppression des derniers résidus hospitaliers (FHIR, patients, établissement de santé).

  Retirés :

  - `esm-api` : `fhirBaseUrl` et le traitement spécifique des URL FHIR (`_summary=data`) dans `egenFetch`.
  - `esm-data-api` : type `FHIRLocationResource`.
  - `esm-styleguide` : composant `LocationPicker` (basé sur l'API FHIR `Location` et le tag « Login Location ») ; pictogrammes médicaux `AppointmentsPictogram`, `AppointmentsAltPictogram`, `Assessment1Pictogram`, `Assessment2Pictogram`, `FacilityPictogram`, `RegistrationPictogram` (identifiants `egen-pict-appointments`, `-assessment-1`, `-assessment-2`, `-facility`, `-registration`) ; icônes `GenderFemaleIcon`, `GenderMaleIcon`, `GenderOtherIcon`, `GenderUnknownIcon`.
  - `esm-translations` : clés `errorLoadingLoginLocations`, `searchForLocation` et clés orphelines patient/clinique (`Clinic`, `patientAvatarAlt`, `patientIdentifierSticker`, `patientLists`, `patientPhotoAlt`, `patientPhotoPlaceholder`, `seeMoreLists`) dans toutes les langues.

  Ajouté : `HomePictogram` est désormais un pictogramme de maison neutre (`egen-pict-home`) au lieu d'un alias du bâtiment d'hôpital.

  Vocabulaire neutre dans la documentation, les exemples, les stories et les tests (patient, médicaments, rendez-vous, pharmacie remplacés).

### Minor Changes

- 669cbd6: Réforme multiplateforme, lot P0 (docs/EGEN-FRAMEWORK-DEV.md) :

  - esm-globals : `EgenTarget`, `CapabilityName`, `getEgenTarget()`, `isNativeTarget()`.
  - esm-platform (nouveau package, 1.0.0) : contrats des capacités (annexe 2), `PlatformError`, détection de la cible, `getPlatform()` (adaptateur Web : session vide, `openExternal`, `lifecycle`, `files.select`, `camera`, `permissions` ; jamais de faux coffre ni de biométrie simulée. En natif, aucune capacité tant que le client de pont n'est pas branché, `ready` rejette `INCOMPATIBLE` sans Host), `createMockPlatform` (sous-chemin `/testing`).
  - esm-framework : ré-export de `@egen-civitas/esm-platform` (`index`, `internal`, mocks).
  - egen (CLI) : option `build --platform web|android|ios`.
  - esm-api : `setAuthorizationProvider` (jeton fourni par la plateforme, rafraîchissement unique sur 401, rejeu GET/HEAD, politique `credentials`) ; `FetchConfig.replayOnUnauthorized` ; `isDevAuthBypassEnabled()` inerte en natif. Sans fournisseur, comportement inchangé.
  - esm-dynamic-loading : overrides d'import map et de route map désactivés en cible native.

### Patch Changes

- Updated dependencies [d1d2d7d]
- Updated dependencies [669cbd6]
- Updated dependencies [b3d9419]
- Updated dependencies [5958a56]
- Updated dependencies [478e80c]
  - @egen-civitas/esm-globals@2.1.0
  - @egen-civitas/esm-routes@1.2.0
  - @egen-civitas/esm-platform@1.1.0
  - @egen-civitas/esm-api@3.0.0
  - @egen-civitas/esm-dynamic-loading@2.1.0
  - @egen-civitas/esm-translations@1.0.4
  - @egen-civitas/esm-data-api@3.0.0
  - @egen-civitas/esm-styleguide@4.0.0
  - @egen-civitas/esm-react-utils@3.0.1
  - @egen-civitas/esm-ai-framework@1.3.4
  - @egen-civitas/esm-extensions@2.4.1
  - @egen-civitas/esm-offline@1.0.4

## 3.1.0

### Minor Changes

- 3d304d5: Slot de navigation de la TopBar sans numéro de niveau : nouvelle constante `TOPBAR_NAV_SLOT` (`topbar-nav-slot`) et `TOPBAR_NAV_SLOTS` (tous les noms à lire, officiel d'abord). `TOPBAR_LEVEL2_NAV_SLOT` (`topbar-level2-nav`) est conservée, marquée `@deprecated`, et reste honorée : `SectionNavPanel` lit les deux slots (sans doublon). Les apps migrent leur `routes.json` vers le nouveau nom quand elles veulent ; aucune rupture.

### Patch Changes

- Updated dependencies [3d304d5]
  - @egen-civitas/esm-extensions@2.4.0
  - @egen-civitas/esm-styleguide@3.3.0

## 3.0.0

### Major Changes

- 159db44: Framework généraliste : suppression de la couche clinique héritée d'un autre projet (patients, FHIR, santé).

  Retirés :
  - `esm-styleguide` : `EntityBanner*`, `EntityPhoto`/`useEntityPhoto`, `NumericDataPoint`, 17 pictogrammes de départements hospitaliers (labo, pharmacie, cardiologie, radio, triage, patients…) et 15 icônes cliniques (seringue, lit d'hôpital, ordres médicaux…), clés de config `entityPhotoConceptUuid`, `contactAttributeTypes`, `excludeEntityIdentifierCodeTypes`.
  - `esm-react-utils` : `useEntity`, `usePrimaryIdentifierResource`, `useFhirFetchAll`, `useFhirInfinite`, `useFhirPagination` (utiliser `useEgenFetchAll`, `useEgenInfinite`, `useEgenPagination`).
  - `esm-data-api` : `getCurrentEntity`/`CurrentEntity`, types FHIR (`FHIRResource`, `FHIRCode`, `fhir.*`), `Task`, `CatalogItem` ; `DataPoint` et `Classification` utilisent `ReferenceTerm` au lieu de `Concept`.
  - `esm-api` : types `Concept*` remplacés par `ReferenceTerm` ; champs cliniques de `Person` (décès).
  - `esm-config` : types `ConceptUuid`, `PersonAttributeTypeUuid`, `EntityIdentifierTypeUuid`.
  - `esm-utils` : `getEntityName`, `formatEntityName`, `selectPreferredName` (noms FHIR) ; `esm-globals` : `NameUse`.
  - Dépendance `@types/fhir` retirée.

### Patch Changes

- Updated dependencies [75af6f5]
- Updated dependencies [cf941e7]
- Updated dependencies [fc70c70]
- Updated dependencies [4c84714]
- Updated dependencies [8a39e13]
- Updated dependencies [159db44]
  - @egen-civitas/esm-styleguide@3.0.0
  - @egen-civitas/esm-extensions@2.1.0
  - @egen-civitas/esm-routes@1.1.0
  - @egen-civitas/esm-api@2.0.0
  - @egen-civitas/esm-data-api@2.0.0
  - @egen-civitas/esm-config@2.0.0
  - @egen-civitas/esm-react-utils@3.0.0
  - @egen-civitas/esm-utils@2.0.0
  - @egen-civitas/esm-globals@2.0.0
  - @egen-civitas/esm-translations@1.0.3
  - @egen-civitas/esm-ai-framework@1.3.3
  - @egen-civitas/esm-offline@1.0.3
  - @egen-civitas/esm-state@1.0.3
  - @egen-civitas/esm-context@1.0.2
  - @egen-civitas/esm-dynamic-loading@2.0.1
  - @egen-civitas/esm-error-handling@1.0.2
  - @egen-civitas/esm-feature-flags@1.0.2

## 2.1.0

### Minor Changes

- d5c883a: Zones : l'en-tête expose un emplacement d'actions entre le titre et le bouton de fermeture, alimenté par le composant `ToolWindowHeader` (portail) depuis le contenu d'une fenêtre d'outils. Rendu sur place hors zone.

### Patch Changes

- Updated dependencies [d5c883a]
  - @egen-civitas/esm-styleguide@2.1.0

## 2.0.0

### Major Changes

- b8a56e7: Suppression complète de l'ancienne barre latérale (sidebar) : plus aucune app ne peut la monter. La navigation passe par les rails et zones du shell (`shell-rail-left-slot`, `shell-rail-bottom-slot`, `shell-rail-right-slot`) et la TopBar niveau 2 (`topbar-level2-nav`).

  Retirés : `LeftNavMenu`, `setLeftNav`, `unsetLeftNav`, `SetLeftNavParams`, `LeftNavStore`, `useLeftNav`, `useLeftNavStore`, `DashboardExtension`, `createDashboard` (lien de sidebar), la variable `--egen-sidenav-width`, les styles `.cds--side-nav*` / `.active-left-nav-link`, la clé de traduction `leftNavigation` et les alias `side-nav` / `sidenav` de `esm-ai-tools`.

### Patch Changes

- Updated dependencies [b8a56e7]
  - @egen-civitas/esm-styleguide@2.0.0
  - @egen-civitas/esm-react-utils@2.0.0
  - @egen-civitas/esm-extensions@2.0.0
  - @egen-civitas/esm-translations@1.0.2
  - @egen-civitas/esm-routes@1.0.3

## 1.4.0

### Minor Changes

- 0978f93: Rails : le rail droit porte aussi un groupe bas ; `ToolWindowMeta.rail` ('left' par défaut | 'right') choisit le rail d'une option de la zone basse (pleine largeur entre les rails).

### Patch Changes

- ac88343: `egen develop` : hub de logs du terminal. Toute la sortie (processus principal, serveur de dev de chaque app, processus `develop`) est structurée (source, niveau, horodatage, ANSI conservé) et diffusée en temps réel (SSE) sur `<spaPath>/__egen_logs__/stream` (+ `/history`, `/health`), exposée au navigateur via `window.egenLogsUrl`. Écoute locale uniquement (127.0.0.1), absente en production.
- Updated dependencies [0978f93]
- Updated dependencies [5e15585]
- Updated dependencies [ac88343]
  - @egen-civitas/esm-extensions@1.5.0
  - @egen-civitas/esm-styleguide@1.17.0
  - @egen-civitas/esm-globals@1.0.3

## 1.3.0

### Minor Changes

- f3bdd5e: Animations et loader : bibliothèque d'animations SCSS (classes `egen-anim-*`, mixins, tokens de mouvement), ouverture/fermeture animées des zones du plan de travail, entrée animée du contenu des pages, loader EGEN réutilisable (`Loader`, `showPageLoader`, `usePageLoading`) retenu pendant le chargement des pages.

### Patch Changes

- Updated dependencies [f3bdd5e]
  - @egen-civitas/esm-styleguide@1.16.0

## 1.2.2

### Patch Changes

- 057d9c8: Republie le shell et `esm-framework` avec `esm-styleguide` 1.15 et `esm-extensions` 1.4 : options globales du rail gauche (`meta.global`) et `SectionNavPanel`.

## 1.2.1

### Patch Changes

- bd97b0e: Correctif de 1.2.0 : `registerNavBehavior` et `getNavBehavior` (ainsi que les types `NavBehavior`, `NavBehaviorTarget`, `NavSelectContext`) étaient documentés dans l'API publique mais absents du point d'entrée du package, donc inutilisables par les apps. `esm-extensions` les exporte désormais, et `esm-framework` les réexporte. Un test vérifie que chaque module de l'API publique (`public.ts`) est bien exporté par `index.ts`.
- Updated dependencies [bd97b0e]
  - @egen-civitas/esm-extensions@1.2.1

## 1.2.0

### Minor Changes

- 6700454: Navigation de niveau 2 de la TopBar : contextualisation par espace et surcharge de comportement par app (changements additifs, sans rupture).

  - `NavEntryMeta.workspaces` : espaces (`intranet`, `extranet`…) où l'entrée apparaît ; absent, vide ou `'*'` = tous. Nouveau helper `isNavEntryInWorkspace` et constante `NAV_ALL_WORKSPACES`.
  - `NavEntryMeta.group` devient facultatif : une entrée sans `group` est un lien simple (une section à entrée unique devient un bouton direct, sans menu déroulant).
  - `NavEntryMeta.sectionRoute` : route du bouton de la section lui-même.
  - `registerNavBehavior({ entry } | { section }, { onSelect })` / `getNavBehavior` : une app remplace (ou enrichit via `ctx.runDefault()`) la logique globale appliquée au clic sur son bouton de navigation.
  - Mocks `esm-framework` (`mock` et `mock-jest`) : `registerNavBehavior`, `getNavBehavior` et réexport des constantes/validateurs purs.

### Patch Changes

- Updated dependencies [6700454]
  - @egen-civitas/esm-extensions@1.2.0

## 1.1.4

### Patch Changes

- b49f9e8: Suppression définitive de la barre latérale globale : le conteneur `#egen-left-nav-container` est retiré du shell (il n'était plus que masqué) ainsi que ses règles CSS. `LeftNavMenu`, `useLeftNav`, `setLeftNav` et `unsetLeftNav` sont marqués `@deprecated` : la navigation de niveau 2 est portée par la TopBar (slot `topbar-level2-nav`) ; une app qui veut une navigation interne affiche sa propre barre latérale.
- Updated dependencies [b49f9e8]
  - @egen-civitas/esm-styleguide@1.8.0
  - @egen-civitas/esm-react-utils@1.0.5
  - @egen-civitas/esm-extensions@1.1.1

## 1.1.3

### Patch Changes

- 6cac063: Relève les plages de dépendances pour embarquer `esm-extensions` 1.1.0 (`NavEntryMeta`, `TOPBAR_LEVEL2_NAV_SLOT`, `isNavEntryMeta`) et `esm-styleguide` 1.7.0 (grille du shell sans colonne `leftNav`). Sans cela, `esm-framework` 1.1.2 continuait de résoudre `esm-extensions` 1.0.2 et n'exposait pas les nouveaux exports.

## 1.1.2

### Patch Changes

- 7e1c686: Ajout du module `filters` au styleguide, porté de Civitas---GED : `FilterBar` (barre de filtres pilotée par schéma JSON, avec `useFilterSchema`, `matchesFilters`, `evaluateFilter`, `buildFilterFields`, `DEFAULT_OPERATORS`…) et `DocumentToolbar` (catégories, tri, mode d'affichage). Ajoute la dépendance `lucide-react` au styleguide. Le shell et `esm-framework` sont republiés pour que le singleton partagé embarque ces exports.
- Updated dependencies [15bfdee]
- Updated dependencies [7e1c686]
- Updated dependencies [5a84ebe]
- Updated dependencies [befb7ba]
  - @egen-civitas/esm-styleguide@1.6.0

## 1.1.1

### Patch Changes

- 956fcef: Rebuild du shell avec esm-styleguide 1.5.x : le singleton `@egen-civitas/esm-framework` partagé (Module Federation) embarquait un styleguide antérieur au module assistant et aux sélections, ce qui rendait `MorphSelect`, `Autocomplete`, `Combobox`, `LiveOrb`, `PromptInput`, `RecursiveErosionBackground`, `ASSISTANT_MODES`… `undefined` dans les apps du core (React #130). Les ranges `esm-styleguide` passent à `^1.5.1` pour forcer la republication.

## 1.1.0

### Minor Changes

- 321720c: feat(styleguide): ajoute `TopBar`, `TopBarIconButton`, `TopBarDivider`, `TopBarAvatar` (Tailwind, présentationnels, guide d'usage en commentaire). Le preset Tailwind scanne désormais le styleguide publié (`@source`) et expose l'échelle `error-*`.

### Patch Changes

- Updated dependencies [321720c]
  - @egen-civitas/esm-styleguide@1.2.0

## 1.0.2

### Patch Changes

- Updated dependencies [9eb32b2]
- Updated dependencies [60eda59]
- Updated dependencies [25b41d1]
  - @egen-civitas/esm-api@1.1.0
  - @egen-civitas/esm-react-utils@1.0.2
  - @egen-civitas/esm-dynamic-loading@2.0.0
  - @egen-civitas/esm-routes@1.0.2
