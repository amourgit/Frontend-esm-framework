# 11 — EGEN Developer SDK : plan de migration et feuille de route

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Tout est `[PROPOSÉ]` ; l'état de départ est celui vérifié en [`04`](04-ESM-Current-Architecture-Audit.md). Les arbitrages `D-xx` sont en [`12`](12-EGEN-SDK-Decisions-and-Open-Questions.md).
> **Aucune estimation en jours/personnes n'est donnée** : elle exigerait de connaître la capacité de l'équipe (le dépôt montre un développeur principal). L'effort est exprimé en **taille relative** (S / M / L / XL).

## 1. Principes de migration

1. **Pas de réécriture brutale** : le SDK **enveloppe** `esm-embed-client` ; rien n'est supprimé (`connectToEgen`, `EgenClient`, `esm-embed-client/react`, `esm-react/vue/angular-utils` restent).
2. **Additif d'abord** : nouvelles capacités = nouvelles entrées du catalogue ; protocole **inchangé (2)** ; manifeste v2 **additif** (un v1 reste valide).
3. **Coexistence** : l'ancienne et la nouvelle interface cohabitent ≥ 2 versions mineures et ≥ 6 mois (valeurs proposées, D-17) avant retrait.
4. **Les apps existantes ne migrent que quand elles le veulent** : une app qui continue d'utiliser `connectToEgen` fonctionne, y compris face à un Shell plus récent (négociation `UNKNOWN`/`UNAVAILABLE`, `07 §5.2`).
5. **On termine ce qui est commencé avant d'étendre** : le plan existant (`docs/integration-apps/18`) a des phases **non réalisées** (P6 migration des apps pilotes, P7 revue sécurité + Playwright, P8.4, P8.5, P8.9). Étendre un socle non validé en navigateur réel est le risque n° 1 (E-8).

## 2. État de départ → état cible

| Dimension | État actuel (vérifié) | État cible |
|---|---|---|
| Point d'entrée dev | `connectToEgen` (embarqué) ; `esm-*-utils` (natif) | `connect()` unique, 4 modes (`06 §1`) |
| Capacités | 11 | 14 (`context`, `overlays`, `storage`) + méthodes étendues |
| Manifeste | `manifestVersion: 1` | `2`, additif |
| Adaptateurs embarqués | React seul (`esm-embed-client/react`) | React, Vue, Svelte, Angular, vanilla, WC |
| CLI | `assemble`, `build`, `debug`, `develop`, `start` | + `create`, `manifest`, `check-app`, `sim`, `doctor`, `release-check`, `docs` |
| Tests | `createTestHost` + conformité ; 165 tests annoncés (160 exécutés par nous : 66 + 40 + 37 + 17 sur 22 pour le client) | `createTestShell`, conformité par mode, tests de types, Playwright |
| Documentation | 19 documents, partiellement périmés | référence **générée** depuis le catalogue |
| `sdkVersion` | `'0.0.0'` codé en dur (E-1) | dérivé du `package.json` |

## 3. Plan par lots

Légende effort : S (< 1 semaine de travail d'un développeur expérimenté), M (1–3 sem.), L (3–8 sem.), XL (> 8 sem.) — ordre de grandeur **indicatif**.

### Lot A — Fondations indispensables

| ID | Évolution | Paquets | Dépend de | Risques | Tests / critères d'acceptation | Effort |
|---|---|---|---|---|---|---|
| A1 | **Clore le plan 18** : P6 (migrer les apps pilotes), P7.1 (Playwright sur le simulateur et le Core), P7 (revue de sécurité), P8.4/P8.5/P8.9 | `esm-embed-*`, apps C | — | découvertes tardives en navigateur réel | Playwright vert sur 3 apps ; revue de sécurité consignée ; `yarn external:check` vert | L |
| A2 | Corriger **E-1** (`sdkVersion` dérivé du `package.json`) ; nettoyer **E-2/E-3/E-4** (docs 13/17, reliquat « session ») | `esm-embed-client`, docs | — | — | test : `sdkVersion === package.version` ; plus de « 12 capacités » ni `esm-nextjs-utils` « livré » | S |
| A3 | **Génération de la référence d'API** depuis `CAPABILITIES` (anti-dérive) | `esm-embed-protocol`, outil | A2 | doc générée de moindre qualité rédactionnelle | CI échoue si le catalogue et la doc divergent | M |
| A4 | **Tests de types** + généralisation de la suite de conformité à plusieurs « runtimes » | `esm-embed-testing` | — | — | un `runtime` factice passe la même conformité | M |
| A5 | **Trancher D-04** (vocabulaire *capability*) et D-15 (nom de la façade) | docs, `esm-globals` | — | renommage tardif coûteux | décision consignée | S |
| A6 | Rendre le Shell **auditable** : `HostProviders.audit?` (optionnel) | `esm-embed-host`, Core | — | volume de journaux | événements d'audit **sans payload** ; test | S |

**Critère de sortie du lot A** : un seul développeur peut migrer une app pilote sans toucher au SDK, et la CI refuse toute dérive code/doc.

### Lot B — Fonctionnalités prioritaires (SDK 0.x public)

| ID | Évolution | Paquets | Dépend de | Risques | Critères d'acceptation | Effort |
|---|---|---|---|---|---|---|
| B1 | **Façade `@egen-civitas/sdk`** : `connect`, `EgenApp`, `EgenError`, modes `embedded` + `standalone`, `required`, `diagnose` ; **alias** `connectToEgen` | `sdk` (nouveau), `esm-embed-client` | A1–A5 | divergence avec `EgenClient` | toute app v1 fonctionne **sans changement** ; conformité verte | M |
| B2 | Codes d'erreur additionnels (`NOT_FOUND`, `CANCELLED`, `QUOTA_EXCEEDED`, `UNSUPPORTED_IN_MODE`) + repli `INTERNAL` pour hôtes anciens | `esm-embed-protocol` | B1 | `ERROR_CODES` liste fermée | test croisé SDK récent ↔ hôte ancien | S |
| B3 | **Manifeste v2 additif** (`description`, `publisher`, `integration`, `entry`, `sdk`, `provides`, `configSchema`, `locales`) + `validateManifest` v1/v2 | `esm-embed-protocol` | A5 | complexité de validation | manifestes v1 inchangés valides ; v2 valides/invalides couverts | M |
| B4 | **Navigation étendue** (`navigate(options)`, `current`, `exists`, `back`, `canGoBack`, `link`) | protocole, host, Core | B1 | contournement d'`isInternalPath` | tests d'URL malveillantes ; `RATE_LIMITED` | M |
| B5 | **Lifecycle** : états, `onClosing`, `onError`, enregistrement `onBeforeLeave` | client, host | B1 | `closing` non garanti en iframe | tests `hostDown`, timeout 10 s ⇒ sortie autorisée | M |
| B6 | **Events étendus** (`meta.source`, `once`, `request`, `define`, ciblage `to`) | protocole, host | B1 | collision de sujets | `meta.source` non falsifiable (test) | M |
| B7 | **Notifications** : `NotificationHandle.closed` ; `dialogs.alert` | host, Core | B1 | UI du Core à étendre | `closed` toujours résolue | S |
| B8 | **Locale** : `set`, `fallbackChain`, `format.*` ; **Config** : `getValue`, `environment` | client, host | B1, D-09 | liste d'env. | tests unitaires + conformité | S |
| B9 | **Télémétrie** : `error`, `trace`, `health` + plafonds/redaction | client, host, Core | A6 | PII | test de confidentialité (pas de payload en audit) | S |
| B10 | **Adaptateurs** React (re-export + hooks de navigation), **Vue**, **vanilla** (import map) | `sdk/react`, `sdk/vue` | B1 | doublon avec `esm-vue-utils` (natif) | exemples `10 §1,2,4` exécutés en CI | M |
| B11 | **CLI** : `egen check-app` (natif + embarqué), `egen manifest validate`, `egen create` (react, vue, vanilla) | `tooling/egen` | B3, B10 | fragilité des gabarits (E7) | gabarits issus d'apps de référence en CI | L |
| B12 | **`createTestShell`** + fixture Playwright | `esm-embed-testing` | A1, A4 | — | tests des exemples sur le simulateur | M |

**Critère de sortie du lot B** : l'application `dossier-app` (`10 §0`) en version **React** et **Vue** passe la conformité, fonctionne en embarqué et en autonome, sans dépendance au natif.

### Lot C — Fonctionnalités avancées

| ID | Évolution | Dépend de | Risques | Effort |
|---|---|---|---|---|
| C1 | Capacité **`context`** (canaux, plafonds, purge au changement de tenant) | B1, B6 | fuite inter-tenants ⇒ tests SEC-08 | M |
| C2 | Capacité **`overlays`** (modal, drawer, side) + UI Core + attribution SEC-07 | B1, B7 | accessibilité/focus ; limite « un par mode » | L |
| C3 | Capacité **`storage`** (si D-05 favorable) | B1 | tentation d'y mettre des secrets ; quotas | M |
| C4 | **Intents** (`provides`, registre opérateur) (si D-06 favorable) | B3, B4 | collisions ; gouvernance | M |
| C5 | **Extensions dynamiques** (`register`, `unregister`, `setEnabled`) + slot `dashboard` | B1 | validation par slot ; régressions Core | L |
| C6 | **Révocation à chaud** (`capability.revoked`) | A6 | état incohérent côté app | M |
| C7 | Adaptateur **Angular** (D-11) et **Svelte** | B10 | APF Angular | L |
| C8 | Mode **Web Component** natif + **pont natif** (`NativeBridge`) | B1, D-12 | aucune isolation (`09 §1`) ; gouvernance « première partie seulement » | L |

### Lot D — Fonctionnalités complémentaires

`ux.busy` (libération auto 30 s), transmission de touches (`F6`, `Escape`, D-08), `core(key)` de traductions communes, `egen doctor`, `egen release-check`, `egen docs`, panneau de débogage du simulateur, `create-app` (lanceur).

### Lot E — Évolutions futures

Signature des manifestes et chaîne de confiance, registre multi-version (G6 : clé `nom@major`), contrôle des cookies tiers (D-10), pilotage fin de la split view (D-07), cibles `android`/`ios` (le type `EgenTarget` existe déjà dans `esm-globals`), télémétrie à échantillonnage opérateur, catalogue public d'apps.

## 4. Stratégie de dépréciation

| Objet déprécié | Remplaçant | Annonce | Retrait au plus tôt |
|---|---|---|---|
| `connectToEgen` | `connect` | avertissement console unique (dev) + `check-app` | ≥ 2 mineures **et** ≥ 6 mois après B1 |
| `EgenClient` (type) | `EgenApp` | alias de type | idem |
| Manifeste v1 | v2 | `check-app` signale ; Shell accepte les deux | pas avant le SDK 1.x |
| `client.capabilities` (tableau) | `app.capabilities.granted` | doc | idem |

**Compatibilité de bout en bout** à tester en CI : *(SDK n−1, Shell n)* et *(SDK n, Shell n−1)* ; la seconde donne des refus `UNKNOWN`/`UNAVAILABLE`, pas des erreurs d'exécution.

## 5. Risques transverses

| Risque | Gravité | Parade |
|---|---|---|
| Étendre sans clore P6/P7 (E-8) | **élevée** | Lot A obligatoire avant B |
| Dérive doc/code (déjà présente : E-2, E-3) | élevée | A3 (génération) |
| Surface qui grossit (« second Shell ») | élevée | principe P7 ; revue de chaque capacité contre `06 §0` |
| Doublon entre adaptateurs natifs et SDK | moyenne | D-12 ; positionnement documenté |
| Mauvaise compréhension du natif comme « sûr » | élevée | gouvernance `09 §7` + `trust` opérateur |
| Angular Package Format | moyenne | D-11 : paquet séparé |
| Dépendance à une seule personne | élevée | documentation générée, gabarits en CI |
| Compatibilité navigateurs (import maps `integrity`, CHIPS/cookies) | moyenne | D-10, `09 §4` |

## 6. Critères d'acceptation globaux du programme

1. Aucune régression pour les apps existantes (natives et `connectToEgen`) — vérifiée en CI sur le matériel de test.
2. **Parité fonctionnelle visée avec Luigi** sur les rubriques jugées pertinentes : navigation (y compris intents), UX (alerte, confirmation, overlays), contexte explicite, stockage (si retenu), messages, tests — **sans** relai de jeton ni de thème.
3. Toute capacité a : descripteur versionné, validateurs, provider hôte, test de conformité, documentation générée, exemple exécuté en CI.
4. Les exigences SEC-01 à SEC-11 (`09 §6`) sont vérifiées par des tests.
5. Les exemples de `10` s'exécutent sur le simulateur.
