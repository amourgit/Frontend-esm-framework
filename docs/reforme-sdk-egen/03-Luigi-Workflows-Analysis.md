# 03 — Luigi : workflows reconstitués

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Légende : voir [`01`](01-Luigi-Architecture-Audit.md).
> Pour chaque workflow : **initiateur → transport → traitement par le Shell → résultat → erreurs → ce qui est garanti (API publique) vs observé (implémentation)**.
> Couverture : sur les 20 workflows demandés au cahier des charges, **12 sont reconstitués d'après le code ou la documentation**, **6 le sont partiellement** (n° 1, 12, 13, 14, 17, 18), **2 ne sont pas vérifiés** (n° 16 et 19) (tableau §13). Aucun workflow n'est décrit sans source.

## 1. Initialisation du Client (workflow n° 2 et 5)

```mermaid
sequenceDiagram
  participant MF as Micro-frontend (Luigi Client)
  participant Core as Luigi Core
  Note over Core: createIframe(viewUrl, sandbox, allow) puis chargement
  MF->>Core: {msg:'luigi.get-context', clientVersion}  (lifecycleManager.js:147-150)
  Core->>Core: getValidMessageSource (source = contentWindow ET origine = origine de viewUrl)
  Core->>MF: {msg:'luigi.init', context, nodeParams, pathParams, searchParams, internal, authData}  postMessage(targetOrigin = origine de viewUrl)
  MF->>MF: setContext, setAuthData, setLuigiCoreDomain(e.origin), initListeners
  MF->>Core: {msg:'luigi.init.ok'}
  Core->>Core: iframe.luigi.initOk = true ; masque l'indicateur de chargement ; préchargement des view groups
```

- **Initiateur** : le Client (au chargement du script). **Transport** : `postMessage`. **Garanti (API)** : `addInitListener` est appelé avec le contexte `[DOC]`. **Observé** `[CODE]` : valeurs sérialisées en chaînes JSON ; `clientVersion` permet au Core d'identifier un client ancien (`undefined` pour la v0.x, `App.svelte:1321`).
- **Erreurs** : si le Core n'envoie jamais `luigi.init` (iframe hors Luigi, source inconnue, origine différente), `addInitListener` n'est **jamais** appelé et **aucune erreur** n'est levée `[OBS]`. Le Container offre `skipInitCheck` pour court-circuiter la poignée de main `[DOC]`.
- **Vérification des cookies tiers** : après init, `_tpcCheck()` écrit/lit `luigiCookie=true` et prévient le Core par `luigi.third-party-cookie` (`tpc: 'disabled'` → gestion d'erreur du Core, `App.svelte:1685-1690`) ; désactivable (`disableTpcCheck`, `skipCookieCheck`).

## 2. Chargement d'une application (workflow n° 3, 4)

- **Découverte** : **il n'y a pas de découverte dynamique**. Les applications sont des **nœuds de la configuration** (`navigation.nodes`, `viewUrl`) fournie par `Luigi.setConfig` ; la configuration peut être asynchrone (`getConfigValueAsync`) `[DOC]`. À comparer avec ESM : import map + `routes.json` + `egen-config.json` (04).
- **Iframe** `[CODE]` : `createIframe(viewUrl, viewGroup, currentNode, microFrontendType, componentData)` (`iframe-helpers.js:187-247`) : sandbox par défaut (L5, `01`), extensible par `settings.customSandboxRules` (union sans doublon), attribut `allow` par `settings.allowRules`, puis **`settings.iframeCreationInterceptor(iframe, viewGroup, currentNode, type)`** (try/catch : une erreur est loguée, jamais propagée).
- **Web Component** `[CODE]` : `dynamicImport(viewUrl)` ; si `selfRegistered`, le module appelle `registerWebComponent` ; sinon le Core définit l'élément (`customElements.define(wc_id, cmpClazz)`), crée `document.createElement(wc_id)`, pose les attributs `nodeId`, `lui_web_component`, puis `initWC` affecte `wc.LuigiClient` (`web-components.js:39-60`, `197`). Les URL de WC autorisées peuvent être restreintes par `navigation.validWebcomponentUrls` `[DOC]`.
- **Préchargement** : `viewGroupSettings` / `preloadViewGroups` ; une iframe préchargée reçoit un contexte **vide** puis le vrai contexte à l'activation (`App.svelte:1350-1361`) `[CODE]`.

## 3. Communication Client ⇄ Core (workflow n° 6)

Quatre schémas coexistent (cf. `01 §5.5`) : *fire-and-forget* (alerte, indicateur de chargement, backdrop, dirty), *requête/réponse corrélée* (`pathExists`, `getCurrentRoute`), *promesse unique* (modale, confirmation), *événement poussé* (`luigi.navigate`, `luigi.auth.tokenIssued`, `luigi.current-locale-changed`, `inactive-microfrontend`).

**Messages personnalisés** `[CODE]` (`App.svelte:1256-1282`) : Client → Core : `{msg:'custom', data:{id,…}}` ; le Core cherche `communication.customMessagesListeners[id]` et appelle `listener(message, microfrontend, node)` ; absence → avertissement console, message ignoré. Core → Client : `Luigi.customMessages().send(id, …)` / `sendToAll` ; réception filtrée par `id` (`helpers.js:15-19`).
**Filtrage d'événements** : `communication.skipEventsWhenInactive: ['msg1', …]` ignore ces messages venant d'une iframe **non visible** (`App.svelte:1242-1254`).

## 4. Navigation vers une autre application / route (workflows n° 7, 8)

```mermaid
sequenceDiagram
  participant MF as Client
  participant Core as Luigi Core
  MF->>Core: {msg:'luigi.navigation.open', sessionId, params:{link, relative, intent, modal|splitView|drawer, newTab, withoutSync, preserveView, nodeParams, …}}
  alt navigation « normale » (ni modale, ni drawer, ni split view, ni nouvel onglet)
    Core->>Core: attend getUnsavedChangesModalPromise() (confirmation si dirty)
    Core->>Core: handleNavigation → Routing.navigateTo(path, {keepBrowserHistory, navSync, preventContextUpdate})
    Core-->>MF: luigi.navigate (nouveau contexte) puis MF répond luigi.navigate.ok
    Core->>Core: ferme modales, split view, drawer
  else « spécial »
    Core->>Core: pathExists(path) → handlePageNotFound… → openViewInModal / openSplitView / openViewInDrawer / openViewInNewTab
  end
  Core-->>MF: (si remotePromiseId) résolution ou rejet de la promesse distante
```

`[CODE]` (`App.svelte:1393-1508`) : le chemin est construit par `buildPath(params, srcNode, srcPathParams)` ; **la requête (`?query`) est retirée** du lien sauf pour les intents (lignes 1427-1429) ; `withoutSync` désactive la synchronisation de l'URL (`isNavigationSyncEnabled`) ; `preserveView`/`viewgroup` empile une vue préservée (`addPreserveView`, lignes 172-189) ; l'historique : `preventHistoryEntry` → `replaceState`. Navigation interne à une iframe (hors Luigi) : le Client ne la voit pas ; c'est `withoutSync` + `luigi.navigate` qui réconcilie l'URL (`lifecycleManager.js:121-141`).
**Erreurs** : chemin inexistant → `handlePageNotFoundAndRetrieveRedirectPath` (peut rediriger ou renvoyer vide → rejet de la promesse distante, lignes 1475-1486). **Garanti** `[DOC]` : `pathExists` permet de tester avant ; **non garanti** : un `navigate` « normal » ne renvoie aucun statut au Client.

## 5. Contexte (workflow n° 9)

Le contexte d'un micro-frontend = fusion `globalContext` (config) ← `context` du nœud (+ contextes de nœuds parents) ; mis à jour par `Luigi.setGlobalContext(…)` / `Luigi.updateContextValues(…)` `[DOC]`, par navigation (`luigi.navigate`), ou, côté Container, `updateContext(...)` (`container-api.ts:20-46`, `withoutSync` par défaut **vrai**, ligne 39). **Isolation** : le contexte est **dupliqué** (JSON) vers chaque micro-frontend ; il n'y a pas d'espace partagé mutable `[CODE]`. **Abonnement** : `addContextUpdateListener`. **Retour** : `goBack(value)` renvoie `goBackContext` au contexte précédent (`App.svelte:1513-1545`).

## 6. Modale, drawer, split view (workflows n° 10, 11)

- **Ouverture** : branche « spéciale » du §4. Modale : `modal.keepPrevious` conserve la précédente (sinon `resetMicrofrontendModalData`), `_reuseIframeOpener` réutilise l'iframe ouvrante (lignes 1490-1497). Drawer : `drawer.isDrawer = true`. Split view : `openSplitView(path, settings)`.
- **Contexte** : `luigi.get-context` d'une iframe « spéciale » est servi avec les données de **sa** modale/drawer/split view et `internal.modal|drawer|splitView = true` (`App.svelte:1324-1341`).
- **Fermeture** : `luigi.navigation.back` envoyé depuis l'iframe spéciale → `closeModal`/`closeSplitView`/`closeDrawer`, puis envoi du contexte (avec `goBackContext`) à l'iframe précédente (lignes 1510-1545). La promesse de `openAsModal` est résolue via `luigi.navigation.modal.close` `[CODE]` (`linkManager.js:181-193`).
- **Split view** : messages `luigi.navigation.splitview.{collapse,expand,resize,close}` du Client ; réponses `…​.ok` et `.internal` ; taille par défaut 40.
- **Limites** `[CODE]` : une modale/confirmation à la fois par Client ; navigation vers `/` interdite en mode spécial.

## 7. Intents (workflow n° 12)

`navigateToIntent('Sales-settings', {project:'pr2'})` → `navigate` avec `intent = helpers.hasIntent(path)` (`linkManager.js:92`) → Core : `intentMapping` résout l'objet sémantique ; si la cible est **externe** (`path.external`), `Routing.navigateToExternalLink({url, sameWindow:!openInNewTab})` (`App.svelte:1460-1465`) ; sinon navigation interne. `replaceIntentRoute` contrôle le remplacement de la route dans l'historique `[DOC]`.

## 8. Notifications et dialogues (workflow n° 13)

Alerte : le Client génère un `id`, envoie `luigi.ux.alert.show` et enregistre une promesse ; le Core affiche (composant `Alerts.svelte`, non lu) et renvoie `luigi.ux.alert.hide {id, dismissKey}` ; en Container : événement `show-alert-request` + callback → `notifyAlertClosed(id, dismissKey)` `[CODE]`. Confirmation : `luigi.ux.confirmationModal.show/hide`, résolue/rejetée selon `confirmed`. **Anti-abus** : aucun (ni plafond de débit ni attribution du message à l'application d'origine) — **à l'opposé** du protocole ESM v2 (`notificationPolicy`, `rate`, attribution, dédoublonnage).

## 9. Thème (workflow n° 14)

Le Core place `cssVariables` dans `internal` (`App.svelte:130`) ; le Client expose `getCSSVariables()` et `applyCSS()` (injection `:root{…}`) ; changement de thème : `Luigi.theming().setCurrentTheme(id)`. Le mécanisme est **poussé par le Core** (inverse de la décision ESM « le thème vient de sa source », 04).

## 10. Stockage (workflow n° 15)

Client → `{msg:'storage', data:{id, operation, params}}` ; Core → `StorageHelper.process(iframeId, origin, …)` ; réponse `{msg:'storage', data:{id,status,result}}` adressée au micro-frontend d'id donné (`storage-helper.js:144-157`). Persistance : `localStorage` du Core, clés préfixées par le **nom d'hôte** `[CODE]`.

## 11. Gestion des erreurs et fermeture (workflows n° 17, 18)

- **Erreurs d'exécution** `[CODE]` : le Client peut envoyer `luigi-runtime-error-handling` ; le Core appelle `currentNode.runTimeErrorHandler.errorFn(errorObj, node)` ou le `defaults.runTimeErrorHandler` (`App.svelte:1696-1707`).
- **Page introuvable** : `pageNotFoundHandler`/`pageErrorHandler` `[DOC]`.
- **Modifications non enregistrées** : `setDirtyStatus(true)` → le Core affiche une confirmation avant une navigation « normale » (`getUnsavedChangesModalPromise`) ; compatible avec le `lifecycle.canLeave` d'ESM (04).
- **Destruction** : fermeture d'une modale/drawer = retrait de l'iframe ; le Client n'a **aucun hook `beforeDestroy`** : seul `addInactiveListener` signale qu'il n'est plus visible `[CODE]`. Il n'existe pas d'API « démontage » côté Client.

## 12. Modes autonome et intégration dans un autre environnement (workflows n° 19, 20)

- **Autonome** : la documentation n'en fait pas une fonctionnalité ; une recherche de « standalone » dans `docs/` ne retourne rien de pertinent pour les micro-frontends. Hors Luigi, le Client attend un `luigi.init` qui n'arrive pas (§1) — **comportement non testé** `[OBS]`. Contraste fort avec ESM : `connectToEgen` retourne un client **autonome** (`connected:false`) après délai (`esm-embed-client/src/connect.ts:83,107`).
- **Autre environnement** : c'est le rôle de **Luigi Container** (§6 de `01`) : un hôte quelconque embarque un micro-frontend et traite lui-même les événements.

## 13. Couverture des 20 workflows demandés

| # | Workflow | Statut dans ce dossier |
|---|---|---|
| 1 | Initialisation de Luigi Core | **Partiel** — `Luigi.setConfig` et le rendu initial (`main.js`, `App.svelte` onMount) non lus en détail |
| 2 | Initialisation de Luigi Client | Reconstitué `[CODE]` (§1) |
| 3 | Découverte d'une application | Reconstitué `[DOC]` (§2) : pas de découverte |
| 4 | Chargement d'une application | Reconstitué `[CODE]` (§2) |
| 5 | Initialisation d'un micro-frontend | Reconstitué `[CODE]` (§1) |
| 6 | Communication Client/Core | Reconstitué `[CODE]` (§3) |
| 7 | Navigation vers une autre application | Reconstitué `[CODE]` (§4) |
| 8 | Navigation vers une route interne | Reconstitué `[CODE]` (§4) |
| 9 | Contexte | Reconstitué `[CODE]+[DOC]` (§5) |
| 10 | Modale | Reconstitué `[CODE]` (§6) |
| 11 | Drawer | Reconstitué `[CODE]` (§6) |
| 12 | Intents | **Partiel** (§7) : résolution `intentMapping` lue en doc, pas en code |
| 13 | Notifications | Reconstitué côté Client/Container `[CODE]` ; rendu Core non lu |
| 14 | Thème | **Partiel** (§9) : application du thème côté Core non lue |
| 15 | Stockage | Reconstitué `[CODE]` (§10) |
| 16 | Cycle de vie | **Non vérifié en détail** : seuls init/inactive/navigate sont couverts ; la relation avec Single-SPA est **sans objet** : Luigi n'utilise pas Single-SPA (une recherche `single-spa` dans le dépôt ne retourne que `docs/faq.md:86`, qui le cite comme *alternative*) |
| 17 | Gestion des erreurs | Reconstitué en partie `[CODE]` (§11) |
| 18 | Fermeture / destruction | Reconstitué en partie (§11) |
| 19 | Fonctionnement autonome | **Non vérifié par test** (§12) |
| 20 | Intégration dans un autre environnement | Reconstitué `[CODE]` (Container, `01 §6`) |
