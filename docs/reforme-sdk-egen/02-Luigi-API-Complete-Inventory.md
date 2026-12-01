# 02 — Luigi : inventaire des API

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Légende `[CODE]/[DOC]/[OBS]` : voir [`01`](01-Luigi-Architecture-Audit.md).
> Les **signatures** de la section 1 sont recopiées de `client/luigi-client.d.ts` (fichier de typage public, 923 lignes) à `089c1a7`. Rien n'est reconstitué de mémoire.

## 0. Vue d'ensemble des surfaces d'API

| Surface | Package | Où est-elle ? | Nb. d'éléments (extraits) |
|---|---|---|---|
| **Luigi Client** | `client` | micro-frontend (iframe) | ~30 fonctions + 4 gestionnaires (`linkManager`, `uxManager`, `storageManager`, `splitView`) |
| **Luigi Core API** | `core` / `core-modular` | page hôte : `Luigi.*` | 14 fichiers `core-api/*.js` (config, navigation, ux, i18n, theming, routing, auth, customMessages, featureToggles, globalSearch, elements…) |
| **Luigi Container** | `container` | `<luigi-container>` / `<luigi-compound-container>` | ~33 propriétés/méthodes, 26 événements `[DOC]` |
| **LuigiElement** | `client` | micro-frontend Web Component | 5 méthodes + `registerWebComponent` |
| **Configuration** | `core` | `Luigi.setConfig({…})` | paramètres `routing`, `navigation`, `settings`, `communication`, `auth`, `userSettings`… `[DOC]` |

## 1. Luigi Client — signatures réelles

### 1.1 Cycle de vie et contexte

| API | Signature (`luigi-client.d.ts`) | Comportement vérifié |
|---|---|---|
| `addInitListener` | `(initFn: (context: Context, origin?: string) => void, disableTpcCheck?: boolean): number` | Appelé après `luigi.init` ; retourne un id numérique. Si déjà initialisé, l'appel est immédiat `[DOC]` |
| `removeInitListener` | `(id: number): boolean` | |
| `addContextUpdateListener` | `(fn: (context: Context) => void): string` | Déclenché par `luigi.navigate` (`lifecycleManager.js:139` → `_notifyUpdate`) |
| `removeContextUpdateListener` | `(id: string): boolean` | |
| `addInactiveListener` | `(fn: () => void): string` | Déclenché par `luigi-client.inactive-microfrontend` (`lifecycleManager.js:113`) |
| `removeInactiveListener` | `(id: string): boolean` | |
| `isLuigiClientInitialized` | `(): boolean` | `luigiInitialized` vrai après `luigi.init` (ligne 107) |
| `luigiClientInit` | `(): void` | Initialisation manuelle (mode « différé ») `[DOC]` |
| `getContext` | `(): Context` | `Context = { authData?, context?, internal?, nodeParams?, pathParams?, anchor?, [k]: any }` |
| `getEventData` | `(): Context` | **Déprécié** (titre barré dans la doc) |
| `getToken` | `(): AuthData['accessToken']` | `AuthData = { accessToken?, accessTokenExpirationDate?, idToken?, [k]: any }` |
| `getActiveFeatureToggles` | `(): Array<String>` | |
| `getClientPermissions` | `(): ClientPermissions` (`{[k]: any}`) | Permissions déclarées dans le nœud de navigation (voir §4.3) |
| `getUserSettings` | `(): UserSettings` | `{[k]: number\|string\|boolean}` |
| `publishEvent` | *(WC uniquement)* | présent sur `wc.LuigiClient` (`web-components.js:131`) |

### 1.2 Paramètres, ancre, groupes de vues

| API | Signature | Remarque |
|---|---|---|
| `addNodeParams` | `(params: NodeParams, keepBrowserHistory: Boolean): void` | message `luigi.addNodeParams` (`lifecycleManager.js:445`) |
| `getNodeParams` | `(shouldDesanitise?: boolean): NodeParams` | |
| `getPathParams` | `(): PathParams` | |
| `getCoreSearchParams` | `(): CoreSearchParams` | **Soumis à `clientPermissions.urlParameters.<clé>.read`** côté Core (`routing-helpers.js:529-531`) `[CODE]` |
| `addCoreSearchParams` | `(searchParams, keepBrowserHistory: Boolean, preventLuigiConfigUpdate: Boolean): void` | Le Core refuse (avertissement console) sans `clientPermissions.urlParameters` (`App.svelte:1709-1720`) ; écriture soumise à `.write === true` (`routing-helpers.js:545-548`) `[CODE]` |
| `getAnchor` / `setAnchor` | `(): String` / `(anchor: String): void` | message `luigi.setAnchor` (ligne 592) |
| `setViewGroupData` | `(value: Object): void` | message `luigi.setVGData` (ligne 606) |
| `setTargetOrigin` | `(targetOrigin: string): void` | fixe l'origine d'envoi vers le Core (`helpers.js:115-123`) |

### 1.3 Messages personnalisés

| API | Signature | Remarque |
|---|---|---|
| `sendCustomMessage` | `(message: object): void` | enveloppé `{ msg: 'custom', data: message }` ; **l'`id` du message doit correspondre à une entrée** `communication.customMessagesListeners[id]` du Core, sinon avertissement et message ignoré (`App.svelte:1256-1282`) `[CODE]` |
| `addCustomMessageListener` | `(customMessageId: string, listener: (customMessage: Object, listenerId: string) => void): string` | filtré par `message.id` (`helpers.js:15-19`) |
| `removeCustomMessageListener` | `(id: string): boolean` | |

Cas réservé : l'identifiant `luigi.updateUserSettings` est interdit aux messages personnalisés (`App.svelte:1260-1266`).

### 1.4 `linkManager()` — navigation

`LinkManager` (typage) :

```ts
navigate(path: string, sessionId?: string, preserveView?: boolean, modalSettings?: ModalSettings): void   // typage (.d.ts)
// implémentation réelle (linkManager.js:68) : navigate(path, sessionId, preserveView, modalSettings, splitViewSettings, drawerSettings)
navigateToIntent(semanticSlug: string, params?: Object): void
openAsModal<T = unknown>(nodepath: string, modalSettings?: ModalSettings): Promise<T>
openAsSplitView(path: string, splitViewSettings?: SplitViewSettings): SplitViewInstance
openAsDrawer(nodepath: string, drawerSettings?: DrawerSettings): void
updateModalSettings(updatedModalSettings: Object, addHistoryEntry?: boolean): void
updateModalPathInternalNavigation(path: string, modalSettings?: Object, addHistoryEntry?: boolean): void
fromContext(navigationContext: string): this      fromClosestContext(): this
fromParent(): this                                 fromVirtualTreeRoot(): this
withParams(nodeParams: NodeParams): this           withOptions(options: RouteChangingOptions): this
withoutSync(): this     newTab(): this     preserveQueryParams(preserve: boolean): this
pathExists(path: string): Promise<boolean>         hasBack(): boolean      goBack(goBackValue: any): void
getCurrentRoute(): Promise<string>
```

Réglages : `ModalSettings { title?, size?: 'fullscreen'|'l'|'m'|'s', width?, height?, keepPrevious?, closebtn_data_testid?, showModalPathInUrl? }` ; `DrawerSettings { header?, size?: 'l'|'m'|'s'|'xs', backdrop?, overlap? }` ; `SplitViewSettings { title?, size?, collapsed? }`.

Fonctionnement `[CODE]` (`linkManager.js`) :

- `navigate`/`openAs*` n'attendent **aucun accusé** : ils envoient `luigi.navigation.open` avec `params` (ligne 87) ; seule `openAsModal` retourne une promesse (résolue à `luigi.navigation.modal.close`, lignes 181-193) ; `openAsSplitView` retourne **immédiatement** une poignée `splitViewHandle`.
- `pathExists` : `correlationId` aléatoire, table de promesses (lignes 388-415).
- `getCurrentRoute` : idem (lignes 504-530).
- `goBack(value)` : message `luigi.navigation.back` avec `goBackContext` sérialisé (ligne 446).
- Les modificateurs (`fromContext`, `withParams`, `withOptions`, `newTab`, `withoutSync`, `preserveQueryParams`) sont **chaînables** et écrivent dans l'objet d'instance `this.options` (`preserveView, nodeParams, errorSkipNavigation, fromContext, fromClosestContext, fromVirtualTreeRoot, fromParent, relative, link, newTab, preserveQueryParams, anchor, preventContextUpdate, preventHistoryEntry`, `linkManager.js:22-37`) qui est envoyé tel quel dans `params` de `luigi.navigation.open` (lignes 86-97) `[CODE]`.
- `navigate` refuse d'ouvrir `/` en mode modale/split view/drawer (avertissement, lignes 82-85) ; si `modalSettings`, `splitViewSettings` et `drawerSettings` sont fournis ensemble, seule la modale est retenue (lignes 73-77) ; `intent` est déduit du chemin par `helpers.hasIntent(path)` (ligne 92).
- `hasBack()` = `!!internal.modal || internal.viewStackSize !== 0` (ligne 432-433).
- Côté Core, `luigi.navigation.open` distingue `intent`, `newTab`, `modal`, `splitView`, `drawer`, `withoutSync` (`App.svelte:1401-1403`).

### 1.5 `uxManager()` — interactions avec l'interface du Core

| API | Signature | Message envoyé / remarque (`uxManager.js`) |
|---|---|---|
| `showLoadingIndicator` / `hideLoadingIndicator` | `(): void` | `luigi.show-loading-indicator` / `.hide-` (lignes 27-37) ; le Core ne l'applique que pour l'emplacement `main` (`App.svelte:1378-1391`) |
| `closeCurrentModal` | `(): void` | `luigi.close-modal` |
| `addBackdrop` / `removeBackdrop` | `(): void` | |
| `setDirtyStatus` | `(isDirty: boolean): void` | `luigi.set-page-dirty` |
| `showAlert` | `(settings: AlertSettings): Promise<Object>` | `AlertSettings { text?, type?: 'info'\|'success'\|'warning'\|'error', links?, closeAfter? }` ; **id généré côté Client** ; `closeAfter < 100` ms ignoré avec avertissement (lignes 166-180) ; promesse résolue avec `dismissKey` ou l'id |
| `showConfirmationModal` | `<T>(settings: ConfirmationModalSettings): Promise<T>` | résolue si confirmé, **rejetée** si refus (lignes 125-131) ; promesse **unique** |
| `getCurrentLocale` / `setCurrentLocale` | `(): string` / `(locale: string): void` | lecture dans `internal.currentLocale` ; écriture : message `luigi.ux.set-current-locale` |
| `getCurrentTheme` | `(): any` | `internal.currentTheme` |
| `getCSSVariables` / `applyCSS` | `(): Object` / `(): void` | `applyCSS` injecte `<style luigi-injected>` avec `:root{--var:val}` (lignes 335-352) |
| `isSplitView` / `isModal` / `isDrawer` | `(): boolean` | lus dans `internal.*` |
| `isF6NavigationEnabled` / `enableF6NavigationForwarding` | `(): boolean` / `(): () => void` | transmet la touche F6 au Core (`luigi.fast-nav`) ; retourne une fonction de nettoyage (lignes 305-314) |

### 1.6 `storageManager()` — stockage délégué au Core

`StorageManager { setItem(key, value: Object): Promise<void>; getItem(key): Promise<Object>; removeItem(key): Promise<Object>; clear(): Promise<void>; has(key): Promise<boolean>; getAllKeys(): Promise<String[]> }`.

Fonctionnement `[CODE]` : chaque opération → message `{ msg: 'storage', data: { id, operation, params } }` (`storageManager.js:163-168`) ; le Core exécute `StorageHelper.process(iframeId, origin, id, operation, params)` (`App.svelte:1692-1694`) et répond `{ msg: 'storage', data: { id, status, result } }` (`storage-helper.js:144-157`). Les clés sont **préfixées par le nom d'hôte** de l'origine du micro-frontend (`buildKey(hostname, key)`, `buildPrefix`) : l'**isolation est par origine**, pas par application. Limites constatées : valeur *falsy* refusée (L4 de `01`) ; aucune quota/TTL ; pas de portée « session ».

### 1.7 `splitView` (poignée retournée par `openAsSplitView`)

`SplitViewInstance { collapse(); expand(); setSize(value: number); on(key: SplitViewEvents, callback): string; exists(): boolean; getSize(): number; isCollapsed(): boolean; isExpanded(): boolean }` (+ `close()` et `removeEventListener(id)` dans la classe, `splitViewHandle.js:80-129`). Événements valides : `expand`, `collapse`, `resize`, `close` (ligne 18). Taille par défaut **40** (ligne 22).

### 1.8 `LuigiElement` (Web Components)

`afterInit(ctx)`, `render(ctx): string`, `update()`, `onContextUpdate(ctx)`, `querySelector(sel)`, propriété `context`, options `{ openShadow, deferLuigiClientWCInit }` ; helper `html` (gabarit de chaînes) et `registerWebComponent(srcString, element)` (`luigi-element.js`).

## 2. Luigi Core API (`Luigi.*`)

Extraction des méthodes des 14 fichiers `core/src/core-api/*.js` `[CODE]` ; descriptions issues de `docs/luigi-core-api.md` `[DOC]`.

| Domaine | Méthodes (réelles) |
|---|---|
| `Luigi` (config) | `setConfig`, `getConfig`, `configChanged`, `getConfigValue`, `getConfigBooleanValue`, `getConfigValueAsync`, `unload`, `readUserSettings`, `storeUserSettings`, `reset`, `clearNavigationCache`, `setGlobalContext`, `getGlobalContext`, `updateContextValues` |
| `elements()` | `getLuigiContainer`, `getShellbar`, `getShellbarActions`, `getMicrofrontends`, `getMicrofrontendIframes`, `getCurrentMicrofrontendIframe`, `getNavFooterContainer` |
| `navigation()` | `updateTopNavigation`, `navigate`, `navigateToIntent`, `openAsModal`, `openAsSplitView`, `openAsDrawer`, `fromContext`, `fromClosestContext`, `fromVirtualTreeRoot`, `fromParent`, `getCurrentRoute`, `withParams`, `withOptions`, `pathExists`, `hasBack`, `goBack` |
| `ux()` | `hideAppLoadingIndicator`, `showAlert`, `showConfirmationModal`, `setDocumentTitle`, `getDocumentTitle`, `collapseLeftSideNav`, `openUserSettings`, `closeUserSettings`, `getDirtyStatus`, `getCurrentTheme` |
| `i18n()` | `getCurrentLocale`, `setCurrentLocale`, `addCurrentLocaleChangeListener`, `removeCurrentLocaleChangeListener`, `getTranslation` |
| `theming()` | `getAvailableThemes`, `setCurrentTheme`, `getThemeObject`, `getCurrentTheme`, `isThemingAvailable`, `getCSSVariables` |
| `customMessages()` | `sendToAll`, `send` |
| `featureToggles()` | `setFeatureToggle`, `unsetFeatureToggle`, `getActiveFeatureToggleList` |
| `globalSearch()` | `openSearchField`, `closeSearchField`, `clearSearchField`, `showSearchResult`, `closeSearchResult`, `getSearchString`, `setSearchString`, `setSearchInputPlaceholder` |
| `routing()` | `getSearchParams`, `addSearchParams` (+ `addNodeParams`, `getAnchor`, `setAnchor`, `handleBrowserHistory`, `sanitizeUrl` dans le fichier) |
| `auth()` | `login`, `logout`, `isAuthorizationEnabled`, `store.{getStorageKey,getStorageType,getAuthData,setAuthData,removeAuthData,setNewlyAuthorized}` `[DOC]` |

Asymétrie à retenir : **le Core expose un équivalent programmatique de presque toutes les actions du Client** (ex. `Luigi.ux().showAlert`) — l'hôte peut agir sans micro-frontend.

## 3. Luigi Container

### 3.1 Propriétés `[DOC]` (`docs/luigi-container-api.md`)

`viewurl`, `deferInit`, `context`, `label`, `webcomponent`, `locale`, `theme`, `activeFeatureToggleList`, `skipCookieCheck`, `skipInitCheck`, `nodeParams`, `noShadow`, `searchParams`, `pathParams`, `clientPermissions`, `userSettings`, `anchor`, `allowRules`, `sandboxRules`, `webcomponentCreationInterceptor`, `iframeCreationInterceptor`, `documentTitle`, `hasBack`, `dirtyStatus`, `authData`.

### 3.2 Méthodes `[CODE]` (`container-api.ts`)

`updateContext(contextObj, internal?, iframeHandle?, nodeParams?, pathParams?, searchParams?)` (retombe sur un `console.warn` si l'iframe n'existe pas), `updateViewUrl(viewUrl, context, internal?, iframeHandle?)`, `updateAuthData(iframeHandle, authData)`, `sendCustomMessage(id, mainComponent, isWebcomponent, iframeHandle, data?)`, `notifyAlertClosed(id, dismissKey?, iframeHandle?)`, `notifyConfirmationModalClosed(modalResult, iframeHandle?)`, `init`.

### 3.3 Événements `[CODE]` (`constants/communication.ts`)

`custom-message`, `get-context-request`, `navigation-request`, `show-alert-request`, `close-alert-request`, `initialized`, `add-search-params-request`, `add-node-params-request`, `show-confirmation-modal-request`, `show-loading-indicator-request`, `hide-loading-indicator-request`, `set-current-locale-request`, `set-storage-request`, `runtime-error-handling-request`, `set-anchor-request`, `set-third-party-cookies-request`, `navigate-back-request`, `get-current-route-request`, `report-navigation-completed-request`, `update-modal-path-data-request`, `update-modal-settings-request`, `check-path-exists-request`, `set-dirty-status-request`, `set-viewgroup-data-request`, `set-document-title-request`, `open-user-settings-request`, `close-user-settings-request`, `collapse-leftnav-request`, `update-top-navigation-request`, `path-exists-request`, `go-back-request`, `has-back-request`, `add-backdrop-request`, `remove-backdrop-request`, `close-current-modal-request`.

Observation `[CODE]` : l'hôte du Container **reçoit des événements** ; si l'hôte n'écoute pas un événement (ex. `set-storage-request`), la demande est silencieusement sans effet pour le micro-frontend `[OBS]` — pas de refus explicite renvoyé.

## 4. Configuration de navigation et de communication (extraits pertinents pour le SDK)

`[DOC]` (`docs/navigation-parameters-reference.md`, 74 463 caractères). Paramètres relevés par titres de sections :

- **Routage** : `disableBrowserHistory`, `modalPathParam`, `nodeParamPrefix`, `pageNotFoundHandler`, `preserveQueryParams`, `replaceIntentRoute`, `showModalPathInUrl`, `skipRoutingForUrlPatterns`, `useHashRouting`.
- **Navigation** : `addNavHrefs`, `defaults.*`, `intentMapping`, `nodeAccessibilityResolver`, `nodeChangeHook`, `nodes`, `preloadViewGroups`, `validWebcomponentUrls`, `viewGroupSettings`, `globalContext`.
- **Nœud** : `viewUrl`, `pathSegment`, `label`, `icon`, `context`, `navigationContext`, `children`, `virtualTree`, `category`, `anonymousAccess`, `visibleForFeatureToggles`, `hideFromNav`, `loadingIndicator.{enabled,hideAutomatically}`, `openNodeInModal`, `drawer`, `isolateView`, `viewGroup`, `compound`, `webcomponent`, `clientPermissions.{changeCurrentLocale,urlParameters}`, `runTimeErrorHandler`, `pageErrorHandler`, `userSettingsGroup`, `onNodeActivation`, `titleResolver`, `statusBadge`, `badgeCounter`, `tabNav`, `topNav`.
- **Communication** : `communication.customMessagesListeners`, `communication.skipEventsWhenInactive` (`App.svelte:1242`).
- **Sécurité/Iframe** : `settings.customSandboxRules`, `settings.allowRules`, `settings.iframeCreationInterceptor` (`iframe-helpers.js:203-245`), `settings.thirdPartyCookieCheck`, `settings.F6Navigation` (`App.svelte:126-127`).

### 4.3 `clientPermissions` — le seul mécanisme de permissions de Luigi

`[CODE]` Seules deux familles sont lisibles dans le code : `urlParameters.<clé>.{read,write}` (`routing-helpers.js:529-548`) et `changeCurrentLocale` `[DOC]`. Le modèle est **déclaratif par nœud de navigation, côté Core**, sans négociation avec le micro-frontend et sans « capacités » nommées. À comparer avec le catalogue de 11 capacités d'ESM (`04`).

### 4.4 Intents

`[DOC]` `navigateToIntent('<objet>-<action>', params)` ; table `navigation.intentMapping` dans la configuration (`docs/advanced-scenarios.md:139`). `semanticSlug = <semanticObject>-<action>` (`docs/luigi-client-api.md:516`).

## 5. Bibliothèques de support

| Bibliothèque | Contenu `[DOC]` |
|---|---|
| `@luigi-project/client-support-angular` | `provideLuigiAngular()` / `LuigiAngularSupportModule`, `LuigiContextService`, `LuigiAutoRoutingService` + `LuigiRouteStrategy`, composant *Preload*, `LuigiMockModule` ; versionnement aligné sur Angular ≥ 20 |
| `@luigi-project/client-support-ui5` | contexte, auto-routing (modales incluses), préchargement |
| `@luigi-project/testing-utilities` (2.33.0) | `LuigiMockUtil` pour Cypress, Playwright, WebdriverIO, Puppeteer, Nightwatch, Protractor |
| React / Vue | **aucune** bibliothèque ; exemples `core/examples/luigi-example-react` et `luigi-example-vue` |

## 6. Points de vigilance pour l'inventaire

1. Les signatures du **Core** (`Luigi.*`) n'ont pas de fichier de typage dans le dépôt (aucun `*.d.ts` pour `core/`) : elles sont connues par la documentation `[DOC]` et les noms de méthodes extraits `[CODE]`, pas par des types.
2. `core-modular` expose les mêmes domaines en TypeScript (`core-api/*.ts`) : écarts éventuels **non vérifiés**.
3. **Écart typage / implémentation** `[CODE]` : `luigi-client.d.ts` déclare `navigate` à 4 paramètres, l'implémentation en prend 6 (`splitViewSettings`, `drawerSettings` absents du typage). Un SDK qui se fierait au seul typage ignorerait deux capacités existantes. Leçon pour ESM : générer les types à partir de la même source que l'implémentation et les tester (voir `08`).
