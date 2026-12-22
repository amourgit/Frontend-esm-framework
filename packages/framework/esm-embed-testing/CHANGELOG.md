# @egen-civitas/esm-embed-testing

## 0.11.2

### Patch Changes

- Updated dependencies [6e3d6cf]
  - @egen-civitas/esm-embed-host@0.15.0
  - @egen-civitas/esm-embed-protocol@0.16.1

## 0.11.1

### Patch Changes

- Updated dependencies [4c85656]
  - @egen-civitas/esm-embed-protocol@0.16.0
  - @egen-civitas/esm-embed-host@0.14.0
  - @egen-civitas/esm-embed-client@0.14.1

## 0.11.0

### Minor Changes

- 59b3f83: Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-embed-protocol@0.15.0
  - @egen-civitas/esm-embed-client@0.14.0
  - @egen-civitas/esm-embed-host@0.13.0

## 0.10.1

### Patch Changes

- Updated dependencies [b03b07a]
  - @egen-civitas/esm-embed-protocol@0.14.0
  - @egen-civitas/esm-embed-host@0.12.3
  - @egen-civitas/esm-embed-client@0.13.2

## 0.10.0

### Minor Changes

- 772b92a: Intents (lot C4) — briques communes. `esm-embed-protocol` : `expandIntentPath(gabarit, params)` remplace les paramètres `:nom` du chemin d'un intent (`provides[].path`) par des valeurs encodées ; paramètre manquant ou de type refusé ⇒ échec explicite, aucune valeur ne sort de son segment. `esm-embed-testing` : option `intents` de `createTestHost` (`navigation.intent` servie, `NOT_FOUND` si inconnu). `sdk` : `createTestShell` sert par défaut les intents déclarés dans `provides` du manifeste (sous `/<route>`), ou une table fournie, ou `intents: false`.

### Patch Changes

- Updated dependencies [772b92a]
  - @egen-civitas/esm-embed-protocol@0.13.0
  - @egen-civitas/esm-embed-client@0.13.1
  - @egen-civitas/esm-embed-host@0.12.2

## 0.9.0

### Minor Changes

- 94ab5bd: B12 — `createTestShell` (sous-chemin `@egen-civitas/sdk/testing`) : Shell simulé pour tester une app EGEN dans le mode `embedded` (vrai `HostConnection` en mémoire) ou `standalone`, sans navigateur ni Core. Expose `app`, `calls`, `notifications`, `published`, `provide`, `emit.*`, `hostDown`, `advance`, `destroy` ; valide le manifeste comme le Shell. `createTestHost` gagne l'option `providers`, `providers` (fournisseurs vivants) et `hostDown()`. `@egen-civitas/esm-embed-testing` devient pair facultatif du SDK.

### Patch Changes

- Updated dependencies [6e10d7e]
- Updated dependencies [1e5122b]
  - @egen-civitas/esm-embed-host@0.12.1

## 0.8.0

### Minor Changes

- 6af1520: A4 : `defineRuntimeConformance` (contrat commun à tous les runtimes : embarqué, autonome, factice) et tests de types du SDK (`*.test-d.ts`). A5 (D-04) : le vocabulaire « platform feature » désigne la capacité de plateforme native — alias `hasPlatformFeature`, `setPlatformFeatureResolver`, `PlatformFeatureName`, `EgenPlatformFeatureExtensions` dans `esm-globals` (noms historiques inchangés). Le SDK réexporte davantage de types publics.

## 0.7.9

### Patch Changes

- Updated dependencies [ff2b3de]
  - @egen-civitas/esm-embed-protocol@0.12.0
  - @egen-civitas/esm-embed-client@0.13.0
  - @egen-civitas/esm-embed-host@0.12.0

## 0.7.8

### Patch Changes

- Updated dependencies [37a82ef]
  - @egen-civitas/esm-embed-protocol@0.11.0
  - @egen-civitas/esm-embed-client@0.12.0
  - @egen-civitas/esm-embed-host@0.11.0

## 0.7.7

### Patch Changes

- Updated dependencies [259cae8]
- Updated dependencies [186ccfa]
  - @egen-civitas/esm-embed-protocol@0.10.0
  - @egen-civitas/esm-embed-client@0.11.0
  - @egen-civitas/esm-embed-host@0.10.0

## 0.7.6

### Patch Changes

- Updated dependencies [bd63b5d]
  - @egen-civitas/esm-embed-protocol@0.9.0
  - @egen-civitas/esm-embed-client@0.10.0
  - @egen-civitas/esm-embed-host@0.9.0

## 0.7.5

### Patch Changes

- Updated dependencies [177a545]
  - @egen-civitas/esm-embed-protocol@0.8.0
  - @egen-civitas/esm-embed-client@0.9.0
  - @egen-civitas/esm-embed-host@0.8.0

## 0.7.4

### Patch Changes

- Updated dependencies [d74087b]
  - @egen-civitas/esm-embed-protocol@0.7.0
  - @egen-civitas/esm-embed-client@0.8.0
  - @egen-civitas/esm-embed-host@0.7.1

## 0.7.3

### Patch Changes

- Updated dependencies [b3c354a]
  - @egen-civitas/esm-embed-host@0.7.0
  - @egen-civitas/esm-embed-client@0.7.0

## 0.7.2

### Patch Changes

- Updated dependencies [540aad2]
  - @egen-civitas/esm-embed-client@0.6.0

## 0.7.1

### Patch Changes

- 7262ec9: `egen.navigation.bind(adaptateur)` : la navigation partagée Core ↔ app, dans les deux sens, en une seule implémentation pour toutes les apps (au lieu d'une colle à refaire dans chaque app).

  - app → Core : annonce de la page d'ouverture puis de chaque changement (dédoublonnée, titre borné à 300) ;
  - Core → app : page demandée à l'ouverture (`initial`) puis chaque `goto`, jamais pour un chemin non interne, **sans écho** vers le Core ;
  - page introuvable : un chemin que l'app ne connaît pas (`isKnown`) est délégué au Core (`navigation.notFound`) ;
  - pages qui ne s'ouvrent pas par lien (`resolve`) : le Core est corrigé par un remplacement de l'entrée d'historique ;
  - routeur asynchrone : la page tout juste ouverte est annoncée explicitement, jamais l'ancienne ;
  - sans hôte ou sans la capacité `navigation` : ne fait rien. Retourne la fonction d'arrêt.

  Testing : test de bout en bout (vrai RPC) avec le simulateur.

- Updated dependencies [7262ec9]
  - @egen-civitas/esm-embed-client@0.5.0

## 0.7.0

### Minor Changes

- 8cb58ba: Contrat « page introuvable » : une app embarquée ne rend plus sa propre 404, elle la délègue au Shell.

  - **protocole** : méthode `navigation.notFound(path?)` (chemin interne ou aucun argument ; tout autre argument est rejeté) dans la capacité `navigation` existante (aucune nouvelle capacité, rétrocompatible).
  - **hôte** : option `onNotFound({ path })` de `createEmbedHost` ; le chemin est normalisé et débarrassé des paramètres sensibles, l'appel est limité en débit comme `report`. Sans callback : accepté, sans effet.
  - **client** : `egen.navigation.notFound(path?)`.
  - **testing** : le simulateur journalise `notFound` dans `calls`.

### Patch Changes

- Updated dependencies [8cb58ba]
  - @egen-civitas/esm-embed-protocol@0.6.0
  - @egen-civitas/esm-embed-host@0.6.0
  - @egen-civitas/esm-embed-client@0.4.0

## 0.6.0

### Minor Changes

- 2a240fc: `egen-embed-check --probe` vérifie aussi la déclaration publiée à `<url>/egen-config.json` (voie normale, doc 17 §7) : présence (404 = information sur le second recours), absence de redirection, JSON et forme valides selon le protocole, écart avec la déclaration contrôlée (champs nommés) et rappel `Cache-Control: no-store` (le Core fige son SHA-256).

### Patch Changes

- Updated dependencies [1e9983d]
  - @egen-civitas/esm-embed-protocol@0.5.1

## 0.5.0

### Minor Changes

- 721c7f8: Droits d'iframe négociés et voie unique SDK.

  - **protocole** : bloc `iframe` (`sandbox[]`, `allow[]`) dans la déclaration `egen-config.json` (demande) et dans le plafond approuvé ; listes blanches strictes (`IFRAME_SANDBOX_TOKENS`, `IFRAME_ALLOW_TOKENS`, jamais de `allow-top-navigation*`) ; `validateIframeRights`, `effectiveIframe` (demande ∩ plafond), `sanitizeIframeRights` ; `config` publique validée (≤ 8 Ko) ; `ApprovedGrants` accepte `iframe`. **Breaking** : `SUPPORTED_PROTOCOLS` ne contient plus que `2` (le protocole 1 / pont 1.1 est retiré) ; `negotiateProtocol(1)` → `null`.
  - **hôte** : option `iframe` (droits effectifs) qui étend le socle et pose les attributs `sandbox` et `allow`, avec revalidation par liste blanche. **Breaking** : l'option `sandbox` est remplacée par `iframe` ; l'option `legacy` et le pont 1.1 (`handleLegacy`, `legacySend`) sont retirés ; la poignée de main ne propose plus que le protocole 2.
  - **testing** : `createTestHost` accepte `manifestIframe` et expose `iframe` (droits effectifs) ; `egen-embed-check` valide la forme `iframe`, rappelle l'approbation requise et signale les permissions sensibles ; le simulateur applique les droits d'iframe.
  - **client** : documentation (les droits se demandent dans `egen-config.json`), le manifeste s'appelle désormais `egen-config.json`.

### Patch Changes

- Updated dependencies [721c7f8]
- Updated dependencies [721c7f8]
  - @egen-civitas/esm-embed-protocol@0.5.0
  - @egen-civitas/esm-embed-host@0.5.0
  - @egen-civitas/esm-embed-client@0.3.1

## 0.4.0

### Minor Changes

- 3300bac: Toasts partagés : le Core est l'afficheur, l'app notifie en temps réel sans doublon. Politique d'opérateur dans le grant `notifications` (`exclusive`, défaut vrai ; `rate`, défaut 10 par 10 s), `id` de dédoublonnage, réponse `{ displayed }`, anti-spam `RATE_LIMITED`. Client : `egen.notify(toast, local?)` (point d'entrée unique, repli local si le Core n'affiche pas), `egen.coreDisplaysNotifications`, hook `useEgenNotify`. Hôte : le fournisseur peut répondre `false` (doublon). Testing : hôte de test, conformité et vérificateur couvrent le modèle.
- b2d283e: Retrait radical de l'ancienne couche d'assistance par agent. Elle était trop rigide et sera reconstruite sur une base saine, selon la nouvelle architecture documentée dans le dépôt Core (dossier de documentation de l'intégration de l'agent).

  - **Packages supprimés** : les sept packages de l'ancienne couche (configuration, canal, contexte, événements, extensions, outils, façade). Le tag `pre-retrait-assistance-2026-11-25` conserve l'état précédent.
  - `esm-framework` : ne ré-exporte plus la façade de l'ancienne couche. **Rupture** pour tout consommateur qui l'importait via `esm-framework`.
  - `esm-styleguide` : le dossier `assistant/` est supprimé (orbe, robot 3D, scène Spline, saisie de prompt, fond d'érosion, modale « verre d'eau », audio), ainsi que les jetons CSS `--ui-*` dédiés à cette couche et les dépendances `three`, `@react-three/fiber`, `@splinetool/*`.
  - `esm-app-shell` : le pont des variables d'environnement de l'ancienne couche vers `window` est supprimé (configuration, gabarit `index.ejs`, bootstrap natif). Le garde-fou des ponts ne porte plus que sur `EGEN_TENANT_*`.
  - `rspack-config` : le préfixe de variable publique de l'ancienne couche est retiré de `PUBLIC_ENV_PREFIXES`.
  - `esm-embed-*` : la capacité d'outils pilotés par un agent est retirée du catalogue du SDK embed (protocole, hôte, client, simulateur et vérificateur de test).

### Patch Changes

- Updated dependencies [3300bac]
- Updated dependencies [b2d283e]
  - @egen-civitas/esm-embed-protocol@0.4.0
  - @egen-civitas/esm-embed-client@0.3.0
  - @egen-civitas/esm-embed-host@0.4.0

## 0.3.0

### Minor Changes

- 36eb684: **Changement incompatible : le SDK est recentré sur ce dont le Core est lui-même la source.** Retrait des capacités `session`, `permissions`, `theme` et `api` (identité, droits, thème et appels API viennent de Keycloak, des backends et du service de thèmes ; le Core ne les relaie pas, ce qui supprime une classe entière de failles). Retrait de `pickFields`, des chemins d'API, de `createFetchApiProvider`, des hooks `useEgenSession`/`useEgenTheme`, et de la session dans le pont 1.1. Une demande de capacité retirée est rejetée avec la raison et la voie à suivre (`REMOVED_CAPABILITIES`).

  Ajout de la capacité `extensions` (découverte des extensions d'un slot, grants `discover`/`contribute` par slot) et des contributions déclaratives `extensions[]` du manifeste (composants d'une app embarquée injectés dans les slots du Core), avec validation (`iconUrl` même origine, 4 Ko de meta) et `allowedContributions`. Hooks React `useEgenLocale`, `useEgenTenant`, `useEgenExtensions`.

### Patch Changes

- Updated dependencies [36eb684]
  - @egen-civitas/esm-embed-protocol@0.3.0
  - @egen-civitas/esm-embed-client@0.2.0
  - @egen-civitas/esm-embed-host@0.3.0

## 0.2.0

### Minor Changes

- 18cec62: Sécurité : `api.fetch` avec `path` est désormais **deny-by-default** (liste `paths` obligatoire dans le grant, normalisation anti-contournement : `..`, `%2e`, `//`…) pour qu'une app embarquée ne puisse pas appeler tout l'API du Core avec la session de l'utilisateur ; `negotiateCapabilities` ignore les entrées malformées ; tests de fuzz déterministes. Outillage : `egen-embed-check` (manifeste, capacités, `frame-ancestors`).

### Patch Changes

- Updated dependencies [18cec62]
  - @egen-civitas/esm-embed-protocol@0.2.0
  - @egen-civitas/esm-embed-host@0.2.0
  - @egen-civitas/esm-embed-client@0.1.1

## 0.1.0

### Minor Changes

- d70760d: Nouveau paquet : hôte de test en mémoire (`createTestHost`), suite de conformité du protocole v2 (`defineConformance`), simulateur de Shell (`egen-embed-sim`).

### Patch Changes

- Updated dependencies [10f0584]
- Updated dependencies [744cd20]
- Updated dependencies [cf9d90d]
  - @egen-civitas/esm-embed-client@0.1.0
  - @egen-civitas/esm-embed-protocol@0.1.0
  - @egen-civitas/esm-embed-host@0.1.0
