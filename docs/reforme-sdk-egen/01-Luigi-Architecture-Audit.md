# 01 — Luigi : audit d'architecture

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Sources et conventions : [`SOURCES.md`](SOURCES.md).
> Version analysée : dépôt `luigi-project/luigi`, commit `089c1a73ad8c5aea790cc9efdb3f258277137141` (2026-11-27). Dernière version publiée au `CHANGELOG.md` : **v2.33.0 (2026-11-06)**.

**Légende de vérification** (utilisée dans tout le dossier)

| Marque | Signification |
|---|---|
| `[CODE]` | Lu directement dans le code source (fichier:ligne cités) |
| `[DOC]` | Décrit par la documentation officielle (`docs/*.md` du dépôt) ; non recoupé avec le code sauf mention |
| `[TEST]` | Test exécuté par nous pendant la mission |
| `[OBS]` | Observation de comportement déduite de la lecture du code (non exécutée) |
| `[PROPOSÉ]` | Proposition pour ESM, pas une fonctionnalité existante |

---

## 1. Périmètre réellement examiné

| Élément | Examiné ? | Détail |
|---|---|---|
| `client/src/*` (10 fichiers, 2 398 lignes) | **Oui, intégralement** | lifecycleManager, linkManager, uxManager, storageManager, splitViewHandle, helpers, baseClass, luigi-element, luigi-client, esm-exports |
| `core/src` — réception des messages (`App.svelte`), `iframe-helpers.js`, `storage-helper.js`, `routing-helpers.js` (parties `clientPermissions`), `services/web-components.js` (surface `LuigiClient` des WC) | **Partiellement** | 23 206 lignes au total dans `core/src` : seules les parties qui concernent le protocole et la sécurité ont été lues |
| `core/src/core-api/*` (14 fichiers) | Inventaire des méthodes par extraction ; corps non lus en détail | voir `02` |
| `container/src/*` (16 fichiers, 2 964 lignes) | **Oui** pour `container.service.ts`, `container-api.ts`, constantes de protocole ; **non** pour `webcomponents.service.ts` | |
| `core-modular/src` (55 fichiers, 10 974 lignes) | **Structure seulement** | nouvelle implémentation du Core en TypeScript ; non auditée en profondeur |
| `client-frameworks-support/*` | Structure + documentation | Angular, UI5, testing-utilities |
| `plugins/auth` | Structure seulement | non audité |
| Documentation (`docs/`, 57 fichiers) | Inventaire des sections de 10 pages d'API + lecture ciblée | pas de relecture intégrale ligne à ligne |
| Tests Luigi | **Non exécutés** | 122 fichiers `*.spec.*`/`*.test.*` dénombrés ; exécution non tentée (Cypress/e2e requis) |
| Historique Git | **Non analysé** | clones `--depth 1` |

Tout ce que ce document affirme sans marque doit être lu comme `[CODE]` pour les fichiers cités.

## 2. Cartographie du dépôt

| Dossier | Rôle | Taille (fichiers / lignes js-ts-svelte) | Licence déclarée |
|---|---|---|---|
| `core/` | **Luigi Core** « historique » : application Svelte qui joue le rôle de Shell (navigation, iframes, modales, alertes, auth, i18n, thème) | `src` 91 / 23 206 ; `test` 37 / 13 742 | Apache-2.0 `[CODE]` (`package.json`) |
| `client/` | **Luigi Client** : bibliothèque côté micro-frontend (`LuigiClient`) ; classes `lifecycleManager`, `linkManager`, `uxManager`, `storageManager`, `splitViewHandle`, `LuigiElement` | `src` 10 / 2 398 ; `test` 6 / 2 178 | Apache-2.0 |
| `container/` | **Luigi Container** : Web Component (`<luigi-container>`) + `<luigi-compound-container>` permettant d'intégrer un micro-frontend **sans Luigi Core** dans n'importe quelle application hôte | `src` 16 / 2 964 ; `test` 9 / 4 499 | Apache-2.0 |
| `core-modular/` | **Nouveau Core** en TypeScript (`luigi-engine.ts`, `services/*.service.ts`, `core-api/*.ts`) | `src` 55 / 10 974 ; `test` 53 / 15 506 | Apache-2.0 |
| `client-frameworks-support/` | `client-support-angular`, `client-support-ui5`, `testing-utilities` (`LuigiMockUtil`, version 2.33.0) | 67 / 1 667 | Apache-2.0 |
| `plugins/auth` | Plugins d'authentification (OAuth2, OIDC) | `src` 6 / 841 | — (non vérifié) |
| `cra-template`, `website`, `scripts` | Gabarit CRA, site de documentation, scripts de release | — | — |
| `test/` | Applications de test e2e (`e2e-test-application`, `e2e-js-test-application`, `e2e-client-api-test-app`) + scripts | 222 / 14 606 | — |
| `core/examples/luigi-example-react`, `luigi-example-vue` | **Seuls** exemples React/Vue du dépôt (clients JS simples) | — | — |

**Licence du dépôt** : `LICENSE` = Apache License 2.0 `[CODE]` ; le dépôt est aussi organisé selon REUSE (`REUSE.toml`, dossier `LICENSES/`). Détail et conséquences pour la réutilisation : voir `SPECIFICATION §22`.

**Constat sur le versionnement** `[CODE]` : les `package.json` de `core`, `client`, `core-modular` portent un nom « `-private` » et aucune version ; la version publiée est produite à la publication (la description du client indique que « seul le dossier `public` est publié sur npm »). Seuls `container` (`1.0.0`) et `testing-utilities` (`2.33.0`) portent un numéro.

## 3. Architecture d'exécution

```
┌──────────────────────────────────────────────────────────────┐
│ Luigi Core (Shell Svelte)  — ou — application hôte + <luigi-container> │
│  • configuration JS (Luigi.setConfig) : navigation, settings, auth, i18n │
│  • réception des messages : window 'message' (App.svelte:1218)          │
│  • création d'iframes (iframe-helpers.js createIframe)                  │
└───────────────┬──────────────────────────────────────────────┘
                │  window.postMessage  (objets { msg, ... }, origine = origine de viewUrl)
┌───────────────▼──────────────┐      ┌──────────────────────────────────┐
│ Micro-frontend (iframe)       │      │ Micro-frontend Web Component      │
│  + Luigi Client (`LuigiClient`)│      │  `wc.LuigiClient` = objet JS direct │
└──────────────────────────────┘      │  (pas de postMessage)            │
                                       └──────────────────────────────────┘
```

Trois voies d'intégration coexistent `[DOC]` + `[CODE]` :

1. **Iframe + Luigi Client** : transport `postMessage`.
2. **Web Component** : le Core importe dynamiquement le module (`dynamicImport(viewUrl)`, `web-components.js:29-34`), enregistre l'élément (`customElements.define`, lignes 241 et 272) et lui affecte `wc.LuigiClient = clientAPI` (ligne 197), objet JS **direct** (pas de sérialisation).
3. **Luigi Container** : le Core est remplacé par un composant embarquable ; il ne **décide** de rien — il retransmet les requêtes du micro-frontend comme **événements DOM** à l'application hôte (voir §5).

## 4. Responsabilités et relations entre packages

| Package | Dépend de | Fournit à |
|---|---|---|
| `client` | — (aucune dépendance runtime déclarée) | micro-frontends iframe ; mêmes noms de messages que le protocole du Core |
| `core` | — (aucune dépendance runtime déclarée ; bundle Svelte) | page hôte ; configuration `Luigi.setConfig` |
| `container` | — | applications hôtes (Angular, React, Vue, JS…) ; protocole identique à celui du Core |
| `core-modular` | — | alternative TypeScript au `core` ; `core-api/*.ts` reprend les mêmes domaines (auth, navigation, ux, theming, routing…) |
| `client-support-angular` | `@angular/core` (selon la doc : alignement de version majeure avec Angular `[DOC]`) ; dépendances exactes non vérifiées | apps Angular (`LuigiContextService`, auto-routing, `LuigiMockModule`) |
| `client-support-ui5` | `@luigi-project/client` | apps UI5 |
| `testing-utilities` | — | tests e2e (`LuigiMockUtil` : Cypress, Playwright, WebdriverIO, Puppeteer, Nightwatch, Protractor `[DOC]`) |

**Constat** `[DOC]` : il n'existe **pas** de bibliothèque de support React ni Vue dans le dépôt. React et Vue se branchent en important simplement `@luigi-project/client` (exemples `core/examples/luigi-example-react` et `luigi-example-vue`). La « prise en charge » multi-framework de Luigi repose donc sur un client **unique et agnostique**, complété par deux bibliothèques optionnelles (Angular, UI5).

## 5. Le protocole Client ⇄ Core (vérité du code)

### 5.1 Forme des messages

`[CODE]` Tous les messages sont des objets `{ msg: '<identifiant>', ...champs }` envoyés par `window.postMessage`. Les identifiants sont énumérés dans `container/src/constants/internal-communication.ts` (`LuigiInternalMessageID`). L'énumération contient 35 constantes (34 valeurs distinctes : `INITIALIZED` et `CONTEXT_RECEIVED` valent toutes deux `luigi.init.ok`). Le tableau ci-dessous y ajoute les messages vus dans le code du Client et du Core mais absents de cette énumération (`luigi.navigation.splitview.*`, `luigi.fast-nav`, `luigi.current-locale-changed`, `luigi-client.inactive-microfrontend`) :

| Famille | Identifiants `msg` |
|---|---|
| Cycle de vie | `luigi.get-context`, `luigi.init`, `luigi.init.ok`, `luigi.navigate`, `luigi.navigate.ok`, `luigi-client.inactive-microfrontend` (écouté par le Client, `lifecycleManager.js:113`) |
| Authentification | `luigi.auth.tokenIssued` |
| Navigation | `luigi.navigation.open`, `luigi.navigation.back`, `luigi.navigation.currentRoute` / `.answer`, `luigi.navigation.pathExists` / `.answer`, `luigi.navigation.modal.close`, `luigi.navigation.updateModalDataPath`, `luigi.navigation.updateModalSettings`, `luigi.navigation.splitview.*` (collapse, expand, close, resize, `.ok`, `.internal`) |
| Paramètres / ancre | `luigi.addSearchParams`, `luigi.addNodeParams`, `luigi.setAnchor`, `luigi.setVGData` |
| UX | `luigi.ux.alert.show` / `.hide`, `luigi.ux.confirmationModal.show` / `.hide`, `luigi.show-loading-indicator`, `luigi.hide-loading-indicator`, `luigi.add-backdrop`, `luigi.remove-backdrop`, `luigi.set-page-dirty`, `luigi.close-modal`, `luigi.ux.set-current-locale`, `luigi.current-locale-changed`, `luigi.fast-nav` |
| Autres | `custom`, `storage`, `luigi-runtime-error-handling`, `luigi.third-party-cookie` |

### 5.2 Initialisation (poignée de main) — workflow chronologique

`[CODE]` (`client/src/lifecycleManager.js:103-150`, `core/src/App.svelte:1288-1376`, `iframe-helpers.js:169-177`)

1. Le Core crée l'iframe (`createIframe`, avec attributs `sandbox` et `allow`), la charge à `viewUrl` et mémorise `iframe.luigi = { viewUrl, currentNode, id… }`.
2. Le micro-frontend charge `LuigiClient`. À la construction, le Client enregistre ses écouteurs (`luigi.init`, `luigi.navigate`, `luigi.auth.tokenIssued`, …) puis envoie **une seule fois** `window.parent.postMessage({ msg: 'luigi.get-context', clientVersion }, …)` (lignes 147-150).
3. Le Core reçoit `luigi.get-context` (`App.svelte:1319`) : enregistre `iframe.luigi.clientVersion`, met `initOk = false`, puis appelle `sendContextToClient`.
4. `sendContextToClient` (`App.svelte:142-161`) construit `luigi.init` : `context`, `nodeParams`, `pathParams`, `searchParams`, `internal` (voir §5.3), `authData`. **Les valeurs sont sérialisées en chaînes JSON** (`JSON.stringify`). Envoi par `sendMessageToIframe`, avec `targetOrigin` = origine de `viewUrl` (`iframe-helpers.js:173-175`).
5. Le Client reçoit `luigi.init` : `setContext`, `setAuthData`, **`helpers.setLuigiCoreDomain(e.origin)`**, marque `luigiInitialized`, appelle les `initListeners`, puis répond `luigi.init.ok` (lignes 103-110).
6. Le Core mémorise `iframe.luigi.initOk = true` (`App.svelte:1288-1290`) : protection contre les clients « à moitié initialisés ».
7. Le Core masque l'indicateur de chargement (sauf `loadingIndicator.hideAutomatically === false`) et déclenche le pré-chargement des *view groups*.

### 5.3 Données `internal` transmises au Client

`[CODE]` `prepareInternalData` (`App.svelte:116-140`) : `isNavigateBack`, `viewStackSize`, `clientPermissions`, `thirdPartyCookieCheck`, `fastNavigation`, `userSettings`, `anchor`, `cssVariables` ; plus, selon le type d'iframe : `modal`, `drawer`, `splitView` ; et côté Client : `currentLocale`, `currentTheme` (lus par `uxManager.js:216-292`).

### 5.4 Mise à jour du contexte

`luigi.navigate` (`lifecycleManager.js:121-141`) : le Client remplace le contexte, **réécrit l'URL interne** (`history.replaceState` + faux `popstate`/`hashchange`) sauf si `isNavigateBack` ou `withoutSync`, notifie les `contextUpdateListeners`, répond `luigi.navigate.ok`. Le Core, à la réception de `luigi.navigate.ok`, promeut `nextViewUrl` en `viewUrl` et `nextClientPermissions` en `clientPermissions` (`App.svelte:1309-1317`).

### 5.5 Corrélation et promesses

`[CODE]` Trois mécanismes distincts, sans cadre commun :

| Mécanisme | Où | Remarque |
|---|---|---|
| `correlationId` | `pathExists`, `getCurrentRoute` (`linkManager.js:388-415`, `504-530`) ; `Container` : `CheckPathPostMessageData`, `CurrentRoutePostMessageData` | identifiant aléatoire (`helpers.getRandomId`) ; table de promesses par id |
| Promesse **unique** par type | `confirmationModal` (`uxManager.js:101-131`), `modal` (`linkManager.js:181-193`) | **une seule** modale/confirmation à la fois par Client ; un deuxième appel écrase la promesse précédente |
| `remotePromiseId` | `luigi.navigation.open` (`App.svelte:1405-1417`) | résolution/rejet côté Core via `GenericHelpers.getRemotePromise` |

**Pas de délai d'attente côté Client** : aucune des promesses de `linkManager`/`uxManager` n'est rejetée sur timeout `[CODE]`. Si le Core ne répond pas (iframe détachée, version incompatible), la promesse reste en attente indéfiniment `[OBS]`.

### 5.6 Validation côté Core (réception)

`[CODE]` `IframeHelpers.getValidMessageSource` (`iframe-helpers.js:253-275`) : un message n'est traité que si (a) `event.source` est la `contentWindow` d'une iframe connue (`isMessageSource`, ligne 249-251) **et** (b) l'origine du message correspond au domaine de `viewUrl` (`iframeIsSameDomain`) ; exception : `luigi.navigate.ok` est comparé à `nextViewUrl`. Le Core ignore donc tout message dont la source n'est ni une iframe de micro-frontend qu'il connaît, ni sa propre fenêtre (la liste des sources valides ajoute `{ contentWindow: window }`, ligne 256).

### 5.7 Validation côté Client (réception) — constat

`[CODE]` `helpers.js:8-25` : le Client ignore un message seulement si `this.origin` est défini, différent de `'*'` **et** différent de `evt.origin`. Il **ne contrôle pas `evt.source`**. Avant le premier `luigi.init`, `this.origin` vaut `''` : un `luigi.init` provenant de n'importe quelle origine serait donc accepté `[OBS]`, et c'est cette origine qui deviendrait ensuite le « domaine du Core » (`setLuigiCoreDomain(e.origin)`, `lifecycleManager.js:106`). Le Client envoie aussi `luigi.third-party-cookie` avec `targetOrigin '*'` (lignes 183 et 186). L'exploitabilité réelle dépend du contexte (il faut pouvoir envoyer un message à la fenêtre du micro-frontend) : **à confirmer par test avant toute conclusion**. Pour ESM, la leçon est de lier le canal à `window.parent` + origine + nonce, ce que le protocole v2 fait déjà (voir `04`).

### 5.8 Jeton d'authentification

`[CODE]` Le Core envoie `authData` dans **chaque** `luigi.init` (`App.svelte:157`) et diffuse `luigi.auth.tokenIssued` à **toutes** les iframes (`sendAuthDataToClient`, lignes 162-168 : `broadcastMessageToAllIframes`). Un micro-frontend reçoit donc le jeton du Core. Ce modèle est l'**opposé** de la « règle d'or » d'ESM (le Core ne relaie jamais jeton/identité).

## 6. Luigi Container : un modèle « requête → événement DOM »

`[CODE]` `container/src/services/container.service.ts:113-311`. Le conteneur écoute `window.message`, retrouve le conteneur dont `iframeHandle.iframe.contentWindow === event.source` (lignes 91-101), puis, **selon `event.data.msg`** :

- ne prend aucune décision métier : il **dispatche** un `CustomEvent` (`LuigiEvent`, `Events.NAVIGATION_REQUEST`, `ALERT_REQUEST`…) sur l'élément `<luigi-container>` ;
- fournit un **callback** dans l'événement quand une réponse est attendue (ex. fermeture d'alerte, résultat `pathExists`) ; le conteneur renvoie alors la réponse par `postMessage(…, event.origin)` ;
- répond lui-même à `luigi.get-context` avec les propriétés posées sur l'élément (`context`, `nodeParams`, `searchParams`, `pathParams`, `authData`) (lignes 136-151).

L'API **de l'hôte vers le micro-frontend** est portée par des méthodes de l'élément : `updateContext`, `updateViewUrl`, `sendCustomMessage`, `notifyAlertClosed`, `notifyConfirmationModalClosed`, `updateAuthData` (`container-api.ts:20-131`). `sendCustomMessage` réserve la propriété `id` (lignes 104-108).

**Enseignement** : cette séparation « le SDK/conteneur transporte des *demandes* ; l'hôte les *interprète* » est exactement le découpage recherché pour ESM (le SDK n'est pas un second Shell).

## 7. Web Components

`[CODE]` `client/src/luigi-element.js` : classe `LuigiElement extends HTMLElement` avec `attachShadow` (mode `closed` par défaut, `open` si `openShadow`), `render(ctx)`, `afterInit(ctx)`, `update()`, `onContextUpdate(ctx)`, setter `context` qui rappelle `onContextUpdate` puis `attributeChangedCallback` ; `registerWebComponent(srcString, element)` appelle `window.Luigi._registerWebcomponent` et **échoue** si `window.Luigi` est absent (lignes 178-184). Chargement des feuilles de style via `luigiConfig.styleSources` (lignes 49-71).
`[CODE]` Surface `LuigiClient` d'un WC côté Core (`web-components.js:58-180`) : `linkManager()`, `uxManager()`, `getCurrentLocale`, `publishEvent`, `getActiveFeatureToggleList`, `getPathParams`, `getCoreSearchParams`, `addCoreSearchParams`, `getClientPermissions`, `addNodeParams`, `getNodeParams`, `setAnchor`, `getAnchor`, `getUserSettings`, `setViewGroupData`.

## 8. Constats d'implémentation notables (à ne pas reproduire)

| # | Constat | Réf. |
|---|---|---|
| L1 | `waitForSyncResult` référence `syncOperation`, **jamais défini**, et **n'est appelée nulle part** : code mort contenant une erreur latente | `client/src/storageManager.js:138-146` ; `grep` : aucune autre occurrence `[CODE]` |
| L2 | Pas de timeout sur les promesses du Client (navigation, modale, `pathExists`, `getCurrentRoute`) | `linkManager.js`, `uxManager.js` |
| L3 | Une seule modale de confirmation en vol par Client (promesse unique) | `uxManager.js:101-131` |
| L4 | `StorageHelper.stringifyValue` lève « Value is empty » pour toute valeur *falsy* (`0`, `false`, `''`) | `core/src/utilities/helpers/storage-helper.js:130-142` |
| L5 | Sandbox par défaut des iframes = `allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts` ; `allow-same-origin` + `allow-scripts` neutralisent le bac à sable pour une origine identique à celle du Core | `iframe-helpers.js:188-202` |
| L6 | Pas de contrôle de `event.source` côté Client (voir §5.7) | `helpers.js:8-25` |
| L7 | Le jeton est relayé à tous les micro-frontends (voir §5.8) | `App.svelte:157-168` |
| L8 | Le typage public `luigi-client.d.ts` déclare `navigate` à 4 paramètres, l'implémentation en a 6 | `client/luigi-client.d.ts` ; `client/src/linkManager.js:68` |

## 9. Limites de cet audit (ce qui reste à vérifier)

1. `core-modular` n'a pas été audité ; ses différences de comportement avec `core` sont **inconnues**.
2. Le détail des modales/drawers/split view côté Core (`Modal.svelte`, `split-view.js`, `routing.js` 914 lignes) n'a pas été lu ligne à ligne.
3. `webcomponents.service.ts` (Container) et le *Compound Container* n'ont été vus qu'au niveau documentaire et par noms de fichiers.
4. Aucun test Luigi n'a été exécuté.
5. L'authentification (`plugins/auth`, `core/src/services/auth-layer.js`) n'a pas été auditée.

Ces points sont repris dans `12-EGEN-SDK-Decisions-and-Open-Questions.md`.
