# @egen-civitas/sdk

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
