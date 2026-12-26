# @egen-civitas/esm-globals

## 4.5.0

### Minor Changes

- 9839b8d: Une seule page montée dans `page.principal` ; pages de service (`region: false`) et de repli (`fallback`) ; les régions internes d'une page sont de nouveau atteignables en mode édition.

## 4.4.0

### Minor Changes

- 9c0cebd: feat(routes): clé `regionsRank` de `routes.json` — rang de la composition `regions` de l'app

## 4.3.0

### Minor Changes

- 070b18a: feat(regions): les pages se placent dans les régions (`region`), vivent à la navigation (`lifecycle` : route, kept, permanent), règles de visibilité par route, instantanés d'état liés à l'utilisateur (`useSnapshotState`)

## 4.2.0

### Minor Changes

- a783034: feat(extensions): les apps contribuent des sous-arborescences de régions (clé `regions` de `routes.json`, registre `registerComposition`) ; une extension sans slot qui déclare `meta.region` ou `meta.regions` est posée d'office dans l'arbre

## 4.1.0

### Minor Changes

- b8b8403: La dimension active fait partie de la base du SPA (`/egen/espace/bibliotheque-universitaire/…`) : contrôle strict de
  l'adresse, `slug` et `access` sur les instances, vérification serveur branchable. Les paramètres `?dim.*` sont retirés.
  Le shell doit fournir `window.setEgenSpaScope`.

## 4.0.0

### Major Changes

- e774d2a: Retrait complet de l'ancien modèle Espace / Site, remplacé par le système de dimensions (`docs/dimensions/ARCHITECTURE.md`).

  **Changements cassants**

  - `esm-globals` : suppression des types `Window.egenCtx*` (`egenCtxMode`, `egenCtxDefaultSpace`, …).
  - `esm-extensions` : suppression de `NavEntryMeta.workspaces`, de `NAV_ALL_WORKSPACES` et de `isNavEntryInWorkspace`. La visibilité d'une
    contribution se déclare avec `meta.dimensions` (identifiants d'instances) et se calcule avec le pipeline de visibilité.
  - `rspack-config` : `PUBLIC_ENV_PREFIXES` ne contient plus `EGEN_CTX_` ; `EGEN_CTX_MODE` n'a plus de défaut dans `.env.defaults`.
  - `esm-framework` : les exports ci-dessus disparaissent de la façade et des mocks.

  **Migration** : remplacer `workspaces: ['a']` par `dimensions: ['<idInstance>']`, et supprimer les variables `EGEN_CTX_*` des fichiers `.env`.

## 3.1.0

### Minor Changes

- cd734e7: Système de dimensions générique (`docs/dimensions/ARCHITECTURE.md`) :

  - nouveau paquet `esm-dimensions` : templates versionnés, instances, hiérarchie calculée, contexte actif, commandes d'administration, ports remplaçables ;
  - pipeline de visibilité neutre (`registerVisibilityPolicy`, `explainVisibility`, `invalidateVisibility`) appliqué aux extensions, pages et modals ;
  - `meta` sur les pages et les modals.

## 3.0.2

### Patch Changes

- 2c0df84: Lecture de `spaBase`, `egenBase` et `egenTarget` via `getFrameworkConfig()` et du pont natif via `getHostBridgeObject()` (FW-22), au lieu des globales `window`. Comportement inchangé, y compris quand `egenBase` est absent (`makeUrl` produit toujours `undefined/…`, `interpolateUrl` reçoit `undefined`). `esm-context`, `esm-feature-flags`, `esm-navigation`, `esm-offline` et `esm-platform` déclarent la dépendance de pair `@egen-civitas/esm-runtime-config`.
- Updated dependencies [173cef8]
  - @egen-civitas/esm-runtime-config@0.4.0

## 3.0.1

### Patch Changes

- dc0da4a: Lecture de la configuration d'exécution via `getFrameworkConfig()` (FW-22a) au lieu des globales `window` (`offlineEnabled`, `egenDevNoAuth`, `spaEnv`). Comportement inchangé : les globales sont lues par le pont d'environnement d'`esm-runtime-config`. Nouvelle dépendance de pair `@egen-civitas/esm-runtime-config` (`>=0.2.0 <1.0.0`).
- Updated dependencies [d8bf0e0]
  - @egen-civitas/esm-runtime-config@0.3.0

## 3.0.0

### Major Changes

- 59b3f83: Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).

## 2.8.0

### Minor Changes

- c2b2351: Canal `.env` `EGEN_CTX_*` : deux variables de plus relayées vers `window` — `EGEN_CTX_DEFAULT_SPACE_NAME` (`egenCtxDefaultSpaceName`) et `EGEN_CTX_DEFAULT_SITE_NAME` (`egenCtxDefaultSiteName`), les noms affichés de l'Espace et du Site par défaut du système de contexte (Core). Le framework ne fait que les transporter (aucun défaut, aucune validation : le Core exige leur présence dès que son système est actif).

## 2.7.0

### Minor Changes

- 6af1520: A4 : `defineRuntimeConformance` (contrat commun à tous les runtimes : embarqué, autonome, factice) et tests de types du SDK (`*.test-d.ts`). A5 (D-04) : le vocabulaire « platform feature » désigne la capacité de plateforme native — alias `hasPlatformFeature`, `setPlatformFeatureResolver`, `PlatformFeatureName`, `EgenPlatformFeatureExtensions` dans `esm-globals` (noms historiques inchangés). Le SDK réexporte davantage de types publics.

## 2.6.0

### Minor Changes

- aea1faa: Ajout du canal `.env` `EGEN_CTX_*` (système de contexte organisationnel Espace/Site, côté Core) : le préfixe devient public (`PUBLIC_ENV_PREFIXES`), le shell et `egen develop` relaient les 13 variables vers `window.egenCtx*` (mêmes mécaniques que `EGEN_TENANT_*`), les globals sont typés dans `esm-globals`, et `.env.defaults` fixe `EGEN_CTX_MODE=off` (système éteint par défaut, aucune trace dans le rendu quand rien n'est défini). Un test de dérive verrouille la synchronisation des tables du pont.

## 2.5.0

### Minor Changes

- d9b2c40: L'import map accepte une table facultative `aliases` (`{ "<alias>": "<nom réel>" }`) : `importDynamic` retrouve alors un paquet par un nom alternatif (par exemple un espace de noms i18n différent du nom du paquet). Une clé présente dans `imports` prime toujours sur un alias, la lecture de l'import map reste incluse dans le délai maximal de chargement, et les import maps sans `aliases` se comportent comme avant.

## 2.4.0

### Minor Changes

- cc6cd1a: Compatibilité vérifiable entre apps et framework (F4) : `routes.json` est estampillé avec `frameworkRange` (peerDependency valide sur `esm-framework`) ; `registerApp` écarte au démarrage, en le journalisant, une app dont la plage n'est pas satisfaite par le framework du shell. `esm-globals` : type `BuildManifest` et `validateBuildManifest()`. Une app sans `frameworkRange` (ancien format) reste acceptée.

## 2.3.0

### Minor Changes

- a5d28d9: Service worker séparé des données hors ligne (E1) : `SpaConfig.serviceWorker` (défaut : la valeur de `offline`, comportement inchangé) et `window.serviceWorkerEnabled`. Une cible native garde le mode hors ligne des données (`offline`) sans service worker (fichiers embarqués) ; auparavant elle coupait les deux. Web : HTML et comportement inchangés.

## 2.2.0

### Minor Changes

- 340f5fe: Registre de capacités (C6).

  - `esm-platform` : `src/registry.ts` devient l'unique description des capacités (version, méthodes, adaptateurs Web et natif) ; le gabarit « indisponible », les adaptateurs, le handshake et la disponibilité en sont dérivés. Une capacité n'est disponible que si le Host l'annonce dans une version supérieure ou égale à celle du registre. `Platform` est dérivé de `CapabilityInterfaces`, extensible par fusion de déclaration. Procédure « ajouter une capacité » dans le README ; comportement des 9 capacités v1 inchangé.
  - `esm-globals` : `EgenCapabilityExtensions` permet d'étendre `CapabilityName` sans modifier ce paquet. Les 9 noms v1 restent une union fermée.

## 2.1.0

### Minor Changes

- d1d2d7d: Contrat d'app multiplateforme (F2) : `EgenAppRoutes.platforms` et `requiredCapabilities`. `registerApp` écarte (sans rien enregistrer) une app non éligible à la plateforme ou dont une capacité requise manque. `esm-globals` : `setCapabilityResolver` / `hasCapability`. `esm-platform` : `registerPlatformCapabilities()`. Shell : capacités rendues consultables avant l'enregistrement des apps. Sans champs dans `routes.json`, comportement inchangé.
- 669cbd6: Réforme multiplateforme, lot P0 (docs/EGEN-FRAMEWORK-DEV.md) :

  - esm-globals : `EgenTarget`, `CapabilityName`, `getEgenTarget()`, `isNativeTarget()`.
  - esm-platform (nouveau package, 1.0.0) : contrats des capacités (annexe 2), `PlatformError`, détection de la cible, `getPlatform()` (adaptateur Web : session vide, `openExternal`, `lifecycle`, `files.select`, `camera`, `permissions` ; jamais de faux coffre ni de biométrie simulée. En natif, aucune capacité tant que le client de pont n'est pas branché, `ready` rejette `INCOMPATIBLE` sans Host), `createMockPlatform` (sous-chemin `/testing`).
  - esm-framework : ré-export de `@egen-civitas/esm-platform` (`index`, `internal`, mocks).
  - egen (CLI) : option `build --platform web|android|ios`.
  - esm-api : `setAuthorizationProvider` (jeton fourni par la plateforme, rafraîchissement unique sur 401, rejeu GET/HEAD, politique `credentials`) ; `FetchConfig.replayOnUnauthorized` ; `isDevAuthBypassEnabled()` inerte en natif. Sans fournisseur, comportement inchangé.
  - esm-dynamic-loading : overrides d'import map et de route map désactivés en cible native.

### Patch Changes

- 5958a56: Framework neutre : suppression des derniers résidus hospitaliers (FHIR, patients, établissement de santé).

  Retirés :

  - `esm-api` : `fhirBaseUrl` et le traitement spécifique des URL FHIR (`_summary=data`) dans `egenFetch`.
  - `esm-data-api` : type `FHIRLocationResource`.
  - `esm-styleguide` : composant `LocationPicker` (basé sur l'API FHIR `Location` et le tag « Login Location ») ; pictogrammes médicaux `AppointmentsPictogram`, `AppointmentsAltPictogram`, `Assessment1Pictogram`, `Assessment2Pictogram`, `FacilityPictogram`, `RegistrationPictogram` (identifiants `egen-pict-appointments`, `-assessment-1`, `-assessment-2`, `-facility`, `-registration`) ; icônes `GenderFemaleIcon`, `GenderMaleIcon`, `GenderOtherIcon`, `GenderUnknownIcon`.
  - `esm-translations` : clés `errorLoadingLoginLocations`, `searchForLocation` et clés orphelines patient/clinique (`Clinic`, `patientAvatarAlt`, `patientIdentifierSticker`, `patientLists`, `patientPhotoAlt`, `patientPhotoPlaceholder`, `seeMoreLists`) dans toutes les langues.

  Ajouté : `HomePictogram` est désormais un pictogramme de maison neutre (`egen-pict-home`) au lieu d'un alias du bâtiment d'hôpital.

  Vocabulaire neutre dans la documentation, les exemples, les stories et les tests (patient, médicaments, rendez-vous, pharmacie remplacés).

## 2.0.0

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

## 1.0.3

### Patch Changes

- ac88343: `egen develop` : hub de logs du terminal. Toute la sortie (processus principal, serveur de dev de chaque app, processus `develop`) est structurée (source, niveau, horodatage, ANSI conservé) et diffusée en temps réel (SSE) sur `<spaPath>/__egen_logs__/stream` (+ `/history`, `/health`), exposée au navigateur via `window.egenLogsUrl`. Écoute locale uniquement (127.0.0.1), absente en production.

## 1.0.2

### Patch Changes

- 8688154: Corrige le bypass d'authentification dev (`EGEN_DEV_NO_AUTH`) et le système
  multi-tenant (`EGEN_TENANT_*`), inertes depuis que `esm-app-shell` est
  consommé comme paquet npm pré-compilé par une app séparée.

  - `esm-api` : `isDevAuthBypassEnabled()` lit désormais `window.egenDevNoAuth`
    (canal runtime) en plus de `process.env.EGEN_DEV_NO_AUTH` (canal
    build-time historique, insuffisant seul pour un paquet déjà compilé).
  - `esm-globals` : déclaration TypeScript de `window.egenDevNoAuth`.
  - `esm-app-shell` : `run.ts` utilise `isDevAuthBypassEnabled()` comme
    source de vérité unique (au lieu d'un second check dupliqué) ; le défaut
    `EGEN_DEV_NO_AUTH` du `DefinePlugin` vient maintenant de
    `resolvePublicEnv()` (voir `rspack-config`) au lieu d'un `|| 'false'`
    codé en dur.
  - `rspack-config` : nouveau fichier `.env.defaults` (valeurs par défaut du
    framework, surchargeables en totalité par le `.env` du consommateur) ;
    `PUBLIC_ENV_PREFIXES` (`EGEN_AI_`, `EGEN_DEV_`, `EGEN_TENANT_`) remplace
    l'ancien `ADDITIONAL_RUNTIME_KEYS` codé en dur sur une seule clé ;
    `resolvePublicEnv()` exportée comme source unique de la hiérarchie
    framework-defaults < .env consommateur < process.env.
  - `egen` : `egen develop` calcule désormais ce pont runtime
    (`RUNTIME_BRIDGED_VARS` — `EGEN_DEV_NO_AUTH` et les 7 variables
    `EGEN_TENANT_*`) et l'injecte dans le `index.html` servi, avant l'appel à
    `initializeSpa()`.
