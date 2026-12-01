# EGEN Developer SDK — Spécification complète

**Audit de Luigi, audit d'ESM, conception du futur SDK développeur**
Version du dossier : 1.0 — 1ᵉʳ décembre 2026 — Statut : **spécification** (aucune implémentation, aucun dépôt ESM modifié)

> **Comment lire ce dossier.** Ce document est autonome : il résume chaque annexe et en reprend les tableaux décisifs. Les annexes `01` à `12` apportent la profondeur (fichiers, lignes, workflows, signatures). Les sources figées et les liens permanents sont dans [`SOURCES.md`](SOURCES.md) ; l'état d'avancement dans [`PROGRESS.md`](PROGRESS.md).
>
> **Légende de preuve** (utilisée partout) : `[CODE]` lu dans le code source (fichier:ligne) · `[DOC]` décrit par la documentation officielle · `[TEST]` test exécuté par nous · `[OBS]` déduit de la lecture, non exécuté · `[PROPOSÉ]` proposition pour ESM, **pas une fonctionnalité existante**.
>
> **Avertissement explicite** : les signatures d'API du futur SDK (parties 11 à 14, 21) sont des **spécifications**, pas des API déjà implémentées. Les exemples ne sont pas exécutables aujourd'hui.

## Table des matières

1. Résumé exécutif · 2. Contexte et objectifs · 3. Présentation de Luigi · 4. Architecture interne de Luigi · 5. Inventaire de ses fonctionnalités · 6. Analyse des API · 7. Workflows · 8. Modes d'intégration · 9. Audit de l'architecture ESM · 10. Comparaison Luigi / ESM · 11. Besoins fonctionnels du SDK · 12. Spécification des API ESM · 13. Adaptateurs · 14. Modes d'exécution · 15. Contrat des applications · 16. Developer Experience · 17. CLI et outillage · 18. Testing SDK · 19. Sécurité et gouvernance · 20. Architecture cible · 21. Exemples · 22. Licences et réutilisation · 23. Plan de migration · 24. Roadmap · 25. Critères d'acceptation · 26. Glossaire · 27. Références techniques

---

## 1. Résumé exécutif

**La question.** ESM/EGEN intègre déjà des applications externes. Le cahier des charges demande d'étudier Luigi (SDK de micro-frontends de référence), d'auditer l'état *réel* d'ESM, puis de spécifier un SDK développeur complet, indépendant du framework, sans reproduire Luigi.

**Ce que nous avons fait.** Lecture du code de Luigi (`v2.33.0`, 3 packages : Client, Core, Container) et de deux dépôts ESM (29 paquets framework + apps du Core), exécution de 160 tests ESM, contrôle mécanique de 75 références de lignes. Tout est tracé dans [`SOURCES.md`](SOURCES.md).

**Les sept constats qui structurent la spécification**

1. **ESM est déjà en avance sur Luigi pour la sécurité et la gouvernance de l'intégration embarquée** `[CODE]`. Le protocole v2 (`esm-embed-protocol`) utilise un `MessageChannel` privé, un nonce, la vérification d'origine **et** de source, un catalogue de **11 capacités versionnées**, des droits effectifs = *demandé ∩ approuvé par l'opérateur*, des limites de débit/taille/délai, un verrou SHA-256 des manifestes. Luigi n'a rien de comparable : `postMessage` à plat, pas de canal privé, pas de contrôle de `event.source` côté Client, jeton relayé à toutes les iframes.
2. **ESM est en retard pour l'interaction riche avec le Shell** : navigation limitée (`navigate(path)` sans options ni statut), pas de modale/drawer/split view pilotés par l'app, pas d'intents, pas de stockage délégué, pas de changement de langue, pas de contexte de navigation. Sur 44 fonctionnalités comparées (partie 10) : 10 complètes, 8 « spécifiques à conserver », 3 à améliorer, 1 à restructurer, 9 partielles, 5 absentes, 6 à étudier, 2 non pertinentes.
3. **ESM a deux voies d'intégration** (native Single-SPA/Module Federation ; embarquée iframe + protocole v2) et **deux familles d'adaptateurs** (natifs `esm-react/vue/angular-utils` ; embarqué : React seulement). Le SDK doit unifier derrière un contrat, pas remplacer.
4. **Le socle embarqué est solide mais pas encore éprouvé en navigateur réel** : 160 tests exécutés passent, mais le plan officiel (doc 18) a des phases non réalisées (migration des apps pilotes, Playwright, revue de sécurité). **Il faut les clore avant d'étendre.**
5. **Une tension de conception est à trancher** : le cahier demande un « contexte de session » et une API de thème ; le code ESM les a **retirés volontairement** (« règle d'or » : le SDK ne relaie que ce dont le Core est la source). Nous recommandons de **garder la règle** (décisions D-01, D-02).
6. **Dette de cohérence constatée** : `SDK_VERSION` codé en dur à `'0.0.0'`, documentation périmée (doc 17 : « 12 capacités », pont 1.1 ; doc 13 : `esm-nextjs-utils` « livré » alors que supprimé), double sens du mot *capability*. Un risque de dérive qui justifie de **générer la documentation depuis le catalogue**.
7. **Luigi n'est pas un modèle de code à reprendre**, mais une mine de **concepts** (navigation chaînable, modales avec promesse, intents, requête→événement du Container). Stratégie licence : **réimplémentation indépendante**, aucune copie de code (Apache-2.0 compatible, mais sans intérêt technique ici).

**La proposition en une page** `[PROPOSÉ]`

| Axe | Décision proposée |
|---|---|
| Point d'entrée | un `connect()` unique → objet `EgenApp`, 4 modes : `native`, `embedded`, `webcomponent`, `standalone` |
| Packages | **1 nouveau indispensable** (`@egen-civitas/sdk`, façade + adaptateurs en sous-chemins) + 1 conditionnel (`sdk-angular`) + 1 optionnel (`create-app`) ; **5 paquets existants étendus** ; rien de supprimé |
| Capacités | catalogue 11 → **14** (`context`, `overlays`, `storage`) ; méthodes ajoutées aux capacités existantes sans changer le protocole (**inchangé : 2**) |
| Manifeste | `manifestVersion: 2`, additif ; `trust` reste côté opérateur |
| Sécurité | iframe cross-origin = **seule** frontière réelle ; natif/WC = apps de première partie auditées uniquement |
| Outillage | CLI `egen` étendu (`create`, `check-app`, `manifest`, `sim`, `doctor`, `release-check`, `docs`), `createTestShell`, tests de types |
| Calendrier | Lot A (clore plan 18) → B (SDK 0.x public) → C (avancé) → D → E ; effort en tailles relatives |

**Décisions attendues de l'équipe** (détail en [`12`](12-EGEN-SDK-Decisions-and-Open-Questions.md)) : D-01 session, D-02 thème, D-04 vocabulaire, D-05 storage, D-06 intents, D-11 adaptateur Angular, D-12 articulation avec les adaptateurs natifs, D-15 nom de la façade.

**Limites de l'audit** (partie 12 des annexes, §3) : historique Git non analysé ; tests Luigi non exécutés ; `core-modular` non audité ; aucun test navigateur réel ; rendu des notifications du Core (XSS) non audité ; avis juridique non fourni.

---

## 2. Contexte et objectifs

ESM/EGEN est une plateforme frontend modulaire (React 18, Single-SPA, Module Federation, import maps, RxJS, paquets `@egen-civitas/*`) destinée à intégrer des applications indépendantes dans un environnement commun : natives, micro-frontends dynamiques, iframes autonomes, Web Components, applications externes versionnées, et applications capables de fonctionner **hors** ESM.

**Objectifs de la mission** : (1) comprendre Luigi dans sa réalité technique ; (2) comprendre ESM dans son état réel ; (3) spécifier un SDK qui offre une expérience développeur au moins aussi complète que Luigi, en préservant les choix propres à ESM ; (4) livrer un document de référence guidant l'implémentation fonctionnalité par fonctionnalité.

**Principes non négociables** (cahier §16.4) : le Shell ESM reste maître ; le SDK n'est pas un second Shell ; le SDK ne prend pas en charge le métier ; la sécurité backend reste autoritaire ; les mécanismes spécifiques ESM sont préservés. **Hors périmètre** : coder le SDK, modifier les dépôts, migrer.

---

## 3. Présentation de Luigi

Luigi (`luigi-project/luigi`) est un cadre de micro-frontends sous licence Apache-2.0 ; le dépôt déclare © SAP SE et contributeurs (`REUSE.toml`), et le pied de page du site officiel porte le copyright de la Linux Foundation Europe. Version analysée : **v2.33.0** (CHANGELOG, 2026-11-06), commit `089c1a7`.

| Brique | Rôle | Taille (fichiers / lignes js-ts-svelte) |
|---|---|---|
| **Luigi Core** (`core/`) | Application Svelte jouant le rôle de Shell : navigation, iframes, modales, alertes, auth, i18n, thème | `src` 91 / 23 206 |
| **Luigi Client** (`client/`) | Bibliothèque côté micro-frontend (`LuigiClient`) | `src` 10 / 2 398 |
| **Luigi Container** (`container/`) | Web Component `<luigi-container>` pour intégrer un micro-frontend **sans** Core dans une application hôte | `src` 16 / 2 964 |
| **Core modulaire** (`core-modular/`) | Nouvelle implémentation TypeScript du Core | `src` 55 / 10 974 (**non audité**) |
| **Support de frameworks** | `client-support-angular`, `client-support-ui5`, `testing-utilities` (`LuigiMockUtil`) | 67 / 1 667 |

Luigi **n'utilise pas Single-SPA** (seule mention : la FAQ le cite comme alternative, `docs/faq.md:86`). Son modèle est : une **configuration JavaScript centrale** décrit les nœuds de navigation ; le Core charge chaque nœud dans une **iframe** (ou un Web Component) ; le Client dans l'iframe parle au Core par `postMessage`. Détail : [`01`](01-Luigi-Architecture-Audit.md).

---

## 4. Architecture interne de Luigi

```
Luigi Core (Shell) ── postMessage {msg, …} (targetOrigin = origine de viewUrl) ──► iframe + Luigi Client
        └── import dynamique + customElements.define ─► Web Component (wc.LuigiClient = objet direct)
Application hôte ── <luigi-container> ── événements DOM (custom events + callbacks) ──► l'hôte décide
```

**Protocole** `[CODE]` : objets `{ msg: '<identifiant>', … }` ; l'énumération `LuigiInternalMessageID` compte 35 constantes (34 valeurs distinctes), complétées par quelques messages hors énumération (`luigi.navigation.splitview.*`, `luigi.fast-nav`, `luigi.current-locale-changed`, `luigi-client.inactive-microfrontend`). Familles : cycle de vie (`luigi.get-context`, `luigi.init`, `luigi.init.ok`, `luigi.navigate`, `luigi.navigate.ok`), authentification, navigation, paramètres, UX, `custom`, `storage`, erreurs.

**Validation** `[CODE]` : le **Core** n'accepte un message que si `event.source` est la `contentWindow` d'une iframe qu'il connaît **et** si l'origine correspond à `viewUrl` (`iframe-helpers.js:253-275`). Le **Client** ne vérifie que l'origine, et seulement après le premier `luigi.init` (`helpers.js:8-26`) ; il ne contrôle pas `event.source`.

**Container** : modèle **requête → événement DOM** : le conteneur ne décide de rien, il retransmet chaque demande du micro-frontend (navigation, alerte, stockage…) en `CustomEvent` à l'hôte, avec un callback quand une réponse est attendue (`container.service.ts:113-311`). C'est l'idée la plus transposable à ESM (`HostProviders`).

Détails et cartographie complète : [`01`](01-Luigi-Architecture-Audit.md).

---

## 5. Inventaire des fonctionnalités de Luigi

| Domaine | Fonctionnalités (source) |
|---|---|
| **Cycle de vie** | init/inactive/context listeners, handshake, `luigiClientInit`, version client |
| **Contexte** | contexte global/nœud, `getContext`, mise à jour par navigation ou `updateContextValues`, `authData`, `userSettings`, `clientPermissions` |
| **Navigation** | `navigate` chaînable (`fromContext`, `fromParent`, `withParams`, `withOptions`, `withoutSync`, `newTab`, `preserveQueryParams`), `pathExists`, `getCurrentRoute`, `hasBack`/`goBack`, vues préservées, *view groups*, **intents**, paramètres de nœud/chemin/recherche, ancre |
| **Surfaces** | modale (promesse), drawer, **split view** (poignée à événements) |
| **UX** | alertes (liens, `closeAfter`), confirmation (promesse), indicateur de chargement, backdrop, *dirty status*, locale, thème/variables CSS, F6 |
| **Communication** | messages personnalisés (écouteurs pré-déclarés côté Core), filtrage `skipEventsWhenInactive`, `publishEvent` (WC) |
| **Stockage** | `storageManager` (6 opérations, préfixe par hôte) |
| **Sécurité** | sandbox/allow configurables, `iframeCreationInterceptor`, `clientPermissions` (2 familles), cookies tiers |
| **Intégration** | iframe, Web Component, Container, Compound Container, Angular/UI5 (libs), React/Vue/Svelte/Next/JS (exemples) |
| **Config. Shell** | nœuds, `intentMapping`, `nodeAccessibilityResolver`, `visibleForFeatureToggles`, auth OAuth2/OIDC (plugins), i18n, thème, recherche globale |
| **Tests** | `LuigiMockUtil` (6 runners) |

Inventaire exhaustif des signatures : [`02`](02-Luigi-API-Complete-Inventory.md).

---

## 6. Analyse détaillée des API

Les signatures du Client sont recopiées de `client/luigi-client.d.ts` ; celles du Core par extraction des 14 fichiers `core-api/*.js` + documentation.

**Client** : ~30 fonctions + 4 gestionnaires. Exemple de signatures vérifiées :

```ts
addInitListener(initFn: (context: Context, origin?: string) => void, disableTpcCheck?: boolean): number
sendCustomMessage(message: object): void
linkManager().navigate(path, sessionId?, preserveView?, modalSettings?): void   // typage ; l'implémentation en a 6 (L8)
linkManager().openAsModal<T>(nodepath, modalSettings?): Promise<T>
uxManager().showAlert(settings: AlertSettings): Promise<Object>
storageManager().setItem(key: string, value: Object): Promise<void>
```

**Core (`Luigi.*`)** : `navigation()`, `ux()`, `i18n()`, `theming()`, `customMessages()`, `featureToggles()`, `globalSearch()`, `routing()`, `auth()`, `elements()`… — **équivalent programmatique de presque toute action du Client** : l'hôte peut agir sans micro-frontend.

**Container** : ~33 propriétés/méthodes, 35 événements publics (liste dans `02 §3.3`).

**Constats d'implémentation** `[CODE]` (à ne pas reproduire) : L1 code mort `waitForSyncResult` (référence `syncOperation` indéfini) ; L2 aucune temporisation sur les promesses du Client ; L3 une seule confirmation/modale en vol ; L4 le stockage refuse les valeurs *falsy* ; L5 sandbox par défaut permissif ; L6 pas de contrôle de `source` côté Client ; L7 jeton diffusé à toutes les iframes ; **L8 typage ≠ implémentation** (`navigate` : 4 paramètres typés, 6 réels, confirmé par la doc officielle).

---

## 7. Workflows de fonctionnement

Sur les 20 workflows demandés : **12 reconstitués**, **6 partiels** (init du Core, intents, notifications côté Core, thème, erreurs, destruction), **2 non vérifiés** (cycle de vie complet, mode autonome). Détail et diagrammes de séquence : [`03`](03-Luigi-Workflows-Analysis.md). Les trois plus structurants :

**Initialisation** : `luigi.get-context` (Client→Core) → `luigi.init` avec contexte sérialisé en JSON, `authData`, données internes (Core→Client, `targetOrigin` = origine de `viewUrl`) → le Client fixe le domaine du Core à partir de **l'origine du message reçu**, appelle ses écouteurs, répond `luigi.init.ok`. Sans Core, `addInitListener` n'est jamais appelé et aucune erreur n'est levée `[OBS]`.

**Navigation** : `luigi.navigation.open` → pour une navigation normale, le Core attend la confirmation de sortie (`dirty`), navigue et renvoie `luigi.navigate` ; pour modale/drawer/split view/nouvel onglet, il vérifie `pathExists`, gère « page introuvable », puis ouvre la surface ; la requête (`?query`) est retirée sauf pour les intents (`App.svelte:1393-1508`).

**Modale** : la promesse d'`openAsModal` est résolue à la fermeture ; `goBack(valeur)` renvoie la valeur au contexte précédent ; une seule modale en vol par Client.

---

## 8. Analyse des modes d'intégration de Luigi

### 8.1 Matrice de compatibilité (ce que chaque mode offre réellement)

Légende : ✓ présent `[CODE]` · ✓d présent selon la doc `[DOC]` · ~ partiel/différent · ✗ absent · ? non vérifié.

| Capacité | Iframe + Client | Web Component | Container (iframe) | Container (WC) | Angular (lib) | UI5 (lib) | React/Vue/Svelte/Next/JS |
|---|---|---|---|---|---|---|---|
| Poignée de main / `addInitListener` | ✓ | ✗ (contexte par propriété `context`, `LuigiElement.onContextUpdate`) | ✓ (désactivable `skipInitCheck`) | ✗ | ✓ | ✓ | ✓ (client simple) |
| Contexte et mise à jour | ✓ | ✓ | ✓ (`updateContext`) | ✓ | ✓ (`LuigiContextService`) | ✓ | ✓ |
| `linkManager` | ✓ | ~ **`Proxy` sur `Luigi.navigation()`** (API du Core directe ; `openAsModal` résout `{goBackValue}`) | ✓ (événements `navigation-request`…) | ✓ | ✓ + auto-routing | ✓ + auto-routing | ✓ |
| `uxManager` | ✓ | ~ **`Proxy` sur `Luigi.ux()`** | ✓ (événements, callbacks) | ✓ | ✓ | ✓ | ✓ |
| `storageManager` | ✓ | ✗ (« Web App API only » `[DOC]`) | ~ (événement `set-storage-request` : **l'hôte doit l'implémenter**) | ✗ | ✓ | ✓ | ✓ |
| Messages personnalisés | ✓ `sendCustomMessage` | ~ `publishEvent` (événement DOM) | ✓ (`custom-message`) | ✓ | ✓ | ✓ | ✓ |
| Thème / CSS | ✓ `getCSSVariables`/`applyCSS` | ✓ (même contexte) | ~ (hôte) | ~ | ✓ | ✓ | ✓ |
| Isolation JS | ✓ navigateur (si origine distincte) | **✗** (même contexte que le Core) | ✓ (iframe) | **✗** | ✓ | ✓ | ✓ |
| Fonctionnement **hors** Luigi | ✗ (non géré) | ✗ | n/a | n/a | ✗ | ✗ | ✗ |
| Démontré par du code du dépôt | ✓ (apps de test e2e) | ✓ (exemples/tests) | ✓ (tests, 9 fichiers) | ? | Lib + exemple | Lib + exemple | **Exemples présents, non exécutés** |

**Lecture** : la « compatibilité multi-framework » de Luigi repose sur **un client unique** + deux bibliothèques optionnelles ; ce qui est *démontré* se limite aux exemples du dépôt (`core/examples/` : angular, js, next, openui5, react, svelte, vue). Les modes WC offrent *plus de pouvoir* (API du Core) mais **aucune isolation**. Luigi n'offre pas le mode « autonome ».

### 8.2 Enseignements pour ESM

- Distinguer clairement **API portable** (iframe/WC/standalone) et **API de confiance** (même contexte JS).
- Le Container prouve qu'un **hôte quelconque** peut embarquer sans Shell : ESM l'a déjà (`esm-embed-host` + `HostProviders`).
- La surface API **varie selon le mode** chez Luigi (« Web App API only ») ; le SDK ESM doit la **rendre explicite et typée** (`UNSUPPORTED_IN_MODE`).

---

## 9. Audit de l'architecture ESM existante

Dépôts : `Frontend-esm-framework` (F, 29 paquets, MPL-2.0) et `Frontend-esm-core` (C, apps + docs d'intégration + outils). Détail : [`04`](04-ESM-Current-Architecture-Audit.md).

### 9.1 Voie native `[CODE]`
`routes.json` (`EgenAppRoutes` : `pages`, `extensions`, `modals`, `workspaces`, `frameworkRange`, `platforms`, `requiredCapabilities`, `backendDependencies`) → `registerApp` filtre la disponibilité (plateformes, capacités, `frameworkRange`) → `finishRegisteringAllApps` crée les conteneurs et appelle `registerApplication` (Single-SPA) → `loadLifeCycles` / `importDynamic` (Module Federation, exposition fixe `./start`). Services partagés : `esm-navigation`, `esm-context`, `esm-state`, `esm-extensions`, `esm-config`, `esm-feature-flags`, `esm-translations`, `esm-theme`, `esm-api`, `esm-offline`… Adaptateurs natifs : `esm-react-utils` (37 hooks `use*` exportés), `esm-vue-utils`, `esm-angular-utils` (basés sur le socle neutre `esm-integration-utils`).

### 9.2 Voie embarquée : SDK embed v2 `[CODE]`

| Paquet | Version | Rôle | Tests exécutés `[TEST]` |
|---|---|---|---|
| `esm-embed-protocol` | 0.5.0 | contrats, catalogue, RPC, manifeste (zéro dépendance) | 66/66 |
| `esm-embed-client` | 0.3.1 | `connectToEgen` + `/react` | 17/17 (`react.test.tsx` non exécuté) |
| `esm-embed-host` | 0.5.0 | `createEmbedHost`, `HostProviders` | 40/40 |
| `esm-embed-testing` | 0.5.0 | `createTestHost`, conformité, simulateur, `egen-embed-check` | 37/37 |

**Mécanique** : `hello` → `connect` → `port` (`MessagePort`) puis RPC (`req/res/sub/unsub/evt/ping/pong/bye`). Limites par défaut : 256 Kio, 100 req/s, 10 s, 100 abonnements, 1 000 évt/s, handshake 5 s, ping 30 s ; coupure à 2× le débit. **11 capacités** : `tenant`, `locale`, `navigation`, `config`, `telemetry`, `lifecycle` (accordées par défaut) ; `events`, `notifications`, `dialogs`, `flags`, `extensions` (à approuver). Capacités **retirées** : `session`, `permissions`, `theme`, `api`, `ai-tools`. Manifeste `egen-config.json` (`manifestVersion: 1`) ; approbation dans `external-apps.json` ; verrou SHA-256 ; `serve-prod` fusionne import map et registre.

### 9.3 Ce qu'ESM ne fait pas (état vérifié)
Modale/drawer/split view pilotés par l'app ; stockage délégué ; intents ; contexte métier partagé en embarqué ; thème relayé (volontaire) ; `egen create`/`check-app` ; adaptateurs Vue/Angular **pour l'embarqué** ; mode Web Component distinct ; multi-version d'une même app (G6).

### 9.4 Anomalies et dette (extrait)
E-1 `SDK_VERSION='0.0.0'` (`connect.ts:20`) · E-2 doc 17 périmée (12 capacités, pont 1.1) · E-3 doc 13 cite `esm-nextjs-utils` supprimé · E-5 double sens de « capability » · E-8 phases P6/P7/P8.4/P8.5/P8.9 non réalisées · scripts `*.tmp.mjs` à la racine du Core · écarts G2, G5, G6, G8, E3, E5–E7 déclarés par la doc 08.

---

## 10. Comparaison fonctionnelle et technique Luigi / ESM

44 fonctionnalités comparées ([`05`](05-Luigi-ESM-Comparative-Analysis.md)), statuts normalisés :

| Statut | Nb | Exemples |
|---|---|---|
| EXISTANT ET COMPLET | 10 | confirmation (`dialogs.confirm`), messages (`events`), drapeaux, iframe, container, tests |
| SPÉCIFIQUE À CONSERVER | 8 | handshake privé, garde de sortie *pull* (`canLeave`), permissions négociées, configuration opérateur, mode autonome |
| EXISTANT MAIS À AMÉLIORER | 3 | navigation interne, alertes, contributions d'extensions |
| EXISTANT MAIS À RESTRUCTURER | 1 | bibliothèques de support (3 adaptateurs natifs + 1 embarqué) |
| PARTIELLEMENT EXISTANT | 9 | contexte, paramètres, modale (natif seulement), localisation, télémétrie |
| ABSENT | 5 | `pathExists`/`getCurrentRoute`, options de navigation, stockage délégué, Web Components, `egen create` |
| À ÉTUDIER | 6 | intents, drawer, split view, F6, préchargement, cookies tiers |
| NON PERTINENT POUR ESM | 2 | jeton `authData`, thème relayé |

**Écarts de fond** : (1) *qui décide* — Luigi : le Core ; ESM : demandé ∩ approuvé ; (2) *transport* — `postMessage` à plat vs `MessageChannel` + RPC typé ; (3) *deux voies* vs une ; (4) vocabulaire ; (5) qualité des contrats (typage ≠ implémentation chez Luigi ; doc ≠ code chez ESM).

---

## 11. Besoins fonctionnels du SDK

Les besoins sont déduits de l'audit (parties 3 à 10), non d'une liste a priori. Priorité : **P0** fondation, **P1** prioritaire, **P2** avancé, **P3** complémentaire.

| # | Besoin | Origine de la preuve | Statut actuel | Priorité | Lot |
|---|---|---|---|---|---|
| N1 | Point d'entrée unique et détection du mode (`native`/`embedded`/`webcomponent`/`standalone`) | cahier §7.1 ; Luigi n'a pas le mode autonome | partiel (`connectToEgen` embarqué + client autonome) | P0 | B1 |
| N2 | Modèle d'erreur typé et stable (+ `UNSUPPORTED_IN_MODE`) | L2 (pas de timeout), E-2 | 9 codes fermés | P0 | B2 |
| N3 | Négociation, droits effectifs, refus motivés, `required` | ESM existant | **existant** | P0 | B1 |
| N4 | Navigation riche : options, `current`, `exists`, `back`, `canGoBack`, `link` | Luigi `linkManager` | `navigate(path)` seulement | P1 | B4 |
| N5 | Cycle de vie unifié : états, `onBeforeLeave`, `onClosing`, `onError` | Luigi n'a pas de destruction ; ESM `bye` | partiel | P1 | B5 |
| N6 | Événements : source non falsifiable, `once`, `request`, `define` | Luigi messages personnalisés | `publish`/`subscribe` | P1 | B6 |
| N7 | Notifications avec handle de fermeture ; `dialogs.alert` | Luigi `showAlert` | `show`/`confirm` | P1 | B7 |
| N8 | Localisation : `set`, repli, formatage | Luigi `setCurrentLocale` | `get`/`change` | P1 | B8 |
| N9 | Configuration : `getValue`, `environment`, versionnage | cahier §7.9 | `get`/`change` | P1 | B8 |
| N10 | Télémétrie/diagnostics : `error`, `trace`, `health`, `diagnose()` | cahier §7.12 | `log`/`metric` | P1 | B9 |
| N11 | Contexte explicite (canaux plafonnés), route courante | Luigi contexte ; règle d'or ESM | `tenant`/`locale` | P2 | C1 |
| N12 | Overlays (modale/drawer/panneau) à promesse toujours résolue | Luigi modale/drawer/split view, L3 | absent (embarqué) | P2 | C2 |
| N13 | Stockage délégué segmenté par tenant | Luigi `storageManager`, L4 | absent | P2 (D-05) | C3 |
| N14 | Intents | Luigi `navigateToIntent` | absent | P2 (D-06) | C4 |
| N15 | Extensions dynamiques, typologie, slot `dashboard` | cahier §7.8 | déclaratif existant | P2 | C5 |
| N16 | Révocation à chaud + journal d'audit | cahier §7.10 | absent | P2 | A6/C6 |
| N17 | Adaptateurs React, Vue, Svelte, Angular, JS, WC | cahier §8 | React seul (embarqué) | P1→P2 | B10/C7/C8 |
| N18 | CLI, gabarits, manifeste v2, `check-app` | cahier §10 | partiel | P1 | B3/B11 |
| N19 | Testing SDK multi-mode et tests de types | cahier §10.4 | `createTestHost` | P1 | A4/B12 |
| N20 | Documentation **générée** | E-2, E-3 | manuelle, périmée | P0 | A3 |

**Non-besoins assumés** : relai de jeton/identité/droits (Luigi L7, règle d'or) ; relai de variables CSS (D-02) ; pilotage fin de la split view (D-07) ; recherche globale ; paramètres utilisateur ; préchargement (natif = Single-SPA).

---

## 12. Spécification des API ESM

> **⚠ Spécification, pas implémentation.** Les signatures complètes, erreurs, limites et mappings par mode sont dans [`06`](06-EGEN-SDK-Functional-Specification.md) ; ci-dessous, la synthèse normative.

### 12.1 Cœur

```ts
connect(options: ConnectOptions): Promise<EgenApp>                 // NOUVEAU (EXISTANT : connectToEgen)
interface EgenApp { mode; connected; sdkVersion; protocol?; app; capabilities;
  has(id, method?); require(id);
  navigation; context; ux; events; lifecycle; storage; extensions; config; locale; flags; telemetry;
  diagnose(); close(); }
class EgenError extends Error { code; capability?; method?; retryable; cause? }
```
Codes : 9 existants + `NOT_FOUND`, `CANCELLED`, `QUOTA_EXCEEDED`, `UNSUPPORTED_IN_MODE` (code inconnu reçu ⇒ `INTERNAL`). Détection du mode (`auto`) : pont natif → élément WC → `window.parent !== window` → standalone.

### 12.2 Catalogue des capacités cibles (14)

| Capacité | Par défaut | Existant | Ajouts (même version) |
|---|---|---|---|
| `tenant@1`, `locale@1` | accordée | `get`, `change` | `locale.set` (grant), `fallbackChain`, `format.*` |
| `navigation@1` | accordée | `report`, `navigate(path)`, `setTitle`, `resize`, `goto` | `navigate(options)` → `NavigationResult`, `current`, `exists`, `back`, `canGoBack`, `intent`, `link` |
| `config@1` | accordée | `get`, `change` | `getValue`, `environment` |
| `telemetry@1` | accordée | `log`, `metric` | `error`, `trace`, `health` |
| `lifecycle@1` | accordée | `ready`, `canLeave`, `visibility`, `focus` | états, `onClosing`, `onError` |
| `events@1` | à approuver | `publish`, `sub` | `meta.source`, `once`, `request`, `define`, ciblage `to` |
| `notifications@1` | à approuver | `show` | `NotificationHandle.closed`, action → événement |
| `dialogs@1` | à approuver | `confirm` | `alert` (pas de `prompt`, anti-hameçonnage) |
| `flags@1` | à approuver | `isEnabled`, `change` | — |
| `extensions@1` | à approuver | `list` + déclaratif | `register`, `unregister`, `setEnabled` |
| **`context@1`** (nouveau) | à approuver | — | `route`, `channel(ns)` ; ≤ 8 Kio, ≤ 50 canaux, `core.*` lecture seule, non persistant |
| **`overlays@1`** (nouveau) | à approuver | — | `open`, `current`, `closeCurrent` ; **route interne uniquement**, un overlay par mode |
| **`storage@1`** (nouveau, D-05) | à approuver | — | `area('session'|'local')` ; clés `egen:<tenant>:<app>:…`, 1 Mio, purge |

### 12.3 Règles transversales
1. **Chemins internes uniquement** pour toute navigation/overlay. 2. **Aucune capacité ne renvoie identité, jeton, droits ou secret** (SEC-02). 3. **Promesses toujours résolues ou rejetées** (timeouts hérités : 10 s). 4. **Attribution** de toute surface (toast, dialogue, overlay) à l'app d'origine. 5. **Plafonds explicites** par capacité (taille, nombre, débit). 6. **Ajout de méthode = même version de capacité** ; changement incompatible = version suivante négociée.
7. **Compatibilité d'un SDK récent avec un Shell ancien** : refus propre à la négociation (`UNKNOWN`/`UNAVAILABLE`, `connection.ts:76`), `required` fait échouer `connect()`.

### 12.4 Particularités à retenir
- **Contexte** : pas de session (D-01) ; contexte métier explicite et plafonné.
- **Thème** : aucun relais ; option « mode clair/sombre en lecture seule » à arbitrer (D-02).
- **Garde de sortie** : modèle *pull* (`canLeave`) ; délai dépassé ⇒ sortie autorisée.
- **Overlays** : contraste direct avec Luigi (promesse unique L3, promesses pendantes L2).
- **Bus d'événements** : *Shell Event Bus* frontend, éphémère ; **distinct de l'EventBus backend d'EGEN**.

---

## 13. Architecture des adaptateurs

**Règle** : le cœur (L2) porte toute la logique ; un adaptateur ne fait que **brancher le cycle de vie du framework** (init, nettoyage, réactivité). Pas de duplication de logique métier du SDK (cahier §8).

| Cible | Paquet | Contenu | Init / nettoyage |
|---|---|---|---|
| **JS natif** | `@egen-civitas/sdk` | `connect()`, `EgenApp` (API impérative, `Unsubscribe`) | `await connect()` ; `app.close()` sur `pagehide` |
| **React** | `@egen-civitas/sdk/react` | `EgenProvider`, `useEgen`, `useEgenLocale`, `useEgenTenant`, `useEgenExtensions`, `useEgenNotify`, `useEgenEvent` (**EXISTANT dans `esm-embed-client/react`**) + `useEgenNavigation`, `useEgenOverlay`, `useEgenContext`, `useEgenStorage` (NOUVEAU) | `EgenProvider` connecte ; démontage ⇒ `close()` |
| **Vue** | `@egen-civitas/sdk/vue` | `createEgenPlugin`, `useEgen`, `useEgenLocale`, `useEgenEvent`… (refs) | plugin `app.use` ; `onScopeDispose` désabonne |
| **Svelte** | `@egen-civitas/sdk/svelte` | stores lisibles (`locale`, `tenant`, `mode`), actions | contexte Svelte ; `onDestroy` |
| **Angular** | `@egen-civitas/sdk-angular` (D-11) | `provideEgenApp()` (≠ `provideEgen` natif), `EgenService` à **signaux**, directives | `provideAppInitializer` ; `DestroyRef` |
| **Web Components** | `@egen-civitas/sdk` (sous-chemin `/web-component`) | contrat de propriété `egen`, utilitaires d'événements `egen:*` | `connectedCallback`/`disconnectedCallback` |

**Cohérence d'expérience** : mêmes noms de domaines (`navigation`, `context`, `ux`, `events`…), mêmes erreurs, mêmes états de cycle de vie dans tous les frameworks. **Peers optionnels** (modèle `esm-embed-client`, `peerDependenciesMeta`). **Articulation avec les adaptateurs natifs** (D-12) : `esm-react/vue/angular-utils` restent (riches, liés aux services du Shell) ; le SDK est **portable** ; noms distincts pour éviter les collisions (`provideEgen` existe déjà côté Angular natif).

---

## 14. Architecture des modes d'exécution

| Mode | Mécanisme | Isolation | Communication | Cycle de vie |
|---|---|---|---|---|
| **Native** | Single-SPA + Module Federation + import maps (`importDynamic`, `./start`) | **aucune** | appels directs via **pont natif** injecté (`Symbol.for('egen.sdk.bridge')`) | `bootstrap`/`mount`/`unmount` |
| **Embedded** | iframe + protocole v2 | **navigateur** si cross-origin | `MessageChannel` + RPC (limites, timeouts) | `hello→connect→port`, `ready`, `bye` |
| **Web Component** | module importé par le Shell, élément posé avec propriété `egen` | **aucune** | appels directs | `connectedCallback`/`disconnectedCallback` |
| **Standalone** | sans Shell | n/a | API locale (`history`, `localStorage`) ; reste `DENIED`/`UNSUPPORTED_IN_MODE` | états locaux |

**Autres modes examinés** (décision proposée) : *Module Federation sans Single-SPA* → ultérieur ; *cibles mobiles `android`/`ios`* (type `EgenTarget` déjà dans `esm-globals`) → futur (lot E) ; *iframe `srcdoc` / sandbox sans origine* → **non** (le canal et l'origine reposent sur une URL) ; *isolation par realm JS (ShadowRealm, Workers)* → **non pour l'instant** (technologie non stabilisée, aucun besoin identifié).

Le contrat SDK est **le même** ; seuls les **runtimes** diffèrent. Voir [`07`](07-EGEN-SDK-Technical-Architecture.md) §4.

---

## 15. Contrat des applications

Ce qu'une application **doit fournir** et **respecter**.

| Élément | Exigence | Mode |
|---|---|---|
| Manifeste `egen-config.json` | `manifestVersion` 1 ou 2, `name` unique, `version`, `route`, `capabilities` demandées, `sdk.range` (v2) | embarqué/WC |
| `routes.json` | `EgenAppRoutes` (`pages`, `extensions`, `frameworkRange`…) | natif (inchangé) |
| Point d'entrée | iframe : `url` ; natif : conteneur Module Federation exposant `./start` ; WC : élément personnalisé | selon mode |
| En-têtes | `Content-Security-Policy: frame-ancestors <origine du Shell>` ; `Referrer-Policy` | embarqué |
| Capacités | ne demander **que** ce qui est utilisé ; prévoir le refus (`DENIED`) | tous |
| Repli autonome | fonctionner sans Shell (`standalone`) ou signaler proprement | tous |
| Navigation | chemins internes ; `navigation.mode` (`none|history|hash`) déclaré | embarqué |
| Garde de sortie | répondre à `canLeave` dans 10 s | embarqué |
| Configuration | `config` publique ≤ 8 Kio, **sans secret** ; `configSchema` optionnel | tous |
| Backend | la sécurité métier est **côté backend** ; le SDK n'est pas une autorité | tous |
| Versions | déclarer `sdk.range` ; respecter la politique de dépréciation | tous |

Responsabilités : l'**opérateur** approuve (`grants`, `limits`, `trust`) ; le **Shell** applique ; l'**app** demande et se conforme ; le **SDK** transporte et valide.

---

## 16. Developer Experience

État actuel : gabarit `scaffold-app.py` fragile (E7), `egen-embed-check` et simulateur non intégrés au CLI, docs périmées, pas de journal RPC côté app, `SDK_VERSION` erroné. **Cible** ([`08`](08-EGEN-SDK-Developer-Experience.md)) : gabarits générés depuis des **apps de référence testées en CI** (react, vue, angular, svelte, vanilla, WC, standalone) ; simulateur de Shell avec panneau de capacités/journal RPC/boutons *revoke*, *host down*, *change locale* ; `EGEN_DEBUG=1` (journal **sans payload**) ; `app.diagnose()` ; documentation **générée depuis le catalogue** ; table de compatibilité SDK↔Shell↔protocole.

**Manifeste v2 (additif)** — champs nouveaux justifiés : `description` (revue opérateur), `publisher` (qui contacter), `integration` + `entry` (mode explicite, remplace l'implicite), `sdk.range` (refus propre), `provides.intents`, `configSchema` (erreurs d'opérateur), `locales` (repli). **Volontairement absents** : `trust` (autorité opérateur), « ressources » (aucun besoin identifié). `technology` : ajouter `svelte`, `vanilla` (D-03).

---

## 17. CLI et outillage

`egen` existe : `assemble`, `build`, `debug`, `develop`, `start`. **Ajouts proposés** (réutilisent `egen-embed-check`/`egen-embed-sim`) :

| Commande | Rôle |
|---|---|
| `egen create <nom> --framework … --integration …` | projet depuis gabarit, SDK installé, `egen-config.json` |
| `egen manifest init|validate|diff` | assistant, validation (`validateManifest`), revue de diff |
| `egen check-app [chemin|URL]` | contrôles natifs (G4) + embarqués + SEC-10 |
| `egen sim` | simulateur de Shell |
| `egen doctor` | versions, compatibilité, en-têtes, mode détecté |
| `egen release-check` | manifeste = verrou, version SDK ≥ plancher, conformité verte |
| `egen docs` | référence d'API générée depuis `CAPABILITIES` |

`@egen-civitas/create-app` (optionnel) = lanceur `npm create`.

---

## 18. Testing SDK

Existant `[CODE][TEST]` : `createTestHost`, conformité, `egen-embed-check`, `egen-embed-sim` (37 tests ; 160 sur l'ensemble des 4 paquets embed). **Extension** : `createTestShell({mode, manifest, grants})` → `{ app, calls, provide(), grant(), revoke(), emit.*, hostDown(), advance(ms), openOverlays() }` ; `runConformance(factory)` **réutilisable pour chaque mode** ; tests de types (évite L8) ; flood/taille/`__proto__`/mauvaise origine ; app de référence par framework ; **Playwright sur simulateur et Core (à créer, E-8)**. Runners : Vitest d'abord, Jest/Playwright via adaptateurs fins. Détail : [`08`](08-EGEN-SDK-Developer-Experience.md) §6.

---

## 19. Sécurité et gouvernance

Résumé de [`09`](09-EGEN-SDK-Security-Model.md). **Principe** : distinguer frontières réelles et conventions ; **la sécurité backend reste autoritaire**.

| Mode | Frontière réelle | Conséquence |
|---|---|---|
| Embedded cross-origin | politique de même origine + sandbox + **table de dispatch fermée** | mode par défaut des apps **externes/tierces** |
| Embedded même origine | **aucune** (`allow-scripts allow-same-origin` ; avertissement de l'hôte) | à éviter |
| Native / WC | **aucune** (même realm) | **première partie auditée uniquement** |
| Standalone | n/a | — |

**Déjà en place `[CODE]`** (S1–S16) : canal privé, nonce, source+origine, jamais `targetOrigin '*'`, table fermée, droits effectifs, validation d'arguments, limites + coupure à 2×, ping, listes blanches `sandbox`/`allow`, navigation interne seulement, pas de relai d'identité, extensions bornées (≤ 20, meta ≤ 4 Kio, icône même origine), verrou SHA-256, attribution + dédoublonnage 5 s, `sensitiveParams`, avertissement même origine. **À ajouter** : CSP `frame-ancestors` vérifiée, purge inter-tenants, audit sans payload, révocation à chaud, provenance npm/SBOM, intégrité des artefacts natifs (à vérifier selon navigateurs), texte seul pour toute modale/notification (**rendu du Core non audité**). **Exigences testables** : SEC-01 à SEC-11. **Gouvernance** : cycle candidature → revue → approbation → verrou → publication → surveillance → révocation ; `trust` **opérateur uniquement** (D-16).

---

## 20. Architecture cible

```
App (React · Vue · Angular · Svelte · JS · WC)
  L3 Adaptateurs (sous-chemins de @egen-civitas/sdk ; sdk-angular à part si D-11)
  L2 Façade @egen-civitas/sdk : connect(), EgenApp, erreurs, détection de mode
  L1 Runtimes : embedded (esm-embed-client) · native (pont) · webcomponent · standalone
  L0 Contrats : @egen-civitas/esm-embed-protocol (types, catalogue, validateurs, manifeste)
        │ embedded : MessageChannel (RPC v2)                │ native/WC : appels directs
        ▼                                                    ▼
Shell ESM (maître) : esm-embed-host + HostProviders (Core) · pont natif · registre opérateur
```

| Paquet | Statut | Rôle |
|---|---|---|
| `esm-embed-protocol` | existant, étendu | contrat unique (11→14 capacités, manifeste v2) |
| `esm-embed-client` | existant, conservé | moteur du runtime embarqué ; `/react` conservé |
| `esm-embed-host` | existant, étendu | `HostProviders` + `context`, `overlays`, `storage`, `audit?` |
| `esm-embed-testing` | existant, étendu | `createTestShell`, conformité par mode |
| `esm-integration-utils` | existant, étendu | **pont natif** |
| **`@egen-civitas/sdk`** | **nouveau** | façade + adaptateurs |
| `@egen-civitas/sdk-angular` | nouveau (D-11) | adaptateur Angular |
| `@egen-civitas/create-app` | optionnel | lanceur |
| `egen` (CLI) | existant, étendu | `create`, `check-app`, `manifest`… |

**Règles** : `sdk → esm-embed-client → protocol` (jamais l'inverse) ; `sdk` n'importe aucun `esm-*` natif (pont injecté) ; pas de cycle ; **SDK frontend ≠ registre d'apps ≠ runtime d'intégration ≠ services backend** ; SDK ≠ second Shell. **Versionnement** : SemVer ; protocole entier (2 inchangé) ; versions par capacité ; `manifestVersion` ; `sdkVersion` dérivé du `package.json` ; dépréciation ≥ 2 mineures **et** ≥ 6 mois. **Distribution** : npm `@egen-civitas` (provenance), ESM seul, `exports` typés. Détail : [`07`](07-EGEN-SDK-Technical-Architecture.md).

---

## 21. Exemples complets

[`10`](10-EGEN-SDK-Examples-and-Usage.md) contient les **15 exemples** demandés, cohérents entre eux (application fictive `dossier-app`, même manifeste v2, mêmes grants) : React, Vue, Angular, JS natif, iframe, Web Component, standalone, navigation, contexte, événements, notification, modale, extensions, capacités, erreurs+lifecycle. Chaque exemple donne manifeste/approbation, installation, initialisation, code, intégration, fonctionnement, nettoyage et erreurs possibles ; les appels sont annotés `// EXISTANT` (vérifié) ou `// NOUVEAU` (proposé). **Aucun exemple n'a été exécuté** (API non implémentée). Svelte : adaptateur spécifié, exemple à ajouter avec l'adaptateur.

---

## 22. Licences et réutilisation du code Luigi

> Analyse **technique**, pas un avis juridique ; validation par un juriste avant toute reprise de code.

### 22.1 Faits vérifiés
| Objet | Licence | Preuve |
|---|---|---|
| Luigi (dépôt) | **Apache License 2.0**, © 2020 SAP SE or an SAP affiliate company and Luigi contributors | `LICENSE` ; `REUSE.toml` (`path="**"`) ; `LICENSES/Apache-2.0.txt` |
| Paquets Luigi | champ `license: Apache-2.0` pour `client`, `testing-utilities`, `client-support-ui5`, projet `client-support-angular` ; **absent** de `core`, `container`, `core-modular` (licence par le dépôt) | `package.json` |
| Dépendances runtime Luigi | **aucune** déclarée pour `core`, `client`, `container`, `core-modular`, `testing-utilities` ; `client-support-ui5` : 1 ; Angular : 1 (+ peers) | `package.json` (dépendances transitives **non** analysées) |
| Fichier `NOTICE` | **aucun** trouvé | recherche dans le dépôt |
| ESM (framework + core) | **MPL-2.0** (65 `package.json`) ; `LICENSE` « Incompatible With Secondary Licenses » ; section **Healthcare Disclaimer** ; `THIRD_PARTY_NOTICES.md` (shadcn/ui MIT, Radix MIT, lucide ISC…) | `LICENSE`, `THIRD_PARTY_NOTICES.md` |
| Code Luigi dans ESM | **aucun** (les seules occurrences de « luigi » sont des données de test) | recherche dans les deux dépôts |
| Marque « Luigi » | politique de marque de la Linux Foundation Europe (pied de page du site officiel) | site officiel |

### 22.2 Obligations de l'Apache-2.0 en cas de reprise de code
(1) fournir une copie de la licence ; (2) conserver les avis de droit d'auteur, de brevet, de marque et d'attribution ; (3) signaler les fichiers modifiés ; (4) reprendre le contenu d'un éventuel `NOTICE` (aucun ici) ; (5) la licence ne concède **aucun droit de marque** ; (6) clause de résiliation des droits de brevet en cas de litige.
**Compatibilité** : des fichiers Apache-2.0 peuvent coexister avec du code MPL-2.0 dans un même projet (le copyleft MPL est **au niveau du fichier**) ; les fichiers repris **gardent** leur licence et leurs en-têtes ; ESM dispose déjà du mécanisme `THIRD_PARTY_NOTICES.md`. À valider juridiquement, notamment l'effet du *Healthcare Disclaimer* d'ESM sur un SDK publié (D-19).

### 22.3 Stratégie par composant
| Composant Luigi | Réutilisable ? | Adapter ? | Réimplémenter ? | Spécifique ESM |
|---|---|---|---|---|
| Client (`lifecycleManager`, `linkManager`, `uxManager`, `storageManager`) | Non recommandé : protocole et sécurité incompatibles (L6, L7) | Non | **Oui**, à partir des comportements documentés | handshake, RPC, capacités |
| Typage `luigi-client.d.ts` | Non (L8) | — | Oui (types générés du catalogue) | catalogue de capacités |
| Container (modèle requête→événement) | Non (couplé au protocole Luigi) | **Idée** reprise | Déjà couvert par `HostProviders` | `esm-embed-host` |
| `LuigiMockUtil` | Non | — | Non nécessaire | `esm-embed-testing` |
| Concepts d'API (navigation chaînable, modale à promesse, intents) | n/a (concepts) | — | **Oui** (noms propres à ESM ; pas de copie de texte/code) | `overlays`, `navigation.intent` |
| Documentation | Ne pas copier | — | Rédiger en propre | docs générées |
| Nom « Luigi » | Ne pas l'utiliser dans les noms de produit | — | — | « EGEN … » |

**Recommandation** : **réimplémentation indépendante** ; **zéro copie de code**. Un seul point de vigilance : éviter de calquer à l'identique noms et textes de documentation au-delà de ce qui est conceptuellement nécessaire.

---

## 23. Plan de migration

Principes ([`11`](11-EGEN-SDK-Migration-and-Roadmap.md)) : pas de réécriture brutale ; additif d'abord ; coexistence ≥ 2 mineures et ≥ 6 mois ; les apps existantes migrent quand elles le veulent ; **terminer le plan 18 avant d'étendre**.

| De (actuel) | Vers (cible) | Stratégie |
|---|---|---|
| `connectToEgen` / `EgenClient` | `connect` / `EgenApp` | alias + avertissement console unique (dev) |
| Manifeste v1 | v2 | validation des deux ; `check-app` signale |
| 11 capacités | 14 | nouvelles entrées du catalogue ; refus propre côté Shell ancien |
| Adaptateurs natifs | inchangés | coexistence documentée (D-12) |
| Docs manuelles | docs générées | A3 |
| `SDK_VERSION` figé | dérivé du `package.json` | A2 |
| Apps pilotes en voie embarquée | migrées et testées en navigateur | A1 (P6, P7) |

Tests de compatibilité en CI : *(SDK n−1, Shell n)* et *(SDK n, Shell n−1)*.

---

## 24. Roadmap de développement

Effort : S (<1 sem.), M (1–3), L (3–8), XL (>8) — **ordre de grandeur indicatif**, sans estimation de capacité d'équipe.

| Lot | Contenu | Effort cumulé |
|---|---|---|
| **A — Fondations indispensables** | A1 clore plan 18 (P6, P7 Playwright + sécurité, P8.x) · A2 `sdkVersion` + nettoyage E-2/E-3/E-4 · A3 doc générée · A4 tests de types + conformité multi-runtime · A5 trancher D-04/D-15 · A6 `audit?` | L |
| **B — Prioritaire (SDK 0.x public)** | B1 façade `connect`/`EgenApp` (+ alias) · B2 erreurs · B3 manifeste v2 · B4 navigation étendue · B5 lifecycle · B6 événements · B7 notifications · B8 locale/config · B9 télémétrie · B10 adaptateurs React/Vue/vanilla · B11 CLI (`check-app`, `manifest`, `create`) · B12 `createTestShell` + Playwright | XL |
| **C — Avancé** | C1 `context` · C2 `overlays` · C3 `storage` (D-05) · C4 intents (D-06) · C5 extensions dynamiques + `dashboard` · C6 révocation à chaud · C7 adaptateurs Angular/Svelte · C8 mode WC + pont natif | XL |
| **D — Complémentaire** | `ux.busy`, touches (F6), `core(key)`, `doctor`, `release-check`, `docs`, `create-app` | M |
| **E — Futur** | signature de manifestes, registre multi-version (G6), cookies tiers (D-10), split view fine (D-07), cibles `android`/`ios` | — |

**Risques principaux** : étendre sans clore P6/P7 (élevé) ; dérive doc/code (élevé) ; surface qui grossit vers un « second Shell » (élevé) ; perception du natif comme « sûr » (élevé) ; dépendance à une seule personne (élevé) ; Angular Package Format (moyen).

---

## 25. Critères d'acceptation

**Fonctionnels**
- F1. Toute app v1 (`connectToEgen`) fonctionne **sans changement** face au SDK et au Shell récents.
- F2. Les 14 capacités ont : descripteur versionné, validateurs, provider hôte, test de conformité, doc générée, exemple exécuté en CI.
- F3. `dossier-app` (exemple `10 §0`) en React **et** Vue : embarqué + autonome, conformité verte.
- F4. Parité visée avec Luigi sur navigation (intents inclus), surfaces (alerte, confirmation, overlays), messages, contexte explicite, tests — **sans** relai de jeton ni de thème.

**Sécurité** — SEC-01 à SEC-11 vérifiées par des tests ; aucun `postMessage '*'` après handshake ; aucune capacité ne renvoie identité/jeton/droits ; purge inter-tenants testée ; texte seul pour toute surface du Shell (rendu du Core audité).

**Qualité** — tests de types ; tests Playwright sur simulateur **et** Core ; matrice (SDK n−1/Shell n) et (SDK n/Shell n−1) ; couverture d'attaque : mauvaise origine/nonce, flood, taille, `__proto__`.

**Developer Experience** — app React embarquée visible dans le simulateur en < 10 min (critère proposé) ; `egen check-app` couvre les contrôles G4 ; doc API générée, divergence ⇒ CI rouge ; chaque gabarit passe `runConformance`.

**Documentation** — plus aucun écart connu (E-2, E-3, E-4) ; table de compatibilité publiée à chaque version.

**Fin de mission d'audit** (cahier §19) : voir `PROGRESS.md` ; les limites déclarées sont en [`12`](12-EGEN-SDK-Decisions-and-Open-Questions.md) §3.

---

## 26. Glossaire

| Terme | Définition |
|---|---|
| **Shell** | Application hôte ESM, maître de l'environnement (navigation, UI partagée, droits) |
| **SDK** | Interface d'intégration destinée aux applications ; ni Shell, ni registre, ni backend |
| **Capacité (capability, SDK)** | Fonctionnalité nommée et versionnée que l'app peut **demander** au Shell (11 existantes, 14 cibles) |
| **Platform feature** | Capacité de plateforme native d'`esm-globals` (`session`, `camera`…) ; proposé d'être ainsi nommée (D-04) |
| **Grant** | Droit approuvé par l'opérateur pour une capacité, avec configuration (motifs, slots, limites) |
| **Droits effectifs** | *Demandé ∩ approuvé* (`effectiveGrants`) |
| **Embedded (embarqué)** | App autonome dans une iframe, parlant au Shell via le protocole v2 |
| **Native (natif)** | Bundle Module Federation enregistré dans Single-SPA, même contexte JS que le Shell |
| **Standalone (autonome)** | App fonctionnant hors Shell (client `connected:false`) |
| **Handshake** | `hello` → `connect` → `port` : établissement du canal privé |
| **`MessageChannel`** | Canal `postMessage` privé entre deux contextes, transféré lors du handshake |
| **RPC** | Appels `req/res`, abonnements `sub/evt`, battement `ping/pong`, `bye` |
| **Manifeste** | `egen-config.json` publié par l'app (demandes) ; non autoritaire |
| **`external-apps.json`** | Registre opérateur (autoritaire) ; verrou `external-apps.lock.json` (SHA-256) |
| **Slot d'extension** | Point d'insertion du Shell recevant des contributions (`topbar-nav-slot`…) |
| **Overlay** | Surface du Shell (modale, drawer, panneau) affichant une **route interne** |
| **Shell Event Bus** | Bus d'événements frontend éphémère ; **≠ EventBus backend** |
| **Règle d'or** | Le SDK ne relaie que ce dont le Core est lui-même la source (pas d'identité, droits, thème, API) |
| **Intent** | Navigation sémantique `objet-action` résolue par le Shell |
| **Luigi Core / Client / Container** | Shell, bibliothèque micro-frontend, Web Component d'embarquement de Luigi |
| **`[CODE]` `[DOC]` `[TEST]` `[OBS]` `[PROPOSÉ]`** | Niveaux de preuve (voir en-tête) |

---

## 27. Références techniques

Toutes les sources, avec **liens permanents** (commit figé), sont dans [`SOURCES.md`](SOURCES.md). Synthèse :

- **Luigi** : <https://github.com/luigi-project/luigi> @ `089c1a73ad8c5aea790cc9efdb3f258277137141` (v2.33.0) ; documentation : <https://docs.luigi-project.io/docu-microfrontend/docs/docs> (page `luigi-client-api` récupérée et recoupée).
- **ESM framework** : <https://github.com/amourgit/Frontend-esm-framework> @ `a953cfaaf440a5408e60c36f24fa9040ff01cded`.
- **ESM core** : <https://github.com/amourgit/Frontend-esm-core> @ `08c3a29343e26aeae4ba13fb571c283882b7a8b8` (docs `docs/integration-apps/00…18`).
- **Annexes** : [`01`](01-Luigi-Architecture-Audit.md) · [`02`](02-Luigi-API-Complete-Inventory.md) · [`03`](03-Luigi-Workflows-Analysis.md) · [`04`](04-ESM-Current-Architecture-Audit.md) · [`05`](05-Luigi-ESM-Comparative-Analysis.md) · [`06`](06-EGEN-SDK-Functional-Specification.md) · [`07`](07-EGEN-SDK-Technical-Architecture.md) · [`08`](08-EGEN-SDK-Developer-Experience.md) · [`09`](09-EGEN-SDK-Security-Model.md) · [`10`](10-EGEN-SDK-Examples-and-Usage.md) · [`11`](11-EGEN-SDK-Migration-and-Roadmap.md) · [`12`](12-EGEN-SDK-Decisions-and-Open-Questions.md).
