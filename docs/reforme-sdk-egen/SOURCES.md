# SOURCES — références techniques et traçabilité

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Journal : [`PROGRESS.md`](PROGRESS.md).
> Les liens ci-dessous sont des **permaliens** (commit figé) : ils ne bougent pas quand les branches avancent.

## 1. Sources figées

| Source | Dépôt | Commit | Date |
|---|---|---|---|
| Luigi | <https://github.com/luigi-project/luigi> | `089c1a73ad8c5aea790cc9efdb3f258277137141` | 2026-11-27 |
| ESM framework (F) | <https://github.com/amourgit/Frontend-esm-framework> | `a953cfaaf440a5408e60c36f24fa9040ff01cded` | 2026-11-28 |
| ESM core (C) | <https://github.com/amourgit/Frontend-esm-core> | `08c3a29343e26aeae4ba13fb571c283882b7a8b8` | 2026-11-28 |
| Documentation officielle Luigi | <https://docs.luigi-project.io/docu-microfrontend/docs/docs> | consultée le 2026-12-01 (page `luigi-client-api` récupérée et **recoupée** avec `docs/luigi-client-api.md` du dépôt : contenu identique sur les points vérifiés) | — |

**Méthode** : clones `git clone --depth 1` ; lecture directe du code (numéros de ligne cités), extraction mécanique des méthodes/exports, exécution de tests ESM dans une copie temporaire hors dépôts. **Vérification mécanique** : 75 références `fichier:lignes` ont été contrôlées automatiquement (un mot-clé attendu dans la plage) ; 3 écarts ont été trouvés et corrigés (références du `targetOrigin '*'`, plage des limites), aucune autre erreur détectée.

## 2. Pages officielles Luigi indiquées par le cahier des charges

| URL | Statut |
|---|---|
| `…/docs/docs` | Non récupérée telle quelle ; équivalent : `docs/*.md` du dépôt |
| `…/docs/getting-started` | Non récupérée ; `docs/getting-started.md` du dépôt non relu en détail |
| `…/docs/luigi-client-api` | **Récupérée et recoupée** (cf. §1) |
| `…/docs/luigi-core-api` | Non récupérée ; `docs/luigi-core-api.md` du dépôt : titres de sections inventoriés |

## 3. Références Luigi (code et documentation)

| Réf. | Contenu | Utilisé dans |
|---|---|---|
| [`lifecycleManager.js:103-150`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/lifecycleManager.js#L103-L150) | Poignée de main Client (get-context, luigi.init, init.ok) | 01 §5.2 ; 03 §1 |
| [`lifecycleManager.js:121-141`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/lifecycleManager.js#L121-L141) | `luigi.navigate` (mise à jour du contexte) | 01 §5.4 |
| [`lifecycleManager.js:183-186`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/lifecycleManager.js#L183-L186) | `luigi.third-party-cookie` envoyé avec `targetOrigin "*"` | 01 §5.7 |
| [`helpers.js:8-26`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/helpers.js#L8-L26) | Écouteur de messages du Client (origine, pas de contrôle de `source`) | 01 §5.7 ; L6 |
| [`linkManager.js:22-37`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/linkManager.js#L22-L37) | Options d'instance de navigation | 02 §1.4 |
| [`linkManager.js:68-97`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/linkManager.js#L68-L97) | `navigate` : 6 paramètres réels ; message `luigi.navigation.open` | 02 §1.4 ; L8 |
| [`linkManager.js:388-415`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/linkManager.js#L388-L415) | `pathExists` (corrélation) | 01 §5.5 |
| [`uxManager.js:101-131`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/uxManager.js#L101-L131) | Confirmation : promesse unique | 01 L3 |
| [`uxManager.js:166-180`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/uxManager.js#L166-L180) | `showAlert` : `closeAfter` ≥ 100 ms | 02 §1.5 |
| [`storageManager.js:138-146`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/storageManager.js#L138-L146) | `waitForSyncResult` / `syncOperation` indéfini (code mort) | 01 L1 |
| [`luigi-element.js:178-184`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/src/luigi-element.js#L178-L184) | `registerWebComponent` exige `window.Luigi` | 01 §7 |
| [`luigi-client.d.ts`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/client/luigi-client.d.ts) | Typage public du Client (signatures de `02 §1`) | 02 §1 ; L8 |
| [`App.svelte:116-168`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/App.svelte#L116-L168) | `prepareInternalData`, `sendContextToClient`, jeton relayé | 01 §5.2-5.8 ; L7 |
| [`App.svelte:1242-1282`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/App.svelte#L1242-L1282) | Filtrage d'événements, messages personnalisés | 03 §3 |
| [`App.svelte:1288-1376`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/App.svelte#L1288-L1376) | Réception `init.ok`, `navigate.ok`, `get-context`, loading | 01 §5.2-5.4 |
| [`App.svelte:1393-1545`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/App.svelte#L1393-L1545) | `luigi.navigation.open` / `back` (modale, drawer, split view, intent) | 03 §4, §6, §7 |
| [`App.svelte:1685-1720`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/App.svelte#L1685-L1720) | `storage`, erreurs d'exécution, `addCoreSearchParams` | 03 §10-11 |
| [`iframe-helpers.js:169-275`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/utilities/helpers/iframe-helpers.js#L169-L275) | `sendMessageToIframe`, `createIframe` (sandbox), validation de source | 01 §5.6 ; L5 |
| [`storage-helper.js:130-157`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/utilities/helpers/storage-helper.js#L130-L157) | Stockage : valeurs *falsy* ; réponse `storage` | 01 L4 ; 02 §1.6 |
| [`routing-helpers.js:529-548`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/utilities/helpers/routing-helpers.js#L529-L548) | `clientPermissions.urlParameters` | 02 §4.3 |
| [`web-components.js:58-197`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/core/src/services/web-components.js#L58-L197) | `clientAPI` des Web Components (Proxy sur `Luigi.navigation()`/`ux()`) | 01 §7 |
| [`container.service.ts:91-311`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/container/src/services/container.service.ts#L91-L311) | Container : retransmission en événements DOM | 01 §6 |
| [`container-api.ts:20-131`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/container/src/api/container-api.ts#L20-L131) | API hôte → micro-frontend | 02 §3.2 |
| [`internal-communication.ts`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/container/src/constants/internal-communication.ts) | Énumération des messages `LuigiInternalMessageID` | 01 §5.1 |
| [`communication.ts`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/container/src/constants/communication.ts) | Événements publics du Container | 02 §3.3 |
| [`LICENSE`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/LICENSE) | Apache License 2.0 | SPEC §22 |
| [`REUSE.toml`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/REUSE.toml) | Annotation REUSE : Apache-2.0, © SAP SE et contributeurs | SPEC §22 |
| [`CHANGELOG.md`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/CHANGELOG.md) | Version v2.33.0 (2026-11-06) | 01 |
| [`luigi-client-api.md`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/docs/luigi-client-api.md) | Documentation de l'API Client (même contenu que le site officiel) | 02 |
| [`luigi-core-api.md`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/docs/luigi-core-api.md) | Documentation de l'API Core | 02 §2 |
| [`navigation-parameters-reference.md`](https://github.com/luigi-project/luigi/blob/089c1a73ad8c5aea790cc9efdb3f258277137141/docs/navigation-parameters-reference.md) | Paramètres de navigation/nœud | 02 §4 |

## 4. Références ESM — framework (F)

| Réf. | Contenu | Utilisé dans |
|---|---|---|
| [`constants.ts:1-45`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-protocol/src/constants.ts#L1-L45) | Protocoles supportés, limites, codes d'erreur | 04 §4.3 |
| [`capabilities.ts:60-183`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-protocol/src/capabilities.ts#L60-L183) | Règle d'or et catalogue des 11 capacités | 04 §4.4 |
| [`types.ts:19-133`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-protocol/src/types.ts#L19-L133) | Types de poignée de main, raisons de refus, `EmbedManifest`, `EmbedExtensionDecl` | 04 §4.5 |
| [`manifest.ts:34-194`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-protocol/src/manifest.ts#L34-L194) | Validation du manifeste, grants effectifs, contributions autorisées | 04 §4.5 |
| [`iframe.ts:27-101`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-protocol/src/iframe.ts#L27-L101) | Jetons `sandbox`/`allow` autorisés | 09 S9 |
| [`rpc.ts`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-protocol/src/rpc.ts) | Moteur RPC (limites, timeouts, abonnements) | 04 §4.3 ; E-6 |
| [`connect.ts:20-134`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-client/src/connect.ts#L20-L134) | `SDK_VERSION`, `connectToEgen`, envois de poignée de main | 04 E-1 ; 09 S3 |
| [`client.ts:85-133`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-client/src/client.ts#L85-L133) | Domaines de `EgenClient` | 06 §1.3 |
| [`host.ts:46-88`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-host/src/host.ts#L46-L88) | Sandbox de base, avertissement même origine, `postMessage` ciblé | 09 S9, S16 |
| [`connection.ts:76`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-host/src/connection.ts#L76) | Refus `UNAVAILABLE` si provider absent | 07 §5.2 |
| [`table.ts:48-130`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-host/src/table.ts#L48-L130) | Table de dispatch (capacité accordée ET provider fourni) | 07 §5.2 ; 09 S4 |
| [`providers.ts:37-52`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-host/src/providers.ts#L37-L52) | `HostProviders` (optionnels) | 07 §5.2 |
| [`pages.ts:104-293`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-routes/src/loaders/pages.ts#L104-L293) | `registerApp`, `finishRegisteringAllApps`, `registerApplication` | 04 §3.2 |
| [`availability.ts:28-45`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-routes/src/loaders/availability.ts#L28-L45) | Disponibilité : plateformes, capacités, `frameworkRange` | 04 §3.2 |
| [`dynamic-loading.ts:37-149`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-dynamic-loading/src/dynamic-loading.ts#L37-L149) | `importDynamic`, exposition `./start` | 04 §3.2 |
| [`types.ts:466-566`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-globals/src/types.ts#L466-L566) | `EgenAppRoutes`, `CapabilityName` (plateforme native) | 04 §3.1, §3.3 |
| [`navigate.ts:13-50`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-navigation/src/navigation/navigate.ts#L13-L50) | `navigate({ to, templateParams })` | 04 E-7 |
| [`index.ts`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-integration-utils/src/index.ts) | Socle natif neutre de framework | 04 §3.4 |
| [`index.ts`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/packages/framework/esm-embed-testing/src/index.ts) | API de test (`createTestHost`, conformité) | 04 §4.7 |
| [`LICENSE`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/LICENSE) | MPL-2.0 + Healthcare Disclaimer (l. 366) | SPEC §22 |
| [`THIRD_PARTY_NOTICES.md`](https://github.com/amourgit/Frontend-esm-framework/blob/a953cfaaf440a5408e60c36f24fa9040ff01cded/THIRD_PARTY_NOTICES.md) | Avis de licences tierces (MIT, ISC…) | SPEC §22 |

## 5. Références ESM — core (C)

| Réf. | Contenu | Utilisé dans |
|---|---|---|
| [`17-sdk-embed-protocole-v2.md`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/docs/integration-apps/17-sdk-embed-protocole-v2.md) | Spécification du protocole v2 (périmée sur certains points) | 04 E-2 |
| [`18-plan-phases-sdk-embed.md`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/docs/integration-apps/18-plan-phases-sdk-embed.md) | Plan de phases P0–P8 (P6, P7… non réalisées) | 04 E-8 ; 11 |
| [`12-apps-externes-en-production.md`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/docs/integration-apps/12-apps-externes-en-production.md) | Apps externes en production (`external-apps.json`, verrou) | 04 §4.5 |
| [`08-ecarts-et-recommandations.md`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/docs/integration-apps/08-ecarts-et-recommandations.md) | Écarts G1–G9, E1–E10 | 04 §8 |
| [`13-extension-multi-technologies.md`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/docs/integration-apps/13-extension-multi-technologies.md) | Multi-technologies (cite `esm-nextjs-utils` supprimé) | 04 E-3 |
| [`external-apps.json`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/external-apps.json) | Registre opérateur d'exemple (grants, `localhost:9001`) | 04 §4.5, §9 |
| [`providers.ts`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/packages/apps/esm-embed-app/src/lib/providers.ts) | Providers du Core pour les capacités embed | 04 §4.6 |
| [`LICENSE`](https://github.com/amourgit/Frontend-esm-core/blob/08c3a29343e26aeae4ba13fb571c283882b7a8b8/LICENSE) | MPL-2.0 | SPEC §22 |

## 6. Tests exécutés pendant la mission `[TEST]`

| Paquet | Commande (dans une copie temporaire hors dépôt) | Résultat |
|---|---|---|
| `esm-embed-protocol` | `vitest run` (tsconfig minimal de remplacement) | **66/66** (`protocol` 34, `rpc` 14, `iframe` 16, `fuzz` 2) |
| `esm-embed-host` | `vitest run` + `happy-dom`, dépendances `@egen-civitas/*` publiées sur npm | **40/40** (`connection` 18, `navigation` 6, `host` 16) |
| `esm-embed-testing` | `vitest run`, idem | **37/37** |
| `esm-embed-client` | `vitest run` | `connect.test.ts` **17/17** ; `react.test.tsx` **non exécuté** (échec de résolution de dépendances) |
| Luigi (tous paquets) | — | **non exécutés** |

## 7. Documents du dossier

| Fichier | Contenu |
|---|---|
| [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md) | Document principal (27 parties) |
| [`01`](01-Luigi-Architecture-Audit.md) | Architecture de Luigi |
| [`02`](02-Luigi-API-Complete-Inventory.md) | Inventaire des API Luigi |
| [`03`](03-Luigi-Workflows-Analysis.md) | Workflows Luigi |
| [`04`](04-ESM-Current-Architecture-Audit.md) | Audit ESM |
| [`05`](05-Luigi-ESM-Comparative-Analysis.md) | Comparaison Luigi / ESM |
| [`06`](06-EGEN-SDK-Functional-Specification.md) | Spécification fonctionnelle |
| [`07`](07-EGEN-SDK-Technical-Architecture.md) | Architecture technique |
| [`08`](08-EGEN-SDK-Developer-Experience.md) | Expérience développeur, manifeste, CLI, testing |
| [`09`](09-EGEN-SDK-Security-Model.md) | Sécurité et gouvernance |
| [`10`](10-EGEN-SDK-Examples-and-Usage.md) | Exemples |
| [`11`](11-EGEN-SDK-Migration-and-Roadmap.md) | Migration et feuille de route |
| [`12`](12-EGEN-SDK-Decisions-and-Open-Questions.md) | Décisions, hypothèses, limites |
| [`PROGRESS.md`](PROGRESS.md) | Journal d'avancement |
