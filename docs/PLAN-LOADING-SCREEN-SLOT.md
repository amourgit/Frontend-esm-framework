# Plan — Écran de chargement piloté par slot d'extension (`loading-screen-slot`)

> Suivi de l'implémentation. Deux repos : **Frontend-esm-framework** (primitive shell) et
> **Frontend-esm-core** (fournisseur du loader EGEN glass). Contrainte absolue : le framework ne
> dépend de **rien** dans le Core — le sens de dépendance reste Core → framework.

## 1. Contexte et constats

### Le loader actuel (framework, `esm-styleguide/src/spinner/`)

| Loader | API | Déclencheur | Rendu actuel |
|---|---|---|---|
| Splash de boot | `renderLoadingSpinner(target)` (`index.ts`) | `run.ts` du shell, avant le styleguide | `innerHTML = loaderMarkup()` (SVG gooey arc), overlay `.egen-loader-overlay` fixed |
| Loader de page | `showPageLoader()` (`page-loader.ts`) | `setupPageTransitions` (before/routing-event single-spa) + `usePageLoading(loading)` | même markup, overlay `#egen-page-loader`, délai 120 ms, compteur de holds |
| Brique React | `<Loader visible local size label/>` (`loader.component.tsx`) | apps, inline | même markup dans un overlay React |

Le markup (`loader-markup.ts`) reste la **source unique** du pictogramme SVG historique et le
**fallback** quand aucune extension n'est assignée au slot.

### Mécanisme d'extensions (déjà en place, réutilisé tel quel)

- `routes.json` d'une app : `{ "extensions": [{ "name", "slot", "component", "meta" }] }`.
- `registerApp()` → `tryRegisterExtension()` → `registerExtension()` + `attach(slot, name)`
  **à la volée** pour toutes les apps enregistrées (pas seulement l'app active).
- `<ExtensionSlot name>` (esm-react-utils) → `useExtensionSlot` →
  `registerExtensionSlot(moduleName, slotName, state)` + `useAssignedExtensions` (store
  zustand-like réactif : l'UI se met à jour quand les apps déclarent leurs extensions).
- Chaque extension assignée est montée comme **parcel single-spa** (`renderExtension` →
  `mountRootParcel`) dans un `<div>` ; les props parcelle = `{ ...state, _meta, _extensionContext }`.
- `state` du slot est poussé à chaque montage de `ExtensionSlot` (`updateExtensionSlotState`),
  donc **le dernier écran de chargement monté gagne** — il n'y en a qu'un à la fois.
- Précédent pour un slot monté hors app : `staggered-menu-extensions.component.tsx` fournit un
  `ComponentContext` de repli `{ moduleName: '@egen-civitas/esm-styleguide' }`.
- Hôtes React shell sans app : `renderToasts`, `renderPageBackground`, `renderSnackbars`…
  utilisent `createRoot(target)` dans esm-styleguide.
- `.egen-loader-overlay` (styles.css) : `position: fixed; inset: 0; display: flex;
  align-items/justify-content: center` → tout contenu React est centré gratuitement.

### Côté Core

- `@egen/ui-kit` exporte `LoadingGlassLogo` via
  `@egen/ui-kit/components/autres/loading-glass-logo` (preset `GlassLogoReveal` : mascot EGEN,
  `transparent` par défaut, `loop` par défaut, fallback visuel sans WebGL).
- `esm-branding-app` est la maison naturelle : lightweight, toujours enregistré, expose déjà sa
  config (`useConfig` + `config-schema.ts`) pour le logo topbar.
- Les apps consomment le framework en **versions publiées** (`^x.y.z`) : le Core n'a pas besoin de
  la nouvelle constante — `routes.json` utilise la string `'loading-screen-slot'`.

## 2. Architecture retenue

```
┌─ esm-extensions ─────────────────────────────────────────────┐
│ LOADING_SCREEN_SLOT = 'loading-screen-slot'                  │
│ LoadingScreenSlotState { source?: 'boot' | 'page' }          │
└──────────────────────────────────────────────────────────────┘
        ▲ constant partagée          ▲ state propagé en props parcel
┌─ esm-styleguide/spinner ───────────┴──────────────────────────┐
│ mountLoadingScreen(target, state) → createRoot → <LoadingScreen>│
│   <ExtensionSlot name=LOADING_SCREEN_SLOT state fallback=SVG> │
│ renderLoadingSpinner → source:'boot'   showPageLoader → 'page'│
└──────────────────────────────────────────────────────────────┘
        ▲ slot 'loading-screen-slot' (routes.json)
┌─ esm-branding-app (Core) ────────────────────────────────────┐
│ loading-screen.component.tsx → <LoadingGlassLogo/>           │
│ config-schema: section `loading` { size, loop } via useConfig │
└──────────────────────────────────────────────────────────────┘
```

Fallback garanti : slot vide / framework standalone / extension retirée par config → pictogramme
SVG historique, strictement identique à aujourd'hui.

## 3. Étapes détaillées

### Étape A — `esm-extensions` : constante du slot

- [x] A1. Créer `packages/framework/esm-extensions/src/loading-screen-slot.ts`
      (`LOADING_SCREEN_SLOT`, `LoadingScreenSlotState`, doc FR style `topbar-slot.ts`).
- [x] A2. Exporter dans `index.ts` (`export *`) et `public.ts` (API publique documentée).
- [x] A3. Vérifier `index-exports.test.ts` (cohérence public/index) + tests package.

### Étape B — `esm-react-utils` : prop `fallback` sur `ExtensionSlot`

- [x] B1. `ExtensionSlot.tsx` : prop `fallback?: React.ReactNode` ; rendu quand
      `extensionsToRender.length === 0` (slot vide, filtré à vide, ou pas encore enregistré).
- [x] B2. Test dans `extensions.test.tsx` : fallback affiché sans extension ; masqué quand une
      extension est attachée.
- [x] B3. Vérifier que les consommateurs existants sont inchangés (prop optionnelle).

### Étape C — `esm-styleguide/spinner` : hôte React + repli SVG

- [x] C1. Créer `src/spinner/loading-screen.tsx` :
  - `LoadingScreen({ state })` : `ComponentContext` dégradé
    (`moduleName: '@egen-civitas/esm-styleguide'`, `featureName: 'loading-screen'`) +
    `<ExtensionSlot name={LOADING_SCREEN_SLOT} state fallback={<LoaderFallback/>}>` ;
    `LoaderFallback` = `loaderMarkup()` en `dangerouslySetInnerHTML` (comme `Loader`).
  - `mountLoadingScreen(target, state?)` : `createRoot(target).render(<LoadingScreen/>)`,
    retourne `unmount()` idempotent.
- [x] C2. `page-loader.ts` : `mount()` appelle `mountLoadingScreen(overlay, { source: 'page' })` ;
      `unmount()` démonte React dans le `setTimeout(EXIT_MS)` existant (avant `remove()`) pour
      préserver le fade-out. Garder compteur `holds`, délai 120 ms, classes anim.
- [x] C3. `index.ts` `renderLoadingSpinner` : `mountLoadingScreen(host, { source: 'boot' })` ;
      `closeLoading` → fade-out + `setTimeout(300)` → `unmount()` puis `host.remove()`.
      Exporter `LoadingScreen`/`mountLoadingScreen` pour tests et réutilisation.
- [x] C4. `Loader` (brique inline) et `usePageLoading` : **inchangés** (`usePageLoading` hérite
      automatiquement du slot via `showPageLoader`). Le `Loader` inline reste le pictogramme SVG
      par choix (widget de styleguide, pas un écran de chargement shell).
- [x] C5. Tests `src/spinner/` (happy-dom) :
  - `loading-screen.test.tsx` (react-utils mocké) : fallback, props `name`/`state` passées au
    `ExtensionSlot`, cycle mount/unmount de `mountLoadingScreen`, `renderLoadingSpinner` et
    `showPageLoader` (montage + retrait après fondu) ;
  - `loading-screen.integration.test.tsx` (**vrai** `ExtensionSlot` + parcel single-spa) :
    extension enregistrée+attachée → composant custom rendu avec `source` en prop, fallback
    masqué ; slot vide → pictogramme SVG. Couvre toute la chaîne hook → store → parcel.

### Étape D — `esm-branding-app` (Core) : fournisseur du loader glass

- [x] D1. `package.json` : ajouter `"@egen/ui-kit": "workspace:*"` (deps + peerDeps selon
      convention des autres apps), `yarn install`.
- [x] D2. `src/config-schema.ts` : section `loading` — `size` (Number, défaut ~160, bornes
      raisonnables) et `loop` (Boolean, défaut true) ; mettre à jour `ConfigSchema`.
- [x] D3. `src/loading-screen/loading-screen.component.tsx` :
  `LoadingGlassLogo` dimensionné via `style` (width/height = `loading.size`), `loop`, prop
  `source` reçue du slot state ; centred par `.egen-loader-overlay` (rien d'autre à faire).
- [x] D4. `src/index.ts` : `export const loadingScreen = getSyncLifecycle(LoadingScreenComponent, options)`.
- [x] D5. `src/routes.json` : extension `{ name: 'loading-screen', slot: 'loading-screen-slot',
      component: 'loadingScreen', online: true, offline: true, order: 0, meta: { global: true } }`.
- [x] D6. Test `loading-screen.test.tsx` : rendu composant (fallback non-WebGL de
      `LoadingGlassLogo`), prop `source`, taille depuis config mockée.
- [x] D7. `yarn install` + build ui-kit si besoin + build/test/lint branding-app.

### Étape E — Vérification transverse

- [x] E1. Framework : `yarn build` + `yarn test` sur esm-extensions, esm-react-utils,
      esm-styleguide ; lint.
- [x] E2. Core : `yarn install` + build turbo branding-app (OK, chunk 1,35 Mo car ui-kit) +
      tests branding-app 14/14 (incl. routes.json) ; `check-framework-peer` et
      `check-nav-routes` OK. Lint : eslint 10 vs `.eslintrc` legacy — cassé repo-wide,
      préexistant, hors scope. Reste : test runtime réel après publication npm.
- [x] E3. Revue : aucune dépendance framework → core (le slot est une string dans
      `routes.json`, `esm-framework` n'est pas touché) ; fallback SVG intact (slot vide /
      framework standalone / extension retirée par config) ; boot progressif vérifié par
      test d'intégration.
- [~] E4. Framework : commit `bbd3ea2` pushé sur `main` (changeset inclus → PR de release
      automatique en CI). Core : en attente de la publication npm pour `yarn deps:egen`
      puis commit final après test runtime.

## 4. Points d'attention / risques

- **Timing boot** : le splash s'affiche avant le chargement des routes.json → fallback SVG
  d'abord, bascule vers le glass dès que `registerApp` attache l'extension (le store est réactif,
  le React root reste monté pendant tout le boot). C'est le comportement voulu.
- **Double enregistrement du slot** : `registerExtensionSlot` ignore un second moduleName
  différent (warning console) — le contexte de repli est fixe, pas de risque.
- **`root.unmount()`** : doit se faire dans le timeout de fade (300 ms), sinon le contenu disparaît
  avant la fin de l'animation.
- **Offline** : extension déclarée `online: true, offline: true` → loader glass aussi hors-ligne.
- **Désactivation** : le déploiement peut retirer l'extension via la config standard des slots
  (`remove`) → retour automatique au loader SVG, sans toucher au code.
- **`state` du slot** : le dernier `ExtensionSlot` monté écrase l'état — un seul écran de
  chargement à la fois, donc `source` est toujours correct.

## 5. Hors scope (volontaire)

- Le `<Loader>` inline de styleguide reste en SVG (brique réutilisable dans les apps).
- Pas de composant de chargement injectable par config de shell (option B) : le slot + la config
  propre à `esm-branding-app` couvrent déjà tout le contrôle depuis le Core, sans second mécanisme.

## 6. Itération 2 — « plus jamais l'ancien loader » + « le splash attend tout »

Retour runtime : le SVG historique restait visible pendant tout le boot (fallback du slot
+ `innerHTML` immédiat) et le glass n'apparaissait qu'à la toute fin ; en outre `closeLoading`
s'exécutait juste après `start()`, donc AVANT la fin du premier montage single-spa — les
contributions des apps (topbar…) surgissaient en différé une fois le loader fermé.

- [x] F1. Suppression du pictogramme SVG partout sur le chemin de l'écran de chargement :
      `LoadingScreen` ne passe plus de `fallback` à `ExtensionSlot`, et les `innerHTML =
      loaderMarkup()` de `renderLoadingSpinner`/`showPageLoader` sont retirés (sinon le SVG
      flasherait avant même le premier rendu React). L'overlay reste transparent tant qu'aucune
      app n'a fourni son écran — le shell ne montre jamais d'autre loader que celui de l'app.
      `<Loader>` inline (brique styleguide) inchangé.
- [x] F2. Côté Core (`esm-branding-app`) : `LoadingGlassLogo` chargé en `React.lazy` +
      `webpackPrefetch` — l'entrée de l'app reste légère (~100 kB), le chunk moteur WebGL
      (~1,4 Mo) est préchargé dès le fetch de l'entrée ; `Suspense` affiche la mascotte EGEN
      statique (`branding/egen-logo-icon.png`) pendant l'arrivée du moteur.
- [x] F3. Attente de l'interface complète : `esm-extensions` expose
      `getPendingExtensionRenderCount`/`subscribePendingExtensionRenders` (instrumentation de
      `renderExtension` : `load()` + `mountPromise` du parcel, échec inclus). `esm-app-shell`
      crée `firstRoutingEvent()` avant `start()` puis `waitForInitialInterface()` après
      `runShell` : 1er `single-spa:routing-event` (apps actives montées) → compteur de parcels
      à zéro pendant 150 ms (quiétude) → `closeLoading`. Borné à 30 s : le loader ne bloque
      jamais le démarrage. `initial-settle.ts` + tests (3 verts).
- [x] F4. Vérifications : esm-extensions 101 tests, app-shell 155 tests (seul
      `publish-contract.test.ts` échoue — `npm pack --json` sous npm 12, préexistant et sans
      rapport), styleguide spinner 7 tests, builds tsc+rspack OK. Dist branding-app : entrée
      allégée, chunk glass async + prefetch confirmé dans le buildmanifest.

Limite connue : les parcels workspaces/modales (mountRootParcel direct hors `renderExtension`)
ne sont pas comptés — ils sont déclenchés à la demande, hors « interface courante » au boot.
