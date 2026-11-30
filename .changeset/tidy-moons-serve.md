---
'@egen-civitas/esm-extensions': minor
'@egen-civitas/esm-styleguide': patch
'@egen-civitas/esm-app-shell': patch
---

Écran de chargement du shell refondu :

- **Plus jamais l'ancien loader** : `LoadingScreen` rend le slot `loading-screen-slot` sans repli et les overlays de boot/page ne sont plus pré-remplis par `loaderMarkup()` — l'overlay reste transparent jusqu'à ce qu'une app (ex. `esm-branding-app`) fournisse son écran de chargement.
- **Le splash attend que tout soit prêt** : `esm-extensions` expose `getPendingExtensionRenderCount`/`subscribePendingExtensionRenders` (parcours de `renderExtension` : chargement du lifecycle + montage du parcel) et `esm-app-shell` ne ferme plus le loader juste après `start()` — il attend le premier `single-spa:routing-event` (apps montées) puis la fin de tous les parcels d'extensions (topbar, zones, menus…), avec fenêtre de quiétude et borne de 30 s. Les contributions des apps n'apparaissent plus en différé après la fermeture du loader.

`esm-app-shell` est reconstruit car il embarque `esm-styleguide` et `esm-extensions` dans son bundle.
