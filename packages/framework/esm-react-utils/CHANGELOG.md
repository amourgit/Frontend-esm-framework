# @egen-civitas/esm-react-utils

## 3.3.0

### Minor Changes

- 070b18a: feat(regions): les pages se placent dans les régions (`region`), vivent à la navigation (`lifecycle` : route, kept, permanent), règles de visibilité par route, instantanés d'état liés à l'utilisateur (`useSnapshotState`)

### Patch Changes

- Updated dependencies [070b18a]
  - @egen-civitas/esm-extensions@3.3.0
  - @egen-civitas/esm-globals@4.3.0
  - @egen-civitas/esm-state@1.1.0
  - @egen-civitas/esm-api@4.2.0

## 3.2.2

### Patch Changes

- Updated dependencies [e774d2a]
  - @egen-civitas/esm-globals@4.0.0
  - @egen-civitas/esm-extensions@3.0.0
  - @egen-civitas/esm-api@4.1.1
  - @egen-civitas/esm-config@2.0.3
  - @egen-civitas/esm-context@1.0.6
  - @egen-civitas/esm-error-handling@1.0.4
  - @egen-civitas/esm-feature-flags@1.0.6
  - @egen-civitas/esm-navigation@1.1.3
  - @egen-civitas/esm-state@1.0.6
  - @egen-civitas/esm-utils@2.0.3

## 3.2.1

### Patch Changes

- dc0da4a: Lecture de la configuration d'exécution via `getFrameworkConfig()` (FW-22a) au lieu des globales `window` (`offlineEnabled`, `egenDevNoAuth`, `spaEnv`). Comportement inchangé : les globales sont lues par le pont d'environnement d'`esm-runtime-config`. Nouvelle dépendance de pair `@egen-civitas/esm-runtime-config` (`>=0.2.0 <1.0.0`).
- Updated dependencies [dc0da4a]
- Updated dependencies [d8bf0e0]
  - @egen-civitas/esm-api@4.0.1
  - @egen-civitas/esm-config@2.0.2
  - @egen-civitas/esm-extensions@2.7.2
  - @egen-civitas/esm-globals@3.0.1
  - @egen-civitas/esm-state@1.0.5
  - @egen-civitas/esm-utils@2.0.2
  - @egen-civitas/esm-runtime-config@0.3.0

## 3.2.0

### Minor Changes

- 59b3f83: Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-api@4.0.0
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-data-api@3.0.1
  - @egen-civitas/esm-extensions@2.7.1
  - @egen-civitas/esm-config@2.0.1
  - @egen-civitas/esm-context@1.0.4
  - @egen-civitas/esm-error-handling@1.0.3
  - @egen-civitas/esm-feature-flags@1.0.4
  - @egen-civitas/esm-navigation@1.1.1
  - @egen-civitas/esm-state@1.0.4
  - @egen-civitas/esm-utils@2.0.1

## 3.1.0

### Minor Changes

- bbd3ea2: Écran de chargement du shell rendu via un slot d'extension : `LOADING_SCREEN_SLOT` (`loading-screen-slot`) dans `esm-extensions`, prop `fallback` sur `ExtensionSlot` dans `esm-react-utils`, et `LoadingScreen`/`mountLoadingScreen` dans `esm-styleguide` — le splash de boot et le loader de page affichent désormais les extensions assignées au slot (état `source: 'boot' | 'page'` transmis en props), avec le pictogramme SVG historique en repli. `esm-app-shell` est reconstruit car il embarque `esm-styleguide` dans son bundle.

### Patch Changes

- Updated dependencies [bbd3ea2]
  - @egen-civitas/esm-extensions@2.6.0

## 3.0.1

### Patch Changes

- 5958a56: Framework neutre : suppression des derniers résidus hospitaliers (FHIR, patients, établissement de santé).

  Retirés :

  - `esm-api` : `fhirBaseUrl` et le traitement spécifique des URL FHIR (`_summary=data`) dans `egenFetch`.
  - `esm-data-api` : type `FHIRLocationResource`.
  - `esm-styleguide` : composant `LocationPicker` (basé sur l'API FHIR `Location` et le tag « Login Location ») ; pictogrammes médicaux `AppointmentsPictogram`, `AppointmentsAltPictogram`, `Assessment1Pictogram`, `Assessment2Pictogram`, `FacilityPictogram`, `RegistrationPictogram` (identifiants `egen-pict-appointments`, `-assessment-1`, `-assessment-2`, `-facility`, `-registration`) ; icônes `GenderFemaleIcon`, `GenderMaleIcon`, `GenderOtherIcon`, `GenderUnknownIcon`.
  - `esm-translations` : clés `errorLoadingLoginLocations`, `searchForLocation` et clés orphelines patient/clinique (`Clinic`, `patientAvatarAlt`, `patientIdentifierSticker`, `patientLists`, `patientPhotoAlt`, `patientPhotoPlaceholder`, `seeMoreLists`) dans toutes les langues.

  Ajouté : `HomePictogram` est désormais un pictogramme de maison neutre (`egen-pict-home`) au lieu d'un alias du bâtiment d'hôpital.

  Vocabulaire neutre dans la documentation, les exemples, les stories et les tests (patient, médicaments, rendez-vous, pharmacie remplacés).

- Updated dependencies [d1d2d7d]
- Updated dependencies [669cbd6]
- Updated dependencies [5958a56]
  - @egen-civitas/esm-globals@2.1.0
  - @egen-civitas/esm-api@3.0.0
  - @egen-civitas/esm-data-api@3.0.0
  - @egen-civitas/esm-extensions@2.4.1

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

- Updated dependencies [8a39e13]
- Updated dependencies [159db44]
  - @egen-civitas/esm-extensions@2.1.0
  - @egen-civitas/esm-api@2.0.0
  - @egen-civitas/esm-data-api@2.0.0
  - @egen-civitas/esm-config@2.0.0
  - @egen-civitas/esm-utils@2.0.0
  - @egen-civitas/esm-globals@2.0.0
  - @egen-civitas/esm-state@1.0.3
  - @egen-civitas/esm-context@1.0.2
  - @egen-civitas/esm-error-handling@1.0.2
  - @egen-civitas/esm-feature-flags@1.0.2
  - @egen-civitas/esm-navigation@1.0.2

## 2.0.0

### Major Changes

- b8a56e7: Suppression complète de l'ancienne barre latérale (sidebar) : plus aucune app ne peut la monter. La navigation passe par les rails et zones du shell (`shell-rail-left-slot`, `shell-rail-bottom-slot`, `shell-rail-right-slot`) et la TopBar niveau 2 (`topbar-level2-nav`).

  Retirés : `LeftNavMenu`, `setLeftNav`, `unsetLeftNav`, `SetLeftNavParams`, `LeftNavStore`, `useLeftNav`, `useLeftNavStore`, `DashboardExtension`, `createDashboard` (lien de sidebar), la variable `--egen-sidenav-width`, les styles `.cds--side-nav*` / `.active-left-nav-link`, la clé de traduction `leftNavigation` et les alias `side-nav` / `sidenav` de `esm-ai-tools`.

### Patch Changes

- Updated dependencies [b8a56e7]
  - @egen-civitas/esm-extensions@2.0.0

## 1.0.5

### Patch Changes

- b49f9e8: Suppression définitive de la barre latérale globale : le conteneur `#egen-left-nav-container` est retiré du shell (il n'était plus que masqué) ainsi que ses règles CSS. `LeftNavMenu`, `useLeftNav`, `setLeftNav` et `unsetLeftNav` sont marqués `@deprecated` : la navigation de niveau 2 est portée par la TopBar (slot `topbar-level2-nav`) ; une app qui veut une navigation interne affiche sa propre barre latérale.
- Updated dependencies [b49f9e8]
  - @egen-civitas/esm-extensions@1.1.1

## 1.0.4

### Patch Changes

- d69a61c: Les fichiers `mock.ts` / `mock-jest.ts` de ces paquets importent `./src/...`, mais `src` n'était pas publié sur npm : tout test consommateur qui utilisait `@egen-civitas/esm-framework/mock` échouait avec « Failed to resolve import ./src/index ». `src` est désormais publié (sans les fichiers `*.test.*`). `esm-api` : les mocks exportent aussi `isDevAuthBypassEnabled` et `applyDevAuthBypassForLogin` (désactivés par défaut), absents jusqu'ici alors qu'ils font partie de l'API publique.
- Updated dependencies [d69a61c]
  - @egen-civitas/esm-utils@1.0.2
  - @egen-civitas/esm-api@1.1.2
  - @egen-civitas/esm-config@1.0.2
  - @egen-civitas/esm-state@1.0.2

## 1.0.3

### Patch Changes

- 4e5e0a1: Retire l'import mort de `useVisitContextStore` dans `mock.tsx`/`mock-jest.tsx`. Ce fichier n'existe plus dans `src/` depuis la purge des références héritées, ce qui faisait échouer la résolution de module (Vite/Vitest) pour tout consommateur du mock — notamment `@egen-civitas/esm-framework` dont les tests importent ce mock en cascade.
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
  - @egen-civitas/esm-data-api@1.0.2
  - @egen-civitas/esm-extensions@1.0.2
  - @egen-civitas/esm-navigation@1.0.2
  - @egen-civitas/esm-tenant@1.0.2

## 1.0.2

### Patch Changes

- 60eda59: Corrige `mock.tsx` et `mock-jest.tsx` : ces fichiers référençaient un hook
  `useVisitContextStore` qui n'a jamais existé dans le code source du paquet
  (aucune définition, aucun historique git, aucun usage réel ailleurs dans le
  monorepo — du code mort orphelin). Tout import de `useVisitContextStore`
  depuis `@egen-civitas/esm-react-utils/mock` ou `/mock-jest` échouait avec
  une erreur de module introuvable. Supprimé proprement des deux fichiers.

  Correctif sans risque de régression : puisque le module cible n'a jamais
  existé, aucun code consommateur n'a jamais pu importer ce mock avec succès.

- Updated dependencies [9eb32b2]
  - @egen-civitas/esm-api@1.1.0
