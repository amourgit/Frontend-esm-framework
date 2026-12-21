# @egen-civitas/sdk

## 0.12.1

### Patch Changes

- Updated dependencies [4c85656]
  - @egen-civitas/esm-embed-protocol@0.16.0
  - @egen-civitas/esm-embed-client@0.14.1
  - @egen-civitas/esm-embed-testing@0.11.1

## 0.12.0

### Minor Changes

- 59b3f83: Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-embed-protocol@0.15.0
  - @egen-civitas/esm-embed-client@0.14.0
  - @egen-civitas/esm-embed-testing@0.11.0

## 0.11.0

### Minor Changes

- b03b07a: Intents — paramètres de requête (D-06b). `provides[].query` : liste fermée (≤ 20 noms) des paramètres de requête que l'app fournisseuse accepte en plus du chemin ; refus à la validation d'un doublon, d'un paramètre sensible (`token`, `code`… et `navigation.sensitiveParams`) ou d'un nom déjà présent dans le chemin. `expandIntentPath(gabarit, params, query)` ne transporte que ces paramètres (valeurs encodées), écarte et liste les autres (`ignored`). `DEFAULT_SENSITIVE_PARAMS` et `isSensitiveParam` deviennent la source unique du protocole (l'hôte les réexporte). `createTestShell` sert `query` et signale les paramètres écartés dans `shell.warnings`.

### Patch Changes

- Updated dependencies [b03b07a]
  - @egen-civitas/esm-embed-protocol@0.14.0
  - @egen-civitas/esm-embed-client@0.13.2
  - @egen-civitas/esm-embed-testing@0.10.1

## 0.10.0

### Minor Changes

- 772b92a: Intents (lot C4) — briques communes. `esm-embed-protocol` : `expandIntentPath(gabarit, params)` remplace les paramètres `:nom` du chemin d'un intent (`provides[].path`) par des valeurs encodées ; paramètre manquant ou de type refusé ⇒ échec explicite, aucune valeur ne sort de son segment. `esm-embed-testing` : option `intents` de `createTestHost` (`navigation.intent` servie, `NOT_FOUND` si inconnu). `sdk` : `createTestShell` sert par défaut les intents déclarés dans `provides` du manifeste (sous `/<route>`), ou une table fournie, ou `intents: false`.

### Patch Changes

- Updated dependencies [772b92a]
  - @egen-civitas/esm-embed-protocol@0.13.0
  - @egen-civitas/esm-embed-testing@0.10.0
  - @egen-civitas/esm-embed-client@0.13.1

## 0.9.0

### Minor Changes

- 94ab5bd: B12 — `createTestShell` (sous-chemin `@egen-civitas/sdk/testing`) : Shell simulé pour tester une app EGEN dans le mode `embedded` (vrai `HostConnection` en mémoire) ou `standalone`, sans navigateur ni Core. Expose `app`, `calls`, `notifications`, `published`, `provide`, `emit.*`, `hostDown`, `advance`, `destroy` ; valide le manifeste comme le Shell. `createTestHost` gagne l'option `providers`, `providers` (fournisseurs vivants) et `hostDown()`. `@egen-civitas/esm-embed-testing` devient pair facultatif du SDK.

### Patch Changes

- Updated dependencies [94ab5bd]
  - @egen-civitas/esm-embed-testing@0.9.0

## 0.8.0

### Minor Changes

- eab593c: Adaptateurs (B10) : `@egen-civitas/sdk/react` (`EgenProvider`, `useEgen` → `EgenApp`, hooks locale/tenant/extensions/notify/event, et ajouts `useEgenNavigation`, `useEgenState`, `useEgenBeforeLeave`, `useEgenFormat`), `@egen-civitas/sdk/vue` (`createEgenPlugin` + composables, `close()` à `app.unmount()`), `@egen-civitas/sdk/browser` (bundle ESM autonome pour une import map, sans import nu). React et Vue sont des pairs optionnels. Les exemples de la doc d'usage (React, Vue, JavaScript natif) sont exécutés dans les tests.

## 0.7.1

### Patch Changes

- 6af1520: A4 : `defineRuntimeConformance` (contrat commun à tous les runtimes : embarqué, autonome, factice) et tests de types du SDK (`*.test-d.ts`). A5 (D-04) : le vocabulaire « platform feature » désigne la capacité de plateforme native — alias `hasPlatformFeature`, `setPlatformFeatureResolver`, `PlatformFeatureName`, `EgenPlatformFeatureExtensions` dans `esm-globals` (noms historiques inchangés). Le SDK réexporte davantage de types publics.

## 0.7.0

### Minor Changes

- ff2b3de: Audit du Shell (A6) : `HostProviders.audit` reçoit des événements SANS charge utile (`connection.opened|closed`, `call`, `subscribe` : module, capacité, méthode, résultat, durée). Télémétrie étendue (B9) : `telemetry.error`, `trace` (mesure sans gêner le résultat) et `health` ; politique opérateur du grant `telemetry` (`levels`, `sampleRate`, jamais d'échantillonnage des erreurs/health), plafonds de confidentialité (message 2000, pile 4096, détail 500, contexte 8 Kio), masquage `redact` par le Shell, repli sur `log`/`metric` pour un fournisseur plus ancien ; `diagnose()` expose `rttMs` et `recentErrors`.

### Patch Changes

- Updated dependencies [ff2b3de]
  - @egen-civitas/esm-embed-protocol@0.12.0
  - @egen-civitas/esm-embed-client@0.13.0

## 0.6.0

### Minor Changes

- 37a82ef: Locale et configuration étendues (B8), additives : `locale.set` (demande, grant `write` approuvé par l'opérateur), `locale.fallbackChain` (restreinte aux `locales` du manifeste), `locale.format.date/number/relativeTime` (local, dans la langue du Shell) ; `config.getValue(path, fallback)` (chemins protégés) et `config.environment()` (clés fermées `{ name, appBaseUrl }`, fournisseur optionnel `environment`). Helpers `buildFallbackChain` et `isLocaleTag`.

### Patch Changes

- Updated dependencies [37a82ef]
  - @egen-civitas/esm-embed-protocol@0.11.0
  - @egen-civitas/esm-embed-client@0.12.0

## 0.5.0

### Minor Changes

- 259cae8: Événements étendus (B6), additifs : `publish(topic, payload, { to, correlationId, v })`, abonnement enveloppe `events.on` (`EgenEvent` avec `meta.source` posé par le Shell, non falsifiable), `once`, `request`/`respond` (corrélation, délai 10 s, `TIMEOUT`), `define` (sujets typés validés localement). L'hôte applique le ciblage `to` et fournit le bus de référence `createEventBus`. Les fournisseurs et clients plus anciens restent compatibles (`source` vaut `unknown` sans `meta` du fournisseur ; `subscribe` historique inchangé).
- 186ccfa: Notifications et dialogues étendus (B7), additifs : `notifications.show` renvoie une poignée `{ id, displayed, closed, dismiss }` (`closed` : `user | timeout | api | deduplicated`, jamais pendante) ; `notifications.dismiss` ; action de toast `{ label, topic }` (le Shell publie `topic` sur le bus, aucun code exécuté) ; `dialogs.alert` (servie seulement si le Core la fournit, pas de `prompt`). Nouveau contrat fournisseur optionnel `NotificationShown` (`closed`, `dismiss`) et `dialogs.alert`.

### Patch Changes

- Updated dependencies [259cae8]
- Updated dependencies [186ccfa]
  - @egen-civitas/esm-embed-protocol@0.10.0
  - @egen-civitas/esm-embed-client@0.11.0

## 0.4.0

### Minor Changes

- bd63b5d: Cycle de vie (B5), additif : état commun (`connecting`, `ready`, `active`, `hidden`, `closing`, `closed`, `failed`, `standalone`), `lifecycle.onBeforeLeave` (plusieurs gardes, un garde défaillant ne bloque jamais), `onClosing` (≤ 2 s, au mieux en iframe), `onError`, `onStateChange`, alias `onVisibilityChange`/`onFocusChange` ; nouvelle méthode hôte → app `lifecycle.closing` et `host.close()` (fermeture ordonnée) ; `connect({ onDiagnostic })` et `app.state` dans le SDK ; visibilité locale en mode autonome.

### Patch Changes

- Updated dependencies [bd63b5d]
  - @egen-civitas/esm-embed-protocol@0.9.0
  - @egen-civitas/esm-embed-client@0.10.0

## 0.3.0

### Minor Changes

- 177a545: Navigation étendue (B4), additive : `navigate(to, options)` renvoie `{ status: 'done' | 'blocked' }` (replace, newTab, query, hash, relativeTo), nouvelles méthodes `current`, `exists`, `back`, `canGoBack`, `intent`, `link` ; l'hôte sert `current`/`back`/`canGoBack` par défaut et `exists`/`intent` via `routeExists`/`intents` ; garde de sortie (`canLeave`) avant de quitter l'app ; code `NOT_FOUND` sur route ou intent inconnu. Un Shell plus ancien répond `UNKNOWN_METHOD` pour les nouvelles méthodes.

### Patch Changes

- Updated dependencies [177a545]
  - @egen-civitas/esm-embed-protocol@0.8.0
  - @egen-civitas/esm-embed-client@0.9.0

## 0.2.0

### Minor Changes

- d74087b: Réforme SDK EGEN (lots A/B) : façade `@egen-civitas/sdk` (`connect`, `EgenApp`, `EgenError`, modes embarqué/autonome, `required`, `diagnose`) ;
  manifeste v2 additif et codes d'erreur additionnels (repli `INTERNAL` côté ancien hôte) ; `sdkVersion` dérivé du package.json ;
  référence des capacités générée depuis le catalogue ; transport du client abstrait (`RpcLike`).

### Patch Changes

- Updated dependencies [d74087b]
  - @egen-civitas/esm-embed-protocol@0.7.0
  - @egen-civitas/esm-embed-client@0.8.0
