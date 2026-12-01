# 07 — EGEN Developer SDK : architecture technique cible

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Tout ce qui suit est `[PROPOSÉ]` sauf mention `[CODE]`. L'API fonctionnelle est dans [`06`](06-EGEN-SDK-Functional-Specification.md) ; la sécurité dans [`09`](09-EGEN-SDK-Security-Model.md).

## 1. Point de départ vérifié : le graphe de paquets actuel `[CODE]`

| Paquet (version) | Dépendances directes | Particularités |
|---|---|---|
| `esm-embed-protocol` 0.5.0 | **aucune** | contrats, catalogue, RPC, manifeste ; `exports` : `.` seulement |
| `esm-embed-client` 0.3.1 | `esm-embed-protocol` | `exports` : `.` et `./react` ; `react >=18` en **peer optionnel** (`peerDependenciesMeta`) |
| `esm-embed-host` 0.5.0 | `esm-embed-protocol` | `createEmbedHost`, `HostProviders` |
| `esm-embed-testing` 0.5.0 | `client`, `host`, `protocol` | `exports` : `.`, `./server`, `./check` ; binaires `egen-embed-check`, `egen-embed-sim` |
| `esm-integration-utils` 0.2.0 | `esm-api`, `esm-config`, `esm-extensions`, `esm-feature-flags`, `esm-globals` (+ peer `single-spa 6.x`) | socle **natif** neutre de framework |
| `esm-vue-utils` / `esm-angular-utils` 0.2.0 | `esm-integration-utils` (+ `single-spa-vue`) | adaptateurs **natifs** (Vue ≥3.3 ; Angular ≥19) |
| `esm-react-utils` 3.0.1 | `lodash-es`, `single-spa-react` + ~20 peers | hooks **natifs** React 18 |

Test de disponibilité `[TEST]` : `@egen-civitas/esm-embed-protocol@0.5.0`, `esm-embed-host@0.5.0` et `esm-embed-client@0.3.1` se sont **installés depuis le registre npm** pendant nos exécutions de tests (`04 §4.1`) : le schéma de publication par scope `@egen-civitas` est fonctionnel.

**Deux familles d'adaptateurs coexistent déjà** : (1) *natifs* (`esm-react/vue/angular-utils`) qui s'appuient sur les services du Shell ; (2) *embarqués* (`esm-embed-client/react`) qui s'appuient sur le protocole. Le SDK cible doit les **unifier derrière un contrat**, pas les remplacer.

## 2. Architecture cible en couches

```mermaid
flowchart TB
  subgraph APP["Application (React · Vue · Angular · Svelte · JS · WC)"]
    FW["L3 — Adaptateurs de framework (sous-chemins de @egen-civitas/sdk)"]
    FAC["L2 — Façade @egen-civitas/sdk : connect(), EgenApp, erreurs, détection de mode"]
    RT["L1 — Runtimes : embedded · native · webcomponent · standalone"]
    FW --> FAC --> RT
  end
  CT["L0 — Contrats : @egen-civitas/esm-embed-protocol (types, catalogue, validateurs, manifeste)"]
  RT -.utilise.-> CT
  subgraph SHELL["Shell ESM (maître)"]
    HOST["esm-embed-host : HostConnection + dispatch des capacités accordées"]
    PROV["HostProviders (Core : esm-embed-app/src/lib/providers.ts)"]
    BR["Bridge natif (SDK ↔ esm-navigation, esm-config, esm-extensions, esm-feature-flags…)"]
    REG["Registre opérateur : external-apps.json + verrou + egen-config.json"]
  end
  RT -- "embedded : MessageChannel (RPC v2)" --> HOST --> PROV
  RT -- "native / WC : appels directs" --> BR
  REG --> HOST
  CT -.utilise.-> HOST
```

### 2.1 Responsabilités par couche

| Couche | Contient | Ne contient pas | Dépend de |
|---|---|---|---|
| **L0 Contrats** | types publics, `CAPABILITIES`, validateurs d'arguments, `negotiate`, manifeste (`validateManifest`, `effectiveGrants`), moteur RPC, erreurs | tout accès DOM/`window` autre que `postMessage` générique ; tout framework | rien |
| **L1 Runtimes** | transport propre à chaque mode (embedded = `esm-embed-client`) | logique de présentation | L0 (+ Shell natif pour `native`) |
| **L2 Façade** | `connect`, `EgenApp`, domaines (`navigation`, `context`, `ux`, `events`…), modèle d'erreur, états de cycle de vie, diagnostics locaux | rendu, état métier, appels API backend | L0, L1 |
| **L3 Adaptateurs** | hooks/composables/services/providers/directives, nettoyage lié au framework | duplication de la logique métier du SDK (cahier §8) | L2 |
| **Shell (hôte)** | `HostConnection`, `HostProviders`, bridge natif, UI réelle (toasts, modales, overlays) | logique d'app | L0 |

## 3. Packages proposés (sans multiplication artificielle)

| Paquet | Statut | Contenu | Justification |
|---|---|---|---|
| `@egen-civitas/esm-embed-protocol` | **EXISTANT** (étendu) | catalogue 11 → 14 capacités, manifeste v2, codes d'erreur additionnels | unique source du contrat ; déjà zéro dépendance |
| `@egen-civitas/esm-embed-client` | **EXISTANT** (conservé) | runtime *embedded* ; `/react` actuel conservé | évite une rupture ; devient le moteur d'`embedded` |
| `@egen-civitas/esm-embed-host` | **EXISTANT** (étendu) | `HostProviders` + `context`, `overlays`, `storage`, `audit?` (optionnels) | la décision reste au Shell |
| `@egen-civitas/esm-embed-testing` | **EXISTANT** (étendu) | `createTestApp()` indépendant du mode, conformité par capacité, simulateur | déjà le bon emplacement (`04 §4.7`) |
| `@egen-civitas/esm-integration-utils` | **EXISTANT** (étendu) | **bridge natif** : implémente `EgenApp` au-dessus des `esm-*` | déjà le socle natif neutre |
| **`@egen-civitas/sdk`** | **NOUVEAU** | façade L2 + runtimes `standalone`/`webcomponent` + sous-chemins d'adaptateurs : `/react`, `/vue`, `/svelte`, `/web-component` | **seul** point d'entrée documenté pour les développeurs d'apps ; suit le motif déjà utilisé par `esm-embed-client` (`./react` + peer optionnel) |
| **`@egen-civitas/sdk-angular`** | **NOUVEAU (à confirmer, D-11)** | adaptateur Angular | l'Angular Package Format (compilation partielle Ivy, `ng-packagr`) rend un simple sous-chemin risqué ; `esm-angular-utils` existe déjà comme paquet séparé |
| `@egen-civitas/create-app` | **NOUVEAU (optionnel)** | gabarits pour `npm create @egen-civitas/app` | convention `create-*` de l'écosystème ; appelle `egen` |
| CLI `egen` (`tooling/egen`) | **EXISTANT** (étendu) | `create`, `check-app`, `manifest` | wrappe `egen-embed-check` (ne le réécrit pas) |

**Total : 2 paquets nouveaux indispensables (`sdk`, `sdk-angular` sous réserve) + 1 optionnel ; 5 paquets existants étendus.** Les paquets natifs (`esm-react-utils`, `esm-vue-utils`, `esm-angular-utils`) **ne sont pas supprimés** (cahier §5 : ne pas supprimer sans vérifier) ; leur articulation avec le SDK est tranchée en D-12.

### 3.1 Règles de dépendance
1. `sdk` → `esm-embed-client` → `esm-embed-protocol` ; **jamais** l'inverse.
2. `sdk` n'importe **aucun** `esm-*` natif ; le mode `native` passe par un **pont injecté** (§4.3), ce qui évite d'embarquer `single-spa`, `esm-api`… dans les apps embarquées.
3. Les peers de framework sont **optionnels** (`peerDependenciesMeta`), comme `react` dans `esm-embed-client` `[CODE]`.
4. Pas de cycle : le Shell dépend de `esm-embed-host` et `esm-integration-utils`, pas de `sdk`.

## 4. Mécanismes de communication par mode

### 4.1 `embedded` (iframe) — existant, inchangé en profondeur `[CODE]`
Poignée de main (nonce, origine, source) → `MessagePort` → RPC `req/res/sub/unsub/evt/ping/pong/bye` avec limites (256 Kio, 100 req/s, 10 s, 100 abonnements, 1 000 évt/s). **Évolutions** : nouvelles capacités (`context`, `overlays`, `storage`) = **nouvelles entrées du catalogue**, pas de nouveau type de message ; erreurs additionnelles (`06 §1.4`).

### 4.2 `webcomponent`
Le Shell charge le module (voie native : `importDynamic`), crée l'élément, puis affecte une propriété `egen` (instance `EgenApp` du **bridge natif**) — même idée que `wc.LuigiClient` (`web-components.js:197`), mais **typée par le contrat SDK**. Cycle : `connectedCallback` → `connect({mode:'webcomponent'})` ; `disconnectedCallback` → `close()`. Attributs/propriétés : `route` et `context` en lecture seule ; événements DOM `egen:*` pour la remontée vers l'hôte. **Shadow DOM** : `open` par défaut (la fermeture n'est pas une frontière de sécurité) ; les feuilles de style sont **fournies par l'app** (le Shell n'injecte pas de CSS).

### 4.3 `native` — le pont
```ts
// SDK côté Shell (esm-integration-utils)
export interface NativeBridge { createApp(opts: ConnectOptions): EgenApp; version: number }
// Enregistrement par le Shell au démarrage :
globalThis[Symbol.for('egen.sdk.bridge')] = createNativeBridge({ navigation, config, flags, extensions, … })
```
`connect({mode:'auto'})` regarde ce symbole en premier. **Pas de sérialisation** (même contexte JS). **Attention sécurité** : en `native` il n'existe **pas de frontière d'isolation** ; les grants y sont une **convention** vérifiée par le pont, non une garantie (`09 §3`).

### 4.4 `standalone`
Implémentation locale : `navigate` → `history`, `storage` → `localStorage` préfixé, `notifications` → *callback* local (comme `useEgenNotify(local)` existant, `react.ts:90`), le reste ⇒ `DENIED`/`UNSUPPORTED_IN_MODE`. Objectif : **la même application fonctionne hors ESM** (cahier §1).

## 5. Workflows cibles

### 5.1 `connect()` en mode embarqué (déjà vérifié pour l'essentiel `[CODE]`)

```mermaid
sequenceDiagram
  participant App as Application (SDK embedded)
  participant Host as esm-embed-host (Shell)
  participant Prov as HostProviders (Core)
  Host->>App: hello {protocols:[2], nonce, … } (postMessage, targetOrigin = origine de l'app)
  App->>Host: connect {protocols, capabilities demandées, nonce}
  Host->>Host: effectiveGrants = demandé ∩ approuvé ; negotiate
  Host->>App: port + {granted[], denied[], limits}   (MessagePort transféré)
  App->>Host: lifecycle.ready()
  Note over App,Host: ensuite RPC sur le MessagePort (req/res/evt)
  App->>Host: overlays.open({path, mode:'modal'})   [NOUVEAU]
  Host->>Prov: overlays.open(ctx{moduleName}, args) (validé par le catalogue)
  Prov-->>Host: handle (le Shell ouvre l'overlay)
  Host-->>App: res {overlayId}
  Prov-->>Host: fermeture (user/self/shell)
  Host-->>App: evt overlay.closed {closedBy, value}
```

### 5.2 Évolution du catalogue
Une capacité nouvelle = (1) descripteur dans `esm-embed-protocol` (validateurs d'arguments, `version`, `defaultGrant`) ; (2) méthode dans `EgenClient` ; (3) provider optionnel dans `HostProviders` ; (4) test de conformité ; (5) entrée de documentation **générée**. `[CODE]` `HostProviders` est entièrement **optionnel** (`providers.ts:37-52`) et `table.ts:66-123` n'ajoute une entrée à la table de dispatch que si la capacité est **accordée ET** le provider fourni (`cfgOf.has('x') && p.x`) : un hôte sans provider `overlays` **ne sert simplement pas** la capacité, et la négociation la **refuse d'emblée** avec la raison `UNAVAILABLE` (`esm-embed-host/src/connection.ts:76` ; commentaire de `providers.ts:32` : « on ne promet que ce qu'on sait servir »). Une capacité inconnue d'un hôte plus ancien est refusée avec `UNKNOWN` (`negotiate.ts:13`). **Les trois nouvelles capacités se brancheront donc sans rupture** : un SDK récent face à un Shell ancien obtient un refus propre à la connexion (et `required` fait échouer `connect()` explicitement), pas une erreur à l'exécution.

## 6. Points d'intégration avec le Shell

| Point | Existant `[CODE]` | À ajouter |
|---|---|---|
| Hôte embarqué | `createEmbedHost`, `HostProviders` | providers `context`, `overlays`, `storage`, `audit?` |
| Core (`esm-embed-app`) | `src/lib/providers.ts` sert les 11 capacités | implémentations des 3 nouvelles ; dédoublonnage et plafonds déjà en place pour les notifications |
| Registre opérateur | `external-apps.json`, `external-apps.lock.json`, `yarn external:{sync,check}`, `serve-prod` | `intents`, grants `context/overlays/storage`, `configSchema` |
| Slots d'extension | `esm-extensions` | slots `dashboard`, palette de commandes (si retenus, `06 §8`) |
| Shell natif | Single-SPA, `esm-app-shell` | enregistrement du **bridge** à `run.ts` (au démarrage) |

## 7. Relations avec le Core ESM et non-confusions à respecter

- **SDK frontend ≠ registre d'apps ≠ runtime d'intégration ≠ services backend** : le SDK ne lit ni n'écrit `external-apps.json` ; le registre est l'affaire de l'opérateur/outillage ; le runtime d'intégration est `esm-embed-host` + Shell.
- **SDK ≠ second Shell** : aucun composant visuel, aucun état métier, aucune navigation propre (hors mode `standalone`).
- **Shell Event Bus ≠ EventBus backend** (`06 §5.3`).

## 8. Stratégie de versionnement

| Objet | Règle |
|---|---|
| Paquets npm | SemVer ; `0.x` tant que le contrat n'est pas gelé ; **1.0 du SDK = gel du catalogue v1 étendu + conformité verte** |
| Protocole | entier (`EGEN_EMBED_PROTOCOL = 2`) ; changement **incompatible** de transport ⇒ 3 ; ajout de capacités/méthodes ⇒ **inchangé** |
| Capacité | `version` par capacité ; ajout de méthode = même version ; changement incompatible = version suivante négociée |
| Manifeste | `manifestVersion` (1 aujourd'hui) ; v2 additive (`provides`, `configSchema`, `requires`) |
| SDK ↔ Shell | l'app déclare ce qu'elle exige ; le Shell refuse en cas d'incompatibilité (équivalent de `frameworkRange`, `availability.ts`) |
| **`sdkVersion`** | **dérivé de `package.json` au build** (correction de E-1 : `'0.0.0'` aujourd'hui) |
| Dépréciation | **≥ 2 versions mineures et ≥ 6 mois** (valeurs proposées) ; avertissement console unique en développement ; signalement par `egen check-app` |

## 9. Distribution
npm, scope `@egen-civitas`, **provenance activée** à la publication (voir `09 §8`) ; `exports` explicites avec `types` ; ESM uniquement (comme les paquets actuels : `"type":"module"`) ; build des sous-chemins sans importer le framework non utilisé ; bundle de démonstration *import map* (`esm.sh`/CDN interne) pour apps sans bundler (JS natif).

## 10. Stratégie de tests de l'architecture

| Niveau | Contenu | État |
|---|---|---|
| Contrat (L0) | tests unitaires + fuzz (`fuzz.test.ts`) | **existe** (66 tests exécutés) |
| Runtime embarqué | tests de connexion, `createTestHost` | **existe** (client 17 exécutés, host 40, testing 37) |
| Conformité | suite exécutable par capacité, **réutilisée par chaque mode** | existe pour embarqué ; à généraliser |
| Types | tests de types (`tsd`/`expect-type`) sur l'API publique | à créer (évite L8 de Luigi) |
| Multi-framework | une app de référence par framework dans le simulateur | à créer |
| Navigateur réel | Playwright sur le simulateur et sur le Core | **non fait** (P7.1, E-8) |
| Sécurité | tests d'attaque : mauvaise origine, mauvais nonce, flood, `__proto__`, fuites inter-tenants | partiellement (fuzz, flood) |
