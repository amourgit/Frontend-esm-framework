---
'@egen-civitas/esm-extensions': minor
'@egen-civitas/esm-react-utils': minor
'@egen-civitas/esm-styleguide': minor
'@egen-civitas/esm-app-shell': patch
---

Écran de chargement du shell rendu via un slot d'extension : `LOADING_SCREEN_SLOT` (`loading-screen-slot`) dans `esm-extensions`, prop `fallback` sur `ExtensionSlot` dans `esm-react-utils`, et `LoadingScreen`/`mountLoadingScreen` dans `esm-styleguide` — le splash de boot et le loader de page affichent désormais les extensions assignées au slot (état `source: 'boot' | 'page'` transmis en props), avec le pictogramme SVG historique en repli. `esm-app-shell` est reconstruit car il embarque `esm-styleguide` dans son bundle.
