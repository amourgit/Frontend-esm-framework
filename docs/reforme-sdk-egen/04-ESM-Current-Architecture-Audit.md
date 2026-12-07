> **Note du 7 décembre 2026 (ADR-21).** Document d'audit : il décrit l'état du code **avant** le retrait du système tenant (paquet `esm-tenant`, capacité embed `tenant`, en-tête `X-Tenant-ID`). Ces éléments sont supprimés ; le catalogue embed compte désormais **10 capacités**. Les mentions de « tenant » ci-dessous sont conservées à titre historique.

# 04 — ESM : audit de l'architecture existante

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Légende `[CODE]/[DOC]/[TEST]/[OBS]/[PROPOSÉ]` : voir [`01`](01-Luigi-Architecture-Audit.md).
> Sources : `amourgit/Frontend-esm-framework` @ `a953cfa` (F) et `amourgit/Frontend-esm-core` @ `08c3a29` (C), 2026-11-28. Dépôts **non modifiés**.

## 1. Rôle des deux dépôts

| Dépôt | Contenu | Rôle |
|---|---|---|
| **F** `Frontend-esm-framework` | 29 paquets « framework » (`packages/framework/*`), Shell `esm-app-shell`, outillage `egen` (CLI). Licence **MPL-2.0** `[CODE]` (champ `license` des `package.json`) | Bibliothèques runtime, Shell, outillage de build, SDK d'intégration embarquée |
| **C** `Frontend-esm-core` | Apps internes (`packages/apps/*`, dont `esm-embed-app`), `tools/*.mjs` (`external-apps`, `serve-prod`, `embed-apps`…), `docs/integration-apps/*` (documents 00 à 18) | Plateforme déployée : apps de la plateforme, intégration d'apps externes en production |

Inventaire F par paquet (`src` hors tests / fichiers de tests) `[CODE]` : `esm-embed-protocol` 1 313 lignes, `esm-embed-client`, `esm-embed-host`, `esm-embed-testing`, `esm-integration-utils`, `esm-routes`, `esm-dynamic-loading`, `esm-extensions`, `esm-navigation`, `esm-context`, `esm-state`, `esm-config`, `esm-feature-flags`, `esm-translations`, `esm-theme`, `esm-tenant`, `esm-offline`, `esm-error-handling`, `esm-react-utils`, `esm-vue-utils`, `esm-angular-utils`, `esm-globals`, `esm-api`, `esm-platform`, `esm-styleguide`, `esm-utils`, `esm-expression-evaluator`, `esm-data-api`, `esm-framework` (agrégateur).

## 2. Deux voies d'intégration d'applications externes

| Voie | Principe | Statut vérifié |
|---|---|---|
| **Native** (`hosted` / `remote`) | L'app est un bundle **Module Federation** chargé par le Shell et enregistré dans **Single-SPA** | Implémenté et utilisé (`registerApplication`, `esm-routes/src/loaders/pages.ts:293`) |
| **Embarquée** (`embed`) | L'app est **autonome dans une iframe**, parle au Shell via le **protocole v2** (`MessageChannel`) | Implémenté dans F ; outillage + app générique dans C ; **migration des 3 apps pilotes non terminée** (plan P6, P7, P8.4, P8.5, P8.9 non cochés, `docs/integration-apps/18`) |

## 3. Voie native

### 3.1 Contrat d'une app native `[CODE]`

`EgenAppRoutes` (`esm-globals/src/types.ts:466-527`) : `version?`, `frameworkRange?`, `platforms?: EgenTarget[]` (`'web'|'android'|'ios'`), `requiredCapabilities?: CapabilityName[]`, `backendDependencies?`, `optionalBackendDependencies?`, `pages?`, `extensions?`, `modals?`, `workspaces?`, `workspaceGroups?`, `featureFlags?` (+ variantes `workspaceGroups2`, `workspaceWindows2`, `workspaces2` lues par `registerApp`, `pages.ts:126-128`).

- `PageDefinition` : `component`, `route` ou `routeRegex`, `featureFlag?`, `online?`, `offline?`, `containerDomId?` (défaut `egen-apps-container`, `pages.ts:240`).
- `ExtensionDefinition` : `name`, `component`, `slot?`/`slots?`, `order?`, `privileges?`, `displayExpression?`, `featureFlag?`, `online?`, `offline?`.
- `ModalDefinition` : `name`, `component`. `WorkspaceDefinition` : `name`, `title`, `type`, `canHide?`, `canMaximize?`, `width?`, `preferredWindowSize?`.

### 3.2 Enregistrement et chargement `[CODE]`

1. Le Shell charge l'import map et les `routes.json` (`esm-app-shell/src/run.ts`, `setupRouteMapOverrides` ligne 140, `setupImportMapOverrides` ligne 439).
2. `registerApp(appName, routes, aliases)` (`pages.ts:104`) : filtre `getAppUnavailability` (**plateformes**, **capacités requises**, **`frameworkRange`** via `isVersionSatisfied`, `availability.ts:28-45`) ; une app indisponible n'est **pas** enregistrée (avertissement console) ; puis enregistre pages, extensions, modales, workspaces, drapeaux ; une entrée sans `component` valide est **ignorée avec avertissement**.
3. `finishRegisteringAllApps()` (`pages.ts:219`) crée, pour chaque page, un `<div>` dans `containerDomId` (si absent : l'app n'est pas montée, message d'erreur, lignes 240-250) et appelle `registerApplication(appName, loader, activityFn)` (ligne 293).
4. `loadLifeCycles(appName, componentName)` (`load-lifecycles.ts:44`) charge le composant par `importDynamic`.
5. `importDynamic(jsPackage, share?, options?)` (`esm-dynamic-loading/src/dynamic-loading.ts:37`) : conteneur Module Federation `window[slugify(name)]`, exposition **`./start`** (G7), `preloadImport(...)` ; erreurs levées par `throw new Error(...)` (lignes 86, 97, 139, 149).
6. Le Shell appelle `start()` de Single-SPA (`run.ts:210`).

### 3.3 Services partagés (API publique « native ») `[CODE]`

| Paquet | API exportées (extraction) |
|---|---|
| `esm-navigation` | `navigate({ to, templateParams })`, `interpolateUrl`, `interpolateString`, `getHistory`, `goBackInHistory`, `clearHistory`, `registerBreadcrumb(s)`, `getBreadcrumbs(For)`, `filterBreadcrumbs`, `setupHistory` |
| `esm-context` | `registerContext`, `unregisterContext`, `getContext`, `updateContext`, `subscribeToContext`, `contextStore` (espaces de noms) |
| `esm-state` | `createGlobalStore(name, initial, storageType = 'none')`, `registerGlobalStore`, `getGlobalStore`, `subscribeTo` |
| `esm-extensions` | `registerExtension`, `registerExtensionSlot`, `attach`, `detach`, `detachAll`, `getAssignedExtensions`, `registerModal`, `registerWorkspace(Group)`, `registerToolWindow`, `registerStaggeredMenuEntry`, `registerNavBehavior`, slots `TOPBAR_SLOT`, `TOPBAR_NAV_SLOT`, `SHELL_RAIL_{LEFT,RIGHT,BOTTOM}_SLOT`, `STAGGERED_MENU_SLOT`, `TOOL_WINDOW_SLOTS`, validateurs (`isToolWindowMeta`, `isSafeToolWindowIconUrl`…) |
| `esm-config` | `defineConfigSchema`, `defineExtensionConfigSchema`, `getConfig`, `getExtensionConfig`, `getExtensionSlotConfig`, `provide`, validateurs (`validators`, `isUrl`, `isUuid`, `oneOf`…) |
| `esm-feature-flags` | `registerFeatureFlag`, `getFeatureFlag`, `setFeatureFlag`, `subscribeToFeatureFlag` |
| `esm-translations` | i18next ; `getCoreTranslation`, namespaces |
| `esm-globals` | événements UI : `dispatchToastShown`, `dispatchNotificationShown`, `dispatchSnackbarShown`, `dispatchActionableNotificationShown`, `dispatchConnectivityChanged`, `dispatchPrecacheStaticDependencies` et leurs `subscribe*` ; `hasCapability` / `setCapabilityResolver` (capacités **de plateforme native**) |
| `esm-api` | `egenFetch`, `egenObservableFetch`, `sessionStore`, `getLoggedInUser`, `userHasAccess`, `setAuthorizationProvider`, `tenantHeaders`, `isMultiTenant` |
| `esm-theme` | `setupTheme`, `fetchTheme`, `getTheme`, `getThemeMode`, `setThemeMode`, `toggleThemeMode`, validations (`assertSafeThemeStyles`), conversions DTCG |
| `esm-tenant` | capture et exposition de l'identifiant de tenant (refonte du 2026-08-08 : « une seule responsabilité », en-tête de `src/index.ts`) |
| `esm-offline` | service worker, synchronisation, données hors ligne dynamiques |
| `esm-error-handling` | `window.onerror` / `onunhandledrejection` → toast d'erreur (`src/index.ts`) |

**Constat de nomenclature** `[CODE]` : le mot « *capability* » désigne **deux** choses distinctes : (a) les *capacités de plateforme native* (`CapabilityName` : `session`, `secureStorage`, `openExternal`, `lifecycle`, `permissions`, `files`, `camera`, `push`, `biometric`, `esm-globals/src/types.ts:556-566`) et (b) les *capacités du protocole embed* (catalogue de 11, §4.4). Un SDK public devra lever l'ambiguïté (voir `12`, décision D-04).

**Constat sur `navigate`** `[CODE]` : `navigate({ to, templateParams })` (`esm-navigation/src/navigation/navigate.ts:13-50`) ne porte ni `replace`, ni requête distincte, ni cible modale/drawer, ni retour de statut (`void`).

### 3.4 Adaptateurs de framework (voie native) `[CODE]`

| Paquet | Dépend de | API |
|---|---|---|
| `esm-integration-utils` (socle neutre, 0.2.0) | — | `types`, `config`, `session`, `store`, `i18n`, `feature-flags`, `extension-slot`, `extension-parcel`, `lifecycle`, `errors`, `component-config`, `dom` |
| `esm-react-utils` | React | décorateur `egenComponentDecorator`, ~45 hooks (`useConfig`, `useSession`, `useStore`, `useFeatureFlag`, `useExtensionSlot`…), `ExtensionSlot`, `Extension`, `UserHasAccess`, `ConfigurableLink` |
| `esm-vue-utils` | `esm-integration-utils`, `single-spa-vue`, Vue ≥3.3 | `getLifecycle`, `getSyncLifecycle`, `getAsyncLifecycle`, `getAsyncExtensionLifecycle` ; composables `useComponentContext`, `useConfig`, `useSession`, `useStore`, `useFeatureFlag`, `useTranslation`, `useExtensionSlot` ; composants `EgenErrorBoundary`, `Extension`, `ExtensionSlot` |
| `esm-angular-utils` | `esm-integration-utils` ; Angular ≥19 ; `single-spa-angular` | `provideEgen`, `inject*` (`injectConfig`, `injectSession`, `injectStore`, `injectFeatureFlag`, `injectTranslate`, `injectExtensionSlot`…), tokens, mêmes 4 fabriques de cycle de vie |

`[DOC]` (`13-extension-multi-technologies.md`) : Vue démontré par un essai de bout en bout (Rspack + Module Federation) ; Angular « implémenté et testé » ; Next.js : le paquet `esm-nextjs-utils` cité comme « livré » dans ce document **a été supprimé** (plan P8.6) → le document 13 est **périmé sur ce point** `[CODE]` (absent de `packages/framework`).

## 4. Voie embarquée : SDK embed v2

### 4.1 Paquets et vérification

| Paquet | Version | Rôle | Tests exécutés par nous `[TEST]` |
|---|---|---|---|
| `esm-embed-protocol` | 0.5.0 | Contrats, garde-fous, moteur RPC, manifeste, négociation (**zéro dépendance**) | **66/66** (4 fichiers) |
| `esm-embed-client` | 0.3.1 | `connectToEgen` côté app ; liaison React `/react` | **17/17** (`connect.test.ts`) ; `react.test.tsx` **non exécuté** (échec de résolution de dépendances dans notre copie temporaire) ; le plan annonce 22 tests au total |
| `esm-embed-host` | 0.5.0 | `createEmbedHost` : iframe + poignée de main + dispatch des capacités accordées | **40/40** (3 fichiers) |
| `esm-embed-testing` | 0.5.0 | `createTestHost`, suite de conformité, simulateur, `egen-embed-check` | **37/37** (2 fichiers) |

Méthode : copie temporaire hors dépôts, `tsconfig.json` minimal de remplacement, dépendances `@egen-civitas/*` 0.5.0/0.3.1 installées depuis npm. Total annoncé par le plan 18 (« 165 tests (66/40/22/37) ») **cohérent** avec nos exécutions pour 3 paquets sur 4.

### 4.2 Poignée de main `[CODE]`

`hello` (hôte → app, `postMessage` ciblé sur l'origine attendue) → `connect` (app → hôte : protocoles supportés, capacités demandées, nonce) → `port` (hôte → app : `MessagePort` transféré). Contrôles hôte : source = `iframe.contentWindow`, origine, **nonce**, protocole ∈ `SUPPORTED_PROTOCOLS = [2]` (`constants.ts:2-5`). Côté client (`esm-embed-client/src/connect.ts`) : vérifie `window.parent` et l'origine ; **sans hôte** (aucun `hello` avant `timeoutMs`) → client **autonome** (`connected:false`) dont les appels sont rejetés `DENIED`, sans exception synchrone.

### 4.3 Moteur RPC `[CODE]`

Messages sur le `MessagePort` : `req`, `res`, `sub`, `unsub`, `evt`, `ping`, `pong`, `bye`. **Limites par défaut** (`constants.ts:25-33`) : message ≤ **256 KiB**, **100** requêtes/s, délai d'appel **10 s**, **100** abonnements, **1 000** événements/s, délai de poignée de main **5 s**, ping **30 s**. Raisons de refus à la négociation (fermées, `types.ts:26-29`) : `UNKNOWN` (hors catalogue), `VERSION` (version demandée > version de l'hôte), `NOT_APPROVED` (pas de grant), `UNAVAILABLE` (hôte sans provider, `connection.ts:76`). Codes d'erreur fermés : `DENIED`, `UNKNOWN_CAPABILITY`, `UNKNOWN_METHOD`, `INVALID_ARGS`, `TIMEOUT`, `RATE_LIMITED`, `TOO_LARGE`, `CLOSED`, `INTERNAL`. Table de dispatch **fermée** (tests `constructor`/`__proto__`) ; au-delà de 2× la limite de débit, la connexion est coupée.

### 4.4 Catalogue des 11 capacités (version 1) `[CODE]` (`capabilities.ts:71-183`)

| Capacité | Défaut accordée | Méthodes | Événements |
|---|---|---|---|
| `tenant` | oui | `get` | `change` |
| `locale` | oui | `get` | `change` |
| `navigation` | oui | `report(path, {replace?, title?})`, `navigate(path)`, `setTitle(text≤300)`, `resize(0…100000)` | `goto` |
| `config` | oui | `get` | `change` |
| `telemetry` | oui | `log(level, msg≤2000, data?)`, `metric(name≤100, value, tags?)` | — |
| `lifecycle` | oui | `ready()`, `canLeave()` (hôte → app) | `visibility`, `focus` |
| `events` | **non** | `publish(topic, payload?)` (+ abonnements `sub`) | — |
| `notifications` | **non** | `show({kind, id?, title≤200, subtitle≤500, timeoutMs≤60000})` | — |
| `dialogs` | **non** | `confirm({title≤200, message≤2000, danger?})` | — |
| `flags` | **non** | `isEnabled(name≤200)` | `change` |
| `extensions` | **non** | `list(slot)` | — |

`navigation.*` n'accepte que des **chemins internes** (`isInternalPath`). Capacités **retirées** par la « règle d'or » (`REMOVED_CAPABILITIES`) : `session`, `permissions`, `theme`, `api`, avec rejet explicite et motif. **Écart doc/code** : le document 17 intitule « Catalogue (12) » et mentionne un pont 1.1 et `protocols:[2,1]`, alors que le code compte 11 capacités et `SUPPORTED_PROTOCOLS=[2]` (pont retiré, P8.7). Le document 18 précise « 12 (11 depuis le retrait de l’ancienne capacité d’outils d’agent) ».
**Précision vérifiée** `[CODE]` : l'API RPC `extensions` n'expose que `list(slot)` ; la *découverte* est filtrée par la clé de grant `extensions.discover` (liste de slots, `table.ts:130`) et la *contribution* se fait de façon **déclarative** : l'app déclare `extensions[]` dans son manifeste et l'opérateur approuve les slots via la clé de grant `extensions.contribute` (ex. `"contribute": ["topbar-nav-slot","shell-rail-left-slot"]` dans `Frontend-esm-core/external-apps.json`), appliquée par `allowedContributions` (`manifest.ts:194`). De même, `events` se règle par des motifs `publish`/`subscribe` (ex. `"app.penpot.*"`, `"core.*"`).

### 4.5 Manifeste `egen-config.json` et grants `[CODE]`

Champs réels de `EmbedManifest` (`esm-embed-protocol/src/types.ts:118-133`) : `manifestVersion: 1`, `name`, `version`, `title`, `url`, `route`, `technology` (`'nextjs'|'react'|'vue'|'angular'|'static'|'other'`), `navigation { mode: 'none'|'history'|'hash'; basePath?; sensitiveParams? }`, `placement? { rail?; group?; icon? }`, `capabilities`, `extensions?`, `iframe?`, `config?`.

Servi par l'app à la racine de son URL (décision 2026-11-26, doc 18) : identité, capacités demandées, `config` publique, `extensions[]` (≤20 ; `meta` ≤ 4 Ko ; `iconUrl` même origine), `iframe.{sandbox,allow}` demandés. L'opérateur approuve dans `external-apps.json` (`grants`, `limits`, `config`). **Droits effectifs = demandé ∩ approuvé** (`effectiveGrants`, `effectiveIframe`), listes blanches strictes de jetons `sandbox`/`allow`. Garde-fous de dérive : SHA-256 du manifeste figé dans le **verrou** (`external-apps.lock.json`), `yarn external:check` détecte la dérive, `serve-prod` refuse route/nom déjà pris.

### 4.6 Hôte, Core et sécurité de l'iframe `[CODE]`

`createEmbedHost({ moduleName, src, manifest, grants, providers, iframe, onTitle })` : construit le dispatch **uniquement** avec les capacités accordées ; interfaces `HostProviders` (le Core fournit les adaptateurs). Dans C : `esm-embed-app/src/lib/providers.ts` sert les 11 capacités (langue, tenant, drapeaux, événements via `CustomEvent('egen:event')`, notifications avec **dédoublonnage 5 s** par app+id (`TOAST_DEDUPE_MS = 5000`), dialogues natifs, configuration publique, extensions, télémétrie ; navigation et cycle de vie par l'hôte). Avertissement hôte si `allow-same-origin` + `allow-scripts` sur origine non Core.

### 4.7 Test et diagnostic `[CODE]`

`createTestHost` (hôte en mémoire avec vrai `HostConnection`, journal, `emit.*`), suite de **conformité** exécutable, **simulateur** `egen-embed-sim` (serveur Node + page chargeant l'hôte réel par import map), vérificateur **`egen-embed-check`** (manifeste, vues, capacités retirées). **Limite documentée** (doc 18, P4) : la page du simulateur n'a **pas** été exécutée dans un navigateur réel ; Playwright prévu en P7.1 (non fait).

## 5. Outillage `egen` et production `[CODE]`

`egen` (F, `tooling/egen/src/commands`) : `assemble`, `build`, `debug`, `develop`, `start`. **Il n'existe pas** de commandes `create`, `init`, `check-app` (G4 de `08-ecarts` : « pas de `egen check-app` ») ; `scaffold-app.py` (C, `tools/`) dépend d'apps modèles (E7). Production (C) : `external-apps.json` → `yarn external:sync` → verrou → `serve-prod` (import map + registry fusionnés, `SIGHUP` pour recharger).

## 6. Anomalies et dette relevées (code ou docs)

| # | Constat | Réf. |
|---|---|---|
| E-1 | `SDK_VERSION = '0.0.0'` codé en dur alors que le paquet est en 0.3.1 | `esm-embed-client/src/connect.ts:20` `[CODE]` |
| E-2 | Doc 17 : « 12 capacités », `protocols:[2,1]`, `client.caps`, `client.has('theme')` ; code : 11 capacités, `[2]`, `client.capabilities`, `theme` retiré | doc 17 vs `constants.ts`, `capabilities.ts` |
| E-3 | Doc 13 déclare `esm-nextjs-utils` livré ; paquet supprimé | doc 13 vs `packages/framework` |
| E-4 | Documentation de `client.capabilities` mentionne encore « champs de session » (reliquat) | `esm-embed-client/src/client.ts` `[CODE]` |
| E-5 | Deux sens du mot « capability » | §3.3 |
| E-6 | `subscribe` : si l'envoi échoue, le minuteur n'est pas annulé et l'entrée `pending` n'est pas supprimée (fuite mineure, minuteur `unref`) | `esm-embed-protocol/src/rpc.ts` (~l.113) `[OBS]` |
| E-7 | `navigate` natif sans statut, sans `replace`, sans modale | `esm-navigation/src/navigation/navigate.ts` |
| E-8 | Phases P6/P7/P8.4/P8.5/P8.9 **non réalisées** : aucune app réelle n'a encore été vérifiée de bout en bout sur la voie embed ; pas de test navigateur réel | doc 18 |
| E-9 | ancienne capacité d’outils d’agent : référencée dans l’historique du plan puis retirée | doc 18 P5b |

## 7. Ce qu'ESM **ne fait pas** (état vérifié)

Pas de modale/drawer/split view pilotés par une app ; pas de stockage délégué ; pas d'API « intents » ; pas de contexte métier partagé entre apps embarquées ; pas de thème relayé (choix délibéré) ; pas d'API CLI de création de projet ; pas d'adaptateurs Vue/Angular pour la **voie embarquée** (seule la liaison React `/react` existe) ; pas de `DOM`/Web Components comme mode d'intégration d'app externe distinct ; pas de multi-version d'une même app (G6).

## 8. Écarts déjà consignés par le document 08, non re-vérifiés ou partiellement vérifiés par nous

`[DOC]` (état déclaré dans `docs/integration-apps/08-ecarts-et-recommandations.md`) : **G2** pas de découverte automatique (inscription manuelle par l'opérateur) ; **G4** pas de validateur `egen check-app` (confirmé `[CODE]` : absent des commandes `egen`) ; **G5** `egen develop` n'enregistre pas les routes ; **G6** multi-version impossible (une clé = une URL) ; **G7** exposition fixée `./start` (confirmé `[CODE]`) ; **G8** conteneurs `type:'module'` non pris en charge ; **E3** `esm-framework` : `index` ≠ `internal` ; **E5** `backendDependencies` sans consommateur ; **E6** `routes` (pluriel) accepté par `registerApp` mais ignoré par `tryRegisterPage` ; **E7** `scaffold-app.py` dépend d'apps modèles. Les statuts « traité » (G1, G3, E1, E2, E4) n'ont **pas** été re-vérifiés dans le code, hors G3/E4 qui touchent `frameworkRange` (mécanisme confirmé `[CODE]`, §3.2).

## 9. Hygiène du dépôt C (constat)

`[CODE]` Des scripts temporaires figurent à la racine de `Frontend-esm-core` : `diag-sites.tmp.mjs`, `diag-w2.tmp.mjs`, `diag-w3.tmp.mjs`, `diag-width.tmp.mjs`, `shot.tmp.mjs`, `validate.tmp.mjs`. Sans effet sur l'architecture, mais à retirer avant toute publication de documentation de référence. Le `external-apps.json` livré pointe sur `http://localhost:9001/egen-config.json` (exemple de développement, app « penpot »).
