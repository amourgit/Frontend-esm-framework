# @egen-civitas/esm-extensions

## 3.7.0

### Minor Changes

- 2d3da87: `ToolWindowMeta.visibility` : visibilité d'une option de rail avec la syntaxe des régions (`rule`, `dimensions`, `hidden`, `requiresActiveApp`), validée par `getToolWindowMetaProblems`.

## 3.6.0

### Minor Changes

- 6353fdc: `ToolWindowMeta.group` : groupe libre d'un rail (nom en lettres, chiffres et tirets), à la place des seuls groupes haut et bas. Validé par `getToolWindowMetaProblems`.

## 3.5.0

### Minor Changes

- 60fd3b0: `ToolWindowMeta.opening` : zone ouverte par une option de rail (`left`, `right` ou `bottom`, mode `default` ou `separate`), indépendante du rail qui la porte. Validée par `getToolWindowMetaProblems`.

## 3.4.0

### Minor Changes

- 82a7436: feat(extensions): `registerComposition(source, document, rank)` — un rang départage les compositions (une disposition par défaut se pose à un rang négatif)

## 3.3.0

### Minor Changes

- 070b18a: feat(regions): les pages se placent dans les régions (`region`), vivent à la navigation (`lifecycle` : route, kept, permanent), règles de visibilité par route, instantanés d'état liés à l'utilisateur (`useSnapshotState`)

### Patch Changes

- Updated dependencies [070b18a]
  - @egen-civitas/esm-globals@4.3.0
  - @egen-civitas/esm-state@1.1.0
  - @egen-civitas/esm-api@4.2.0

## 3.2.0

### Minor Changes

- a783034: feat(extensions): les apps contribuent des sous-arborescences de régions (clé `regions` de `routes.json`, registre `registerComposition`) ; une extension sans slot qui déclare `meta.region` ou `meta.regions` est posée d'office dans l'arbre

### Patch Changes

- Updated dependencies [a783034]
  - @egen-civitas/esm-globals@4.2.0

## 3.1.0

### Minor Changes

- e615b13: Le placement d'une app ne vient que de l'administration (`docs/dimensions/ARCHITECTURE.md`, règle 7).

  - `esm-dimensions` : une affectation désigne une app (`module`) ou une contribution (`module/nom`, prioritaire) ; sans affectation,
    l'app est dans la dimension par défaut. `meta.dimensions` déclaré par une app n'est lu que si le réglage `declarations` est actif
    (faux par défaut : **changement de comportement**). Nouvelle commande `updateSettings` et réglages effectifs dans le contexte
    (`settings`), pour tout administrer à chaud. `setAssignment` refuse une instance inconnue. `placementOf` donne l'origine du placement.
  - `esm-extensions` : inventaire des contributions connues (`noteContribution`, `getKnownContributions`, `subscribeContributions`).
  - `esm-routes` : chaque page, extension et modal d'une app est inventoriée dès son enregistrement.

## 3.0.0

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
  - @egen-civitas/esm-api@4.1.1
  - @egen-civitas/esm-config@2.0.3
  - @egen-civitas/esm-feature-flags@1.0.6
  - @egen-civitas/esm-state@1.0.6
  - @egen-civitas/esm-utils@2.0.3

## 2.8.0

### Minor Changes

- cd734e7: Système de dimensions générique (`docs/dimensions/ARCHITECTURE.md`) :

  - nouveau paquet `esm-dimensions` : templates versionnés, instances, hiérarchie calculée, contexte actif, commandes d'administration, ports remplaçables ;
  - pipeline de visibilité neutre (`registerVisibilityPolicy`, `explainVisibility`, `invalidateVisibility`) appliqué aux extensions, pages et modals ;
  - `meta` sur les pages et les modals.

### Patch Changes

- Updated dependencies [cd734e7]
  - @egen-civitas/esm-globals@3.1.0

## 2.7.2

### Patch Changes

- dc0da4a: Lecture de la configuration d'exécution via `getFrameworkConfig()` (FW-22a) au lieu des globales `window` (`offlineEnabled`, `egenDevNoAuth`, `spaEnv`). Comportement inchangé : les globales sont lues par le pont d'environnement d'`esm-runtime-config`. Nouvelle dépendance de pair `@egen-civitas/esm-runtime-config` (`>=0.2.0 <1.0.0`).
- Updated dependencies [dc0da4a]
- Updated dependencies [d8bf0e0]
  - @egen-civitas/esm-api@4.0.1
  - @egen-civitas/esm-config@2.0.2
  - @egen-civitas/esm-globals@3.0.1
  - @egen-civitas/esm-state@1.0.5
  - @egen-civitas/esm-utils@2.0.2
  - @egen-civitas/esm-runtime-config@0.3.0

## 2.7.1

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-api@4.0.0
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-config@2.0.1
  - @egen-civitas/esm-feature-flags@1.0.4
  - @egen-civitas/esm-state@1.0.4
  - @egen-civitas/esm-utils@2.0.1

## 2.7.0

### Minor Changes

- 7de7e1d: Écran de chargement du shell refondu :

  - **Plus jamais l'ancien loader** : `LoadingScreen` rend le slot `loading-screen-slot` sans repli et les overlays de boot/page ne sont plus pré-remplis par `loaderMarkup()` — l'overlay reste transparent jusqu'à ce qu'une app (ex. `esm-branding-app`) fournisse son écran de chargement.
  - **Le splash attend que tout soit prêt** : `esm-extensions` expose `getPendingExtensionRenderCount`/`subscribePendingExtensionRenders` (parcours de `renderExtension` : chargement du lifecycle + montage du parcel) et `esm-app-shell` ne ferme plus le loader juste après `start()` — il attend le premier `single-spa:routing-event` (apps montées) puis la fin de tous les parcels d'extensions (topbar, zones, menus…), avec fenêtre de quiétude et borne de 30 s. Les contributions des apps n'apparaissent plus en différé après la fermeture du loader.

  `esm-app-shell` est reconstruit car il embarque `esm-styleguide` et `esm-extensions` dans son bundle.

## 2.6.0

### Minor Changes

- bbd3ea2: Écran de chargement du shell rendu via un slot d'extension : `LOADING_SCREEN_SLOT` (`loading-screen-slot`) dans `esm-extensions`, prop `fallback` sur `ExtensionSlot` dans `esm-react-utils`, et `LoadingScreen`/`mountLoadingScreen` dans `esm-styleguide` — le splash de boot et le loader de page affichent désormais les extensions assignées au slot (état `source: 'boot' | 'page'` transmis en props), avec le pictogramme SVG historique en repli. `esm-app-shell` est reconstruit car il embarque `esm-styleguide` dans son bundle.

## 2.5.0

### Minor Changes

- 74f778d: Conformité à la TopBar neutre du core (niveaux déclarés par les apps).

  - `esm-extensions` : nouveau `TOPBAR_SLOT` (`topbar-slot`, seul slot d'extension de la TopBar) et types `TopBarPlacementMeta` / `TopBarRegion` / `TopBarContentRegion` pour la déclaration `meta.topbar` (niveau, rang, région, ordre, before/after). Retrait de `TOPBAR_LEVEL2_NAV_SLOT` et `TOPBAR_NAV_SLOTS` : le slot de navigation est uniquement `TOPBAR_NAV_SLOT` (`topbar-nav-slot`).
  - `esm-styleguide` : `SectionNavPanel` ne lit plus l'ancien slot `topbar-level2-nav`.
  - `esm-framework` : mocks alignés. `esm-app-shell` : documentation du layout-sync sans notion de niveau figé.

### Patch Changes

- Updated dependencies [340f5fe]
  - @egen-civitas/esm-globals@2.2.0

## 2.4.1

### Patch Changes

- Updated dependencies [d1d2d7d]
- Updated dependencies [669cbd6]
- Updated dependencies [b3d9419]
- Updated dependencies [5958a56]
  - @egen-civitas/esm-globals@2.1.0
  - @egen-civitas/esm-api@3.0.0
  - @egen-civitas/esm-translations@1.0.4

## 2.4.0

### Minor Changes

- 3d304d5: Slot de navigation de la TopBar sans numéro de niveau : nouvelle constante `TOPBAR_NAV_SLOT` (`topbar-nav-slot`) et `TOPBAR_NAV_SLOTS` (tous les noms à lire, officiel d'abord). `TOPBAR_LEVEL2_NAV_SLOT` (`topbar-level2-nav`) est conservée, marquée `@deprecated`, et reste honorée : `SectionNavPanel` lit les deux slots (sans doublon). Les apps migrent leur `routes.json` vers le nouveau nom quand elles veulent ; aucune rupture.

## 2.3.0

### Minor Changes

- 0afcb05: `StaggeredMenuPanel` accepte des composants libres posés par les apps, comme les rails. Nouveau slot `staggered-menu-slot` (`STAGGERED_MENU_SLOT`) : une extension y déclare dans sa `meta` sa zone (`top`, `content`, `bottom`), son `order`, sa `priority`, `global` (visible quelle que soit l'app active ; sinon seulement quand son app est montée), `showTitle`, `titleKey`. Nouveaux exports : `registerStaggeredMenuEntry` (déclaration par le code), `resolveStaggeredMenuEntries`, `isStaggeredMenuEntryMeta`, `getStaggeredMenuEntryProblems`, `useStaggeredMenuEntries` et les types associés. Nouvelles props du panneau : `extensionSlot` (slot dédié ou `false`) et `maxExtensions` (limite par priorité). Le contenu est chargé à la première ouverture ; chaque composant reçoit `closeMenu`, `position` et `isOpen` en props ; un clic dans un menu/dialogue ouvert par un composant ne ferme plus le panneau (`closeOnClickAway`) ; le panneau fermé est `inert`. Aucun changement pour les usages existants.

## 2.2.0

### Minor Changes

- fa07dbd: Compartiments verticaux dans les zones gauche et droite. Chaque zone devient une pile de compartiments dont les hauteurs (en % de la zone) totalisent toujours 100 : aucun débordement, contenu défilant en interne, redimensionnement libre entre voisins (les autres s'ajustent selon leurs minimum et maximum). La zone actuelle devient le compartiment par défaut (dimensions fixées par le shell) et porte désormais le fond sombre à la place de la zone. Une app choisit, dans la `meta` de son option de rail, d'afficher dans le compartiment par défaut ou dans un compartiment propre via `meta.compartment` (`{ height, minHeight, maxHeight }` en %, valeurs par défaut `DEFAULT_COMPARTMENT_HEIGHTS`). Nouveaux exports : `getToolWindowCompartment`, `DEFAULT_COMPARTMENT_HEIGHTS`, `ToolWindowCompartment`, `closeToolWindow(anchor, id?)` pour fermer un seul compartiment.

## 2.1.0

### Minor Changes

- 8a39e13: Rails et zones ouverts aux apps distantes/fédérées : `ToolWindowMeta.iconUrl` (icône personnalisée sûre, rendue en masque monochrome), `getToolWindowMetaProblems` + avertissement précis à l'enregistrement quand une `meta` de rail est invalide (plus d'entrée ignorée en silence), `registerToolWindow` (déclaration par le code, sans `routes.json`), `openToolWindow` (ouverture sans bascule). Guide : `packages/framework/esm-extensions/TOOL-WINDOWS.md`.

### Patch Changes

- Updated dependencies [159db44]
  - @egen-civitas/esm-api@2.0.0
  - @egen-civitas/esm-config@2.0.0
  - @egen-civitas/esm-utils@2.0.0
  - @egen-civitas/esm-globals@2.0.0
  - @egen-civitas/esm-translations@1.0.3
  - @egen-civitas/esm-state@1.0.3
  - @egen-civitas/esm-feature-flags@1.0.2

## 2.0.0

### Major Changes

- b8a56e7: Suppression complète de l'ancienne barre latérale (sidebar) : plus aucune app ne peut la monter. La navigation passe par les rails et zones du shell (`shell-rail-left-slot`, `shell-rail-bottom-slot`, `shell-rail-right-slot`) et la TopBar niveau 2 (`topbar-level2-nav`).

  Retirés : `LeftNavMenu`, `setLeftNav`, `unsetLeftNav`, `SetLeftNavParams`, `LeftNavStore`, `useLeftNav`, `useLeftNavStore`, `DashboardExtension`, `createDashboard` (lien de sidebar), la variable `--egen-sidenav-width`, les styles `.cds--side-nav*` / `.active-left-nav-link`, la clé de traduction `leftNavigation` et les alias `side-nav` / `sidenav` de `esm-ai-tools`.

### Patch Changes

- Updated dependencies [b8a56e7]
  - @egen-civitas/esm-translations@1.0.2

## 1.5.0

### Minor Changes

- 0978f93: Rails : le rail droit porte aussi un groupe bas ; `ToolWindowMeta.rail` ('left' par défaut | 'right') choisit le rail d'une option de la zone basse (pleine largeur entre les rails).

### Patch Changes

- Updated dependencies [ac88343]
  - @egen-civitas/esm-globals@1.0.3

## 1.4.0

### Minor Changes

- af95904: Rail gauche : options globales avec sous-options.

  - `ToolWindowMeta.global` : une extension du slot `shell-rail-left-slot` (ou `shell-rail-bottom-slot`) déclarée avec `meta.global: true` reste affichée dans le rail quelle que soit l'app active, comme le rail droit. Sans ce drapeau, le comportement est inchangé (seules les extensions de l'app active apparaissent).
  - Nouveau composant `SectionNavPanel` (`section`) : contenu prêt à l'emploi d'une option globale. Il liste, dans la zone gauche, les sous-options d'une section (entrées `NavEntryMeta` déclarées par l'app sur `topbar-level2-nav`), regroupées par `group`, avec icône, et navigue vers la route de la sous-option au clic ; la sous-option de la page courante est marquée active. La zone centrale se met à jour par la navigation habituelle.
  - Liste blanche d'icônes du plan de travail étendue (`Calendar`, `CalendarCheck`, `Compass`, `Contact`, `FileCheck`, `FileText`, `Globe`, `Layers`, `Radio`, `Star`, `Zap`).

## 1.3.0

### Minor Changes

- 6ddbd06: Shell : plan de travail façon IntelliJ (rails fixes et zones redimensionnables).

  - `esm-extensions` : contrat des fenêtres d'outils — slots `shell-rail-left-slot`, `shell-rail-bottom-slot` et `shell-rail-right-slot`, `ToolWindowMeta` (`title`, `titleKey`, `icon`, `order`) et `isToolWindowMeta`.
  - `esm-styleguide` : composants `LeftRail`, `RightRail`, `ToolWindowZone` et `Splitter`, store `workbenchStore` (tailles et fenêtres actives mémorisées dans le navigateur), `renderWorkbench`, `useToolWindows`, `useActiveAppModules`. La grille du body passe à rail | zone gauche | centre | zone droite | rail | workspaces, avec une zone basse entre les rails ; la zone centrale devient une carte arrondie.
  - `esm-app-shell` : nouveaux conteneurs `egen-rail-*-container` et `egen-zone-*-container`, montés au démarrage par `renderWorkbench`.

  Le rail gauche (groupe haut → zone gauche, groupe bas → zone basse) n'affiche que les outils de l'app montée ; le rail droit est global. Rails et zones sont masqués sur les routes publiques, en dessous de 768 px et à l'impression.

## 1.2.1

### Patch Changes

- bd97b0e: Correctif de 1.2.0 : `registerNavBehavior` et `getNavBehavior` (ainsi que les types `NavBehavior`, `NavBehaviorTarget`, `NavSelectContext`) étaient documentés dans l'API publique mais absents du point d'entrée du package, donc inutilisables par les apps. `esm-extensions` les exporte désormais, et `esm-framework` les réexporte. Un test vérifie que chaque module de l'API publique (`public.ts`) est bien exporté par `index.ts`.

## 1.2.0

### Minor Changes

- 6700454: Navigation de niveau 2 de la TopBar : contextualisation par espace et surcharge de comportement par app (changements additifs, sans rupture).

  - `NavEntryMeta.workspaces` : espaces (`intranet`, `extranet`…) où l'entrée apparaît ; absent, vide ou `'*'` = tous. Nouveau helper `isNavEntryInWorkspace` et constante `NAV_ALL_WORKSPACES`.
  - `NavEntryMeta.group` devient facultatif : une entrée sans `group` est un lien simple (une section à entrée unique devient un bouton direct, sans menu déroulant).
  - `NavEntryMeta.sectionRoute` : route du bouton de la section lui-même.
  - `registerNavBehavior({ entry } | { section }, { onSelect })` / `getNavBehavior` : une app remplace (ou enrichit via `ctx.runDefault()`) la logique globale appliquée au clic sur son bouton de navigation.
  - Mocks `esm-framework` (`mock` et `mock-jest`) : `registerNavBehavior`, `getNavBehavior` et réexport des constantes/validateurs purs.

## 1.1.1

### Patch Changes

- b49f9e8: Suppression définitive de la barre latérale globale : le conteneur `#egen-left-nav-container` est retiré du shell (il n'était plus que masqué) ainsi que ses règles CSS. `LeftNavMenu`, `useLeftNav`, `setLeftNav` et `unsetLeftNav` sont marqués `@deprecated` : la navigation de niveau 2 est portée par la TopBar (slot `topbar-level2-nav`) ; une app qui veut une navigation interne affiche sa propre barre latérale.

## 1.1.0

### Minor Changes

- 48e7980: Navigation de niveau 2 pilotée par les apps : nouveau type partagé `NavEntryMeta`, constante `TOPBAR_LEVEL2_NAV_SLOT` (`topbar-level2-nav`) et validateur `isNavEntryMeta` dans `esm-extensions`. La colonne de navigation latérale globale (`leftNav`) est retirée de la grille du shell : seuls la TopBar et le footer sont globaux ; une app qui veut une sidebar la fournit dans son propre contenu.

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

- Updated dependencies [c82f723]
  - @egen-civitas/esm-api@1.1.1
