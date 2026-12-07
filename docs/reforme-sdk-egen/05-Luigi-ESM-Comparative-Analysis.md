> **Note du 7 décembre 2026 (ADR-21).** Document d'audit : il décrit l'état du code **avant** le retrait du système tenant (paquet `esm-tenant`, capacité embed `tenant`, en-tête `X-Tenant-ID`). Ces éléments sont supprimés ; le catalogue embed compte désormais **10 capacités**. Les mentions de « tenant » ci-dessous sont conservées à titre historique.

# 05 — Comparaison fonctionnelle et technique Luigi / ESM

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Faits Luigi : [`01`](01-Luigi-Architecture-Audit.md), [`02`](02-Luigi-API-Complete-Inventory.md), [`03`](03-Luigi-Workflows-Analysis.md). Faits ESM : [`04`](04-ESM-Current-Architecture-Audit.md).
> **Règle** : aucune ligne ne déclare une fonctionnalité ESM « existante » sans fichier du dépôt cité en `04`. Aucune recommandation de suppression de composant ESM n'est formulée.

## 1. Synthèse chiffrée (44 fonctionnalités comparées)

| Statut | Nombre |
|---|---|
| EXISTANT ET COMPLET | 10 |
| EXISTANT MAIS À AMÉLIORER | 3 |
| EXISTANT MAIS À RESTRUCTURER | 1 |
| PARTIELLEMENT EXISTANT | 9 |
| ABSENT | 5 |
| À ÉTUDIER | 6 |
| NON PERTINENT POUR ESM | 2 |
| SPÉCIFIQUE À CONSERVER | 8 |

**Lecture** : ESM est **en avance sur Luigi** pour la sécurité du canal, la négociation de capacités, la gouvernance et le test (statuts « spécifique à conserver » / « complet »). ESM est **en retard** sur l'**interaction avec le Shell** côté application embarquée : navigation riche, modales/drawers/split view, intents, stockage, localisation active, contexte de navigation.

## 2. Matrice détaillée

| # | Domaine | Fonctionnalité Luigi | Référence Luigi | Équivalent ESM (vérifié) | Statut | Justification technique | Stratégie licence/réutilisation |
|---|---|---|---|---|---|---|---|
| 1 | Cycle de vie | Poignée de main Client↔Core | `lifecycleManager.js:103-150` | `connectToEgen` + `hello/connect/port` (`esm-embed-client/src/connect.ts`, `esm-embed-protocol`) | **SPÉCIFIQUE À CONSERVER** | Canal privé `MessagePort`, nonce, origine+source vérifiées, repli autonome ; plus strict que Luigi (L6). Rien à reprendre. | Spécifique ESM |
| 2 | Cycle de vie | Écouteurs init / contexte / inactif | `luigi-client.d.ts` `addInitListener`, `addContextUpdateListener`, `addInactiveListener` | `lifecycle.ready`, événements `lifecycle.visibility/focus` ; natif : cycles Single-SPA | **PARTIELLEMENT EXISTANT** | Pas d'écouteur « contexte mis à jour » générique en embarqué (seulement `change` sur `tenant`/`locale`/`config`). | Réimplémentation |
| 3 | Cycle de vie | Garde de sortie (modifications non enregistrées) | `setDirtyStatus` → `getUnsavedChangesModalPromise` (`App.svelte`) | `lifecycle.canLeave` (hôte→app, `capabilities.ts:182`) | **SPÉCIFIQUE À CONSERVER** | Modèle *pull* (le Shell interroge) plus sûr que le *push* d'un drapeau ; à conserver. | Spécifique ESM |
| 4 | Cycle de vie | Démontage / destruction explicite | aucun hook Client (`03 §11`) | Natif : `unmount` Single-SPA ; embarqué : `bye` | **EXISTANT ET COMPLET** | ESM couvre mieux que Luigi. | Spécifique ESM |
| 5 | Contexte | Contexte global/nœud transmis au micro-frontend | `getContext`, `luigi.init` | Natif : `esm-context` ; embarqué : `locale.get`, `config.get` | **PARTIELLEMENT EXISTANT** | Pas de contexte *métier* transmis par le Shell en embarqué (volontaire : `events`/URL). À spécifier explicitement (§7.3 du cahier). | Réimplémentation |
| 6 | Contexte | Mise à jour de contexte (`updateContext`, `luigi.navigate`) | `container-api.ts:20-46` | Événement `change` des capacités | **PARTIELLEMENT EXISTANT** | Granularité par capacité, pas par objet de contexte. | Réimplémentation |
| 7 | Contexte | Jeton / `authData` | `App.svelte:157-168` | Retiré (`REMOVED_CAPABILITIES`, `session`) | **NON PERTINENT POUR ESM** | Contredit la règle d'or : l'identité vient de Keycloak/backends, jamais relayée. | Ne pas reprendre |
| 8 | Contexte | Paramètres de nœud / de chemin / de recherche, ancre | `getNodeParams`, `getPathParams`, `addCoreSearchParams`, `setAnchor` | `navigation.report(path, …)` (chemin interne) | **PARTIELLEMENT EXISTANT** | La requête est portée par le chemin ; pas de lecture/écriture permissionnée des paramètres du Shell. | Adaptation (modèle `clientPermissions.urlParameters`) |
| 9 | Navigation | Navigation interne / vers une autre app | `linkManager().navigate` | `navigation.navigate(path)` ; natif `navigate({to})` | **EXISTANT MAIS À AMÉLIORER** | Pas d'options (`replace`, modale…), pas de retour de statut, pas de `fromContext`/`withParams`. | Réimplémentation |
| 10 | Navigation | `pathExists`, `getCurrentRoute`, `hasBack/goBack` | `linkManager.js:388-530` | `navigation.report` (app→Shell) uniquement | **ABSENT** | Aucune lecture de la route courante ni de l'existence d'une route depuis l'app. | Réimplémentation |
| 11 | Navigation | Intents (`navigateToIntent`, `intentMapping`) | `docs/advanced-scenarios.md:139` | — | **À ÉTUDIER** | Découplage fort entre apps ; nécessite un registre sémantique côté Shell. Dépend de la décision D-06. | Réimplémentation |
| 12 | Navigation | Nouvel onglet, `withoutSync`, historique | `App.svelte:1401-1464` | `navigation.navigate` (pas d'option) | **ABSENT** | Utile pour apps embarquées dont l'URL interne doit rester synchronisée. | Réimplémentation |
| 13 | Navigation | Vues préservées / view groups / préchargement | `preserveView`, `viewGroupSettings` | Natif : montage Single-SPA ; embarqué : rien | **À ÉTUDIER** | Valeur surtout performance ; non prioritaire. | Réimplémentation |
| 14 | UX | Alertes | `uxManager().showAlert` | `notifications.show` | **EXISTANT MAIS À AMÉLIORER** | Existe avec attribution, débit limité, dédoublonnage 5 s ; manque liens d'action et retour de fermeture (promesse `dismissKey`). | Spécifique + adaptation de l'idée |
| 15 | UX | Confirmation | `showConfirmationModal` | `dialogs.confirm` | **EXISTANT ET COMPLET** | Équivalent fonctionnel, borné (titre ≤200, message ≤2000). | Spécifique ESM |
| 16 | UX | Modale pilotée par l'app | `openAsModal` (promesse) | Natif : `registerModal` (modales *du Shell/apps natives*) ; embarqué : aucune | **PARTIELLEMENT EXISTANT** | Existe pour la voie native, absent pour l'embarqué. | Réimplémentation |
| 17 | UX | Drawer | `openAsDrawer` | Natif : `registerToolWindow`, `SHELL_RAIL_*_SLOT` | **À ÉTUDIER** | Concept proche (panneaux) mais modèle différent ; à cadrer avec les extensions. | Réimplémentation |
| 18 | UX | Split view | `openAsSplitView`, `splitViewHandle.js` | Natif : workspaces (`registerWorkspace`) | **À ÉTUDIER** | Workspaces ≈ split view ; pas d'API embarquée. | Réimplémentation |
| 19 | UX | Indicateur de chargement | `showLoadingIndicator` | `lifecycle.ready` signale la fin de chargement | **PARTIELLEMENT EXISTANT** | Pas de contrôle fin pendant l'usage. | Réimplémentation |
| 20 | UX | Thème / variables CSS | `getCSSVariables`, `applyCSS`, `Luigi.theming()` | `esm-theme` natif ; capacité `theme` **retirée** du protocole embed | **NON PERTINENT POUR ESM** | Décision délibérée (doc 17 §2). À réarbitrer seulement via une source de thème, pas un relais (D-02). | Ne pas reprendre en l'état |
| 21 | UX | Navigation clavier (F6) | `enableF6NavigationForwarding` | — | **À ÉTUDIER** | Accessibilité des iframes ; à étudier avec le Shell. | Adaptation |
| 22 | Communication | Messages personnalisés | `sendCustomMessage`, `customMessagesListeners` | `events.publish` + abonnements (`sub`), sujets validés | **EXISTANT ET COMPLET** | Plus sûr : sujets normalisés, grant requis, limites 1 000 évt/s. Luigi exige des écouteurs *pré-déclarés* côté Core. | Spécifique ESM |
| 23 | Communication | Corrélation, délais, limites | absents côté Client (`01 L2`) | `rpc.ts` : `id`, `callTimeoutMs`, `maxMessageBytes`, `requestsPerSecond` | **SPÉCIFIQUE À CONSERVER** | ESM largement supérieur. | Spécifique ESM |
| 24 | Communication | Version de protocole | `clientVersion` dans `luigi.get-context` | `protocols`, `version` par capacité, `negotiate` | **EXISTANT ET COMPLET** | Couvre la compatibilité ; reste `SDK_VERSION='0.0.0'` (E-1) à corriger. | Spécifique ESM |
| 25 | Stockage | StorageManager délégué | `storageManager.js`, `storage-helper.js` | Natif : `esm-state` (`storageType`) ; embarqué : stockage propre à l'origine de l'iframe | **ABSENT** | Aucun stockage délégué en embarqué ; l'isolation par origine d'iframe existe déjà. Pertinence à arbitrer (D-05). | Réimplémentation |
| 26 | Permissions | `clientPermissions` par nœud | `routing-helpers.js:529-548` | Catalogue de capacités + grants opérateur (`effectiveGrants`) | **SPÉCIFIQUE À CONSERVER** | Modèle ESM négocié, versionné, traçable ; Luigi ne couvre que `changeCurrentLocale` et `urlParameters`. | Spécifique ESM |
| 27 | Permissions | Visibilité de nœuds / accès (`nodeAccessibilityResolver`, `visibleForFeatureToggles`) | `docs/navigation-parameters-reference.md` | `privileges`, `displayExpression`, `featureFlag` sur extensions/pages | **EXISTANT ET COMPLET** | Équivalent côté Shell ; contrôle UX seulement, la sécurité reste backend. | Spécifique ESM |
| 28 | Configuration | Configuration centrale JS (`Luigi.setConfig`) | `core/src/core-api/luigi.js` | `external-apps.json` + `egen-config.json` + verrou SHA-256 | **SPÉCIFIQUE À CONSERVER** | Modèle déclaratif/opérateur ; plus gouvernable. | Spécifique ESM |
| 29 | Configuration | Configuration lue par l'app | — | `config.get` (+ `change`) | **EXISTANT ET COMPLET** | Absent chez Luigi ; ESM fournit. | Spécifique ESM |
| 30 | Localisation | Langue active / changement | `getCurrentLocale/setCurrentLocale`, `Luigi.i18n()` | `locale.get` + `change` ; natif `esm-translations` | **PARTIELLEMENT EXISTANT** | Pas de *changement* de langue depuis l'app embarquée ni de ressources de traduction partagées. | Réimplémentation |
| 31 | Drapeaux | Feature toggles | `getActiveFeatureToggles` | `flags.isEnabled` + `change` ; natif `esm-feature-flags` | **EXISTANT ET COMPLET** | Équivalent. | Spécifique ESM |
| 32 | Extensions | Contributions au Shell | `compound`, `topNav`, `category` (configuration du Shell) | `extensions[]` du manifeste + slots (`TOPBAR_SLOT`, `SHELL_RAIL_*`, `STAGGERED_MENU_SLOT`), `extensions.list` | **EXISTANT MAIS À AMÉLIORER** | Modèle déclaratif existant ; à étendre (pages, routes, commandes, widgets) et à valider par slot. | Spécifique ESM |
| 33 | Extensions | Compound Container (plusieurs MF dans une vue) | `luigi-compound-container` | Extension slots (natif) | **PARTIELLEMENT EXISTANT** | Natif oui ; embarqué non. | Réimplémentation |
| 34 | Intégration | Iframe | `createIframe`, `sandbox`, `allowRules` | Hôte embed + manifeste `iframe.{sandbox,allow}` ∩ grants | **EXISTANT ET COMPLET** | Listes blanches strictes ; plus sûr (L5). | Spécifique ESM |
| 35 | Intégration | Web Components | `luigi-element.js`, `web-components.js` | Aucun mode d'intégration d'app externe par WC | **ABSENT** | Voulu par le cahier (§9.3) ; nécessite un adaptateur de cycle de vie. | Réimplémentation |
| 36 | Intégration | Container embarquable hors Core | `luigi-container` | `esm-embed-host` + `HostProviders` (agnostique) | **EXISTANT ET COMPLET** | Même idée, mieux isolée. | Spécifique ESM |
| 37 | Intégration | Rendu natif d'apps tierces | — (pas de Single-SPA) | Single-SPA + Module Federation + import maps | **SPÉCIFIQUE À CONSERVER** | Capacité que Luigi n'a pas. | Spécifique ESM |
| 38 | Intégration | Mode autonome | non géré (`03 §12`) | Client autonome `connected:false` | **SPÉCIFIQUE À CONSERVER** | ESM supérieur. | Spécifique ESM |
| 39 | Frameworks | Bibliothèques de support | Angular, UI5 ; React/Vue : exemples | `esm-react/vue/angular-utils` (natif) ; embarqué : `esm-embed-client/react` | **EXISTANT MAIS À RESTRUCTURER** | L'embarqué n'a que React ; un SDK commun doit factoriser (voir `07`). | Réimplémentation |
| 40 | Outillage | Utilitaires de test | `LuigiMockUtil` | `esm-embed-testing` (`createTestHost`, conformité, simulateur, `egen-embed-check`) | **EXISTANT ET COMPLET** | ESM supérieur ; manque test navigateur réel (E-8). | Spécifique ESM |
| 41 | Outillage | Création de projet / CLI | `cra-template` seulement | `egen` : build/develop/start/assemble/debug ; pas de `create` | **ABSENT** | Voulu par le cahier (§10.1). | Réimplémentation |
| 42 | Diagnostics | Gestion d'erreurs d'exécution | `luigi-runtime-error-handling`, `runTimeErrorHandler` | `telemetry.log/metric`, `esm-error-handling` | **PARTIELLEMENT EXISTANT** | Pas de capacité d'erreur structurée avec corrélation d'app. | Adaptation |
| 43 | Sécurité | Cookies tiers (`_tpcCheck`) | `lifecycleManager.js` | — | **À ÉTUDIER** | Pertinent si des apps embarquées dépendent des cookies ; à évaluer. | Réimplémentation |
| 44 | Gouvernance | Dérive de manifeste, verrou, refus de collision | — | `external-apps.lock.json`, `external:check`, `serve-prod` | **SPÉCIFIQUE À CONSERVER** | Absent chez Luigi. | Spécifique ESM |

## 3. Écarts de fond (au-delà de la liste de fonctionnalités)

1. **Qui décide ?** Luigi : le Core décide (ses nœuds, ses permissions, son jeton). ESM v2 : l'hôte *n'accorde* que ce qui est demandé ∩ approuvé ; l'app ne reçoit que ce dont le Core est la source. → Le futur SDK doit rester dans le second modèle.
2. **Transport.** Luigi : `postMessage` à plat, 34 identifiants de messages, sans canal privé. ESM : `MessageChannel` + RPC typé + catalogue. → Ne pas dégrader.
3. **Deux voies.** Luigi n'a que « iframe/WC » ; ESM a **natif** et **embarqué**. Le SDK commun doit offrir *un contrat d'API* au-dessus des deux (voir `07`), sans imposer la voie embarquée aux apps natives.
4. **Nomenclature.** Les mots *capability*, *context*, *extension* ont des sens différents entre voie native et embarquée (E-5) ; Luigi, lui, n'a qu'un `context`.
5. **Qualité des contrats.** Luigi présente un écart typage/implémentation (L8) ; ESM, des écarts doc/code (E-2, E-3). Le SDK doit générer doc et types depuis le catalogue.

## 4. Réutilisation de Luigi : synthèse

| Candidat | Intérêt | Stratégie recommandée (sous réserve de `SPEC §22`) |
|---|---|---|
| Code du Client Luigi | Faible (protocole incompatible, sécurité inférieure) | **Aucune reprise** de code |
| Concepts d'API (`navigate` chaînable, modales avec promesse, intents, `splitView`) | Élevé | **Réimplémentation indépendante** à partir des comportements documentés |
| Typage `luigi-client.d.ts` | Moyen | Non reprendre : divergence de typage (L8) |
| `LuigiMockUtil` | Faible | Non pertinent : ESM a `esm-embed-testing` |
| `luigi-container` (modèle requête→événement DOM) | Moyen (inspiration de `HostProviders`) | Inspiration, déjà couverte par `esm-embed-host` |

