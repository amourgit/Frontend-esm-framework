# @egen-civitas/esm-app-shell

## 5.0.1

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-theme`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [cfaa0d4]
  - @egen-civitas/esm-theme@3.0.0

## 5.0.0

### Major Changes

- 59b3f83: Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-api@4.0.0
  - @egen-civitas/esm-framework@7.0.0
  - @egen-civitas/esm-react-utils@3.2.0
  - @egen-civitas/esm-globals@3.0.0
  - @egen-civitas/esm-offline@1.0.5
  - @egen-civitas/esm-styleguide@7.8.1
  - @egen-civitas/esm-config@2.0.1
  - @egen-civitas/esm-platform@1.3.2
  - @egen-civitas/esm-state@1.0.4
  - @egen-civitas/esm-utils@2.0.1

## 4.5.1

### Patch Changes

- b256307: Correctif cible native : les polices du thème ne sont plus chargées depuis Google Fonts.

  La CSP native impose `font-src 'self'` et l'artefact doit rester autonome : `setupTheme()` est appelé avec `runtime.fonts: false` hors Web, et le script de démarrage ne rejoue plus depuis le cache que les feuilles de même origine (chemin ou URL absolue de l'application). Un `resolveHref` auto-hébergé reste possible via `runtime.fonts`.

## 4.5.0

### Minor Changes

- fc07f64: Thème : squelette étendu TokiForge, vocabulaire ouvert, cache de démarrage et typographie réellement appliquée.

  - `esm-theme` : porte le squelette étendu de TokiForge (`tokens`, couleurs dérivées, politique, document `egen-tokens.json`) ; plus aucune clé ni groupe inconnu n'est ignoré (assainissement tolérant `sanitizeThemeStyles`, clés d'extension via `getExtensions()`) ; cache `localStorage` revalidé à chaque démarrage (ETag), synchronisation entre onglets et au retour au premier plan ; chargement des polices du thème ; `getThemeState`, `resetThemeCache`.
  - `esm-app-shell` : le script du `<head>` pose le thème de la dernière visite (CSS et polices) dès la première peinture.
  - `esm-styleguide` : repliers déplacés dans la couche `egen-fallback` (le thème gagne toujours, quel que soit l'ordre des feuilles) ; typographie du thème appliquée (`html`, titres, code, champs), classes `.typo-*`, alias Tailwind complets (tailles 5xl–9xl, graisses, interlignes, crénages).
  - `tailwind-preset` : `font-heading`, `font-body`, `font-display`, `font-ui`, `font-code`.

### Patch Changes

- Updated dependencies [fc07f64]
  - @egen-civitas/esm-theme@2.1.0
  - @egen-civitas/esm-styleguide@7.8.0

## 4.4.3

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-api`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [d8a8e14]
  - @egen-civitas/esm-api@3.1.0

## 4.4.2

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [131d274]
  - @egen-civitas/esm-styleguide@7.7.1

## 4.4.1

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [bf2cd26]
  - @egen-civitas/esm-styleguide@7.7.0

## 4.4.0

### Minor Changes

- c2b2351: Canal `.env` `EGEN_CTX_*` : deux variables de plus relayées vers `window` — `EGEN_CTX_DEFAULT_SPACE_NAME` (`egenCtxDefaultSpaceName`) et `EGEN_CTX_DEFAULT_SITE_NAME` (`egenCtxDefaultSiteName`), les noms affichés de l'Espace et du Site par défaut du système de contexte (Core). Le framework ne fait que les transporter (aucun défaut, aucune validation : le Core exige leur présence dès que son système est actif).

### Patch Changes

- Updated dependencies [c2b2351]
  - @egen-civitas/esm-globals@2.8.0

## 4.3.1

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-globals`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [6af1520]
  - @egen-civitas/esm-globals@2.7.0

## 4.3.0

### Minor Changes

- aea1faa: Ajout du canal `.env` `EGEN_CTX_*` (système de contexte organisationnel Espace/Site, côté Core) : le préfixe devient public (`PUBLIC_ENV_PREFIXES`), le shell et `egen develop` relaient les 13 variables vers `window.egenCtx*` (mêmes mécaniques que `EGEN_TENANT_*`), les globals sont typés dans `esm-globals`, et `.env.defaults` fixe `EGEN_CTX_MODE=off` (système éteint par défaut, aucune trace dans le rendu quand rien n'est défini). Un test de dérive verrouille la synchronisation des tables du pont.

### Patch Changes

- Updated dependencies [aea1faa]
  - @egen-civitas/esm-globals@2.6.0

## 4.2.0

### Minor Changes

- aba8fe5: Correctif de la détection des déploiements : une SPA déjà chargée ne retélécharge pas ses modules, donc les ETag des ressources interceptées ne suffisent pas — le SW sonde désormais `version.json` (endpoint `serve-prod` : hash des `dist/` shell/apps/externes, `no-store`) toutes les 30 s d'activité et à son démarrage, en plus du suivi ETag/Last-Modified par ressource. Sans endpoint `version.json` (hôtes autres que `serve-prod`), la sonde est simplement inactive.

## 4.1.0

### Minor Changes

- b352b7f: Le service worker Workbox est de nouveau produit et fonctionnel : le code `src/service-worker/` (mort jusqu'ici — dépendances workbox manquantes, aucun build n'émettait `service-worker.js`) est bundlé par `tools/build-service-worker.js` dans `dist/` (production) et `lib/` (développement), avec le manifeste de précache `__WB_MANIFEST` généré depuis les fichiers réellement émis.

  - **SW partout, plus seulement en offline** : `serviceWorker` est désormais indépendant d'`offline` dans `initializeSpa` ; le shell enregistre le SW dès que `window.serviceWorkerEnabled` est vrai, tandis que les données hors ligne et le précache des dépendances restent conditionnés à `offlineEnabled` (cible native inchangée).
  - **Détection des nouveaux déploiements** : le SW enregistre l'ETag/Last-Modified des ressources servies sous le scope SPA (table Dexie `resourceVersions`) ; quand une version change, il notifie les fenêtres contrôlées (`egen:update-available`), et le shell affiche un toast « Reload » — les sessions SPA longues ne restent plus sur l'ancien code jusqu'au prochain rechargement manuel.

## 4.0.17

### Patch Changes

- 7de7e1d: Écran de chargement du shell refondu :

  - **Plus jamais l'ancien loader** : `LoadingScreen` rend le slot `loading-screen-slot` sans repli et les overlays de boot/page ne sont plus pré-remplis par `loaderMarkup()` — l'overlay reste transparent jusqu'à ce qu'une app (ex. `esm-branding-app`) fournisse son écran de chargement.
  - **Le splash attend que tout soit prêt** : `esm-extensions` expose `getPendingExtensionRenderCount`/`subscribePendingExtensionRenders` (parcours de `renderExtension` : chargement du lifecycle + montage du parcel) et `esm-app-shell` ne ferme plus le loader juste après `start()` — il attend le premier `single-spa:routing-event` (apps montées) puis la fin de tous les parcels d'extensions (topbar, zones, menus…), avec fenêtre de quiétude et borne de 30 s. Les contributions des apps n'apparaissent plus en différé après la fermeture du loader.

  `esm-app-shell` est reconstruit car il embarque `esm-styleguide` et `esm-extensions` dans son bundle.

- Updated dependencies [7de7e1d]
  - @egen-civitas/esm-styleguide@7.6.1

## 4.0.16

### Patch Changes

- bbd3ea2: Écran de chargement du shell rendu via un slot d'extension : `LOADING_SCREEN_SLOT` (`loading-screen-slot`) dans `esm-extensions`, prop `fallback` sur `ExtensionSlot` dans `esm-react-utils`, et `LoadingScreen`/`mountLoadingScreen` dans `esm-styleguide` — le splash de boot et le loader de page affichent désormais les extensions assignées au slot (état `source: 'boot' | 'page'` transmis en props), avec le pictogramme SVG historique en repli. `esm-app-shell` est reconstruit car il embarque `esm-styleguide` dans son bundle.
- Updated dependencies [bbd3ea2]
  - @egen-civitas/esm-react-utils@3.1.0
  - @egen-civitas/esm-styleguide@7.6.0

## 4.0.15

### Patch Changes

- e9d1871: Thème : plus aucune couleur de marque en dur. `Brand color #1/#2/#3` valent désormais `''` par défaut (= `--primary` du thème) et `brand.ts` ne les applique que si elles sont renseignées. Les jetons `--*-hover` / `--*-active` et `--link-hover` n'utilisent plus de mélange avec le noir (équivalents `/90` et `/80`), `--overlay` dérive de `--foreground`, fond de workspace sur `--background`, textes cohérents avec leur surface (`-foreground`), paliers d'alpha alignés sur Tweakcn.
- Updated dependencies [ce39e9c]
- Updated dependencies [e9d1871]
  - @egen-civitas/esm-styleguide@7.5.0

## 4.0.14

### Patch Changes

- f5635c1: Suppression des échelles de couleurs dérivées (`primary-50…950`, `secondary-*`, `destructive-*`/`error-*`, `success|warning|info-*` sauf `-500`, `neutral-*`) du styleguide et du preset Tailwind : utiliser les tokens directs du thème (`primary`, `muted`, `accent`, `card`, `border`…). Ombres alignées sur `--shadow-*`, textes sur surfaces `card`/`popover`/`destructive` avec leur `-foreground`, anneaux de focus sur `--ring`.
- Updated dependencies [f5635c1]
  - @egen-civitas/esm-styleguide@7.4.0

## 4.0.13

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [fb48e6e]
  - @egen-civitas/esm-styleguide@7.3.9

## 4.0.12

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [79302da]
  - @egen-civitas/esm-styleguide@7.3.8

## 4.0.11

### Patch Changes

- d1a73da: Styleguide : rôles de couleurs alignés sur Tweakcn — plus de `foreground/NN` (→ `muted` / `accent` / `border` / `muted-foreground`), plus d'échelles `neutral-*`, plus de `backdrop-filter` ni de dégradés décoratifs ; surfaces sur `card` / `popover` / `muted` / `accent`, teintes d'état normalisées (`/10`, `/25`).
- Updated dependencies [d1a73da]
  - @egen-civitas/esm-styleguide@7.3.7

## 4.0.10

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [f8f37b7]
  - @egen-civitas/esm-styleguide@7.3.6

## 4.0.9

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [7e5cf63]
  - @egen-civitas/esm-styleguide@7.3.5

## 4.0.8

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [ba5defa]
  - @egen-civitas/esm-styleguide@7.3.4

## 4.0.7

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [2afb585]
  - @egen-civitas/esm-styleguide@7.3.3

## 4.0.6

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [d5b6fe9]
  - @egen-civitas/esm-styleguide@7.3.2

## 4.0.5

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [34b23d0]
  - @egen-civitas/esm-styleguide@7.3.1

## 4.0.4

### Patch Changes

- 3c5729e: Thème : rendu strictement aligné sur les tokens Tweakcn (background, card, sidebar, muted, accent, border, ring…).

  - Fond de page du shell : `html` et la zone de contenu utilisent `--background` (plus `--muted` ni voile `--shadow-color`) ; le composant de fond animé est inchangé.
  - Compartiments de zones : `--sidebar` / `--sidebar-foreground` ; boutons de rail : `--sidebar-accent`.
  - Composants du styleguide : suppression des échelles dérivées (`primary-300`, `success-400`…) et des mélanges `color-mix(...)` avec `--shadow-color` / `--surface-inverse-foreground` au profit des tokens directs (`card`, `border`, `muted`, `accent`, `muted-foreground`).

- Updated dependencies [3c5729e]
  - @egen-civitas/esm-styleguide@7.3.0

## 4.0.3

### Patch Changes

- 97e90fe: Partage `@egen-civitas/esm-theme` en singleton Module Federation : `setupTheme()` du shell initialisait une copie privée du runtime, donc `getThemeMode()`/`toggleThemeMode()`/`subscribe()` appelés depuis les apps distantes tombaient sur une instance non initialisée (bascule clair/sombre inopérante). Avec le partage, shell et apps utilisent la même instance.

## 4.0.2

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [9adabbe]
  - @egen-civitas/esm-styleguide@7.2.0

## 4.0.1

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-framework`, `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [d425388]
  - @egen-civitas/esm-styleguide@7.1.0
  - @egen-civitas/esm-framework@6.1.0

## 4.0.0

### Major Changes

- b2d283e: Retrait radical de l'ancienne couche d'assistance par agent. Elle était trop rigide et sera reconstruite sur une base saine, selon la nouvelle architecture documentée dans le dépôt Core (dossier de documentation de l'intégration de l'agent).

  - **Packages supprimés** : les sept packages de l'ancienne couche (configuration, canal, contexte, événements, extensions, outils, façade). Le tag `pre-retrait-assistance-2026-11-25` conserve l'état précédent.
  - `esm-framework` : ne ré-exporte plus la façade de l'ancienne couche. **Rupture** pour tout consommateur qui l'importait via `esm-framework`.
  - `esm-styleguide` : le dossier `assistant/` est supprimé (orbe, robot 3D, scène Spline, saisie de prompt, fond d'érosion, modale « verre d'eau », audio), ainsi que les jetons CSS `--ui-*` dédiés à cette couche et les dépendances `three`, `@react-three/fiber`, `@splinetool/*`.
  - `esm-app-shell` : le pont des variables d'environnement de l'ancienne couche vers `window` est supprimé (configuration, gabarit `index.ejs`, bootstrap natif). Le garde-fou des ponts ne porte plus que sur `EGEN_TENANT_*`.
  - `rspack-config` : le préfixe de variable publique de l'ancienne couche est retiré de `PUBLIC_ENV_PREFIXES`.
  - `esm-embed-*` : la capacité d'outils pilotés par un agent est retirée du catalogue du SDK embed (protocole, hôte, client, simulateur et vérificateur de test).

### Patch Changes

- Updated dependencies [b2d283e]
  - @egen-civitas/esm-framework@6.0.0
  - @egen-civitas/esm-styleguide@7.0.0

## 3.1.3

### Patch Changes

- d7468a0: Le fond de page animé (`AnimatedHomeBackground`, `DefaultPageBackground`, `GlobalPageBackground`) dérive désormais ses couleurs des tokens du thème (`--background`, `--primary`, `--accent`, `--chart-*`) au lieu de couleurs figées : le dégradé WebGL, le fond de secours et le halo suivent le thème clair/sombre et les surcharges à chaud. Nouvelle dépendance `culori` (même version que `esm-theme`) pour la conversion des couleurs. Le canvas `GradientWave` est remonté via `key` quand la palette change. `esm-app-shell` est republié (patch) car il bundle `esm-styleguide` : le fond dynamique arrive aux applications via la prochaine version du shell.
- Updated dependencies [d7468a0]
  - @egen-civitas/esm-styleguide@6.1.0

## 3.1.2

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [cfe1cd4]
  - @egen-civitas/esm-styleguide@6.0.0
  - @egen-civitas/esm-framework@5.0.2

## 3.1.1

### Patch Changes

- 12b453b: Corrige la boucle « ResizeObserver loop completed with undelivered notifications » : la publication des hauteurs de barres (`--egen-navbar-height`, `--egen-footer-height`) est différée à la frame suivante via `requestAnimationFrame` au lieu d'écrire le DOM dans le callback de l'observer.

## 3.1.0

### Minor Changes

- c8a968b: Bascule du moteur de thème sur TokiForge : suppression de l'ancien moteur (`setupThemeEngine`, `engine.ts`, `loader.ts`, `schema.ts`, `flatten.ts`, `inject.ts`, `types.ts`, `theme.default.json`) au profit du nouveau système `setupTheme` (styles de thème runtime, client, singleton, DTCG). `esm-app-shell` initialise désormais le thème via `setupTheme`.

### Patch Changes

- Updated dependencies [c8a968b]
  - @egen-civitas/esm-theme@2.0.0

## 3.0.12

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [5b7c17e]
  - @egen-civitas/esm-styleguide@5.2.7

## 3.0.11

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [18c217c]
  - @egen-civitas/esm-styleguide@5.2.6

## 3.0.10

### Patch Changes

- 486e320: Enregistre les alias de module dans le système de configuration. Une app est connue sous son nom de paquet (clé du registre et de l'import map) et sous un alias (son espace de noms de traduction et de configuration, clé `aliases` de l'import map). Seul le nom du paquet était enregistré : une fois les alias résolus par `importDynamic`, la lecture des surcharges de traduction de l'alias (`getTranslationOverrides`) attendait indéfiniment un module jamais enregistré sous ce nom, et les composants qui suspendent sur les traductions (panneaux « Accès rapide », « Logs », composants de la TopBar…) restaient vides. `registerApp(appName, routes, aliases?)` enregistre désormais le nom du paquet ET chaque alias, `loadLifeCycles` les marque « chargés » ensemble, et le Shell fournit les alias lus dans l'import map (`invertAliases`). Sans alias, le comportement est inchangé.

## 3.0.9

### Patch Changes

- 8053ebd: Hauteur de la zone de scroll propagée aux applications : `#egen-apps-container` prend désormais `height: 100%` de `#egen-scroll-region` (avec `min-height: 400px`) et ne clippe plus le débordement (`overflow: visible`), ce qui fait de `#egen-scroll-region` le scroller unique. Les racines d'apps montées (`div#single-spa-application:*` non vides) reçoivent `min-height: 100%`, rendant `height: 100%` résolvable jusqu'à la racine de l'app — une app peut remplir la zone en temps réel au lieu de déborder. `overflow-x` de la zone passe de `hidden` à `auto` pour laisser remonter le débordement horizontal. Shell reconstruit pour embarquer le styleguide à jour.
- Updated dependencies [8053ebd]
  - @egen-civitas/esm-styleguide@5.2.5

## 3.0.8

### Patch Changes

- c74851b: Republication du Shell avec les évolutions récentes du Framework embarquées : prise en charge de la table `aliases` de l'import map par `importDynamic` (esm-dynamic-loading 2.2.0, esm-globals 2.5.0), qui permet de retrouver un module par un nom alternatif (par exemple un espace de noms i18n différent du nom du paquet). Le Shell 3.0.7 avait été construit avant cette évolution et ne la contient pas. Aucun changement de l'API ni de la configuration du Shell.

## 3.0.7

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-globals`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [d9b2c40]
  - @egen-civitas/esm-globals@2.5.0

## 3.0.6

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-framework`, `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [99d1025]
  - @egen-civitas/esm-styleguide@5.2.4
  - @egen-civitas/esm-framework@5.0.1

## 3.0.5

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [939b9aa]
  - @egen-civitas/esm-styleguide@5.2.3

## 3.0.4

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [89eaf51]
- Updated dependencies [0605af5]
  - @egen-civitas/esm-styleguide@5.2.2

## 3.0.3

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [fe80ed2]
  - @egen-civitas/esm-styleguide@5.2.1

## 3.0.2

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [c995661]
  - @egen-civitas/esm-styleguide@5.2.0

## 3.0.1

### Patch Changes

- Reconstruit automatiquement : le shell embarque dans son bundle `@egen-civitas/esm-styleguide`, modifiés dans cette version. Sans cette republication, les apps continueraient d'exécuter l'ancienne copie.
- Updated dependencies [03dcc6f]
  - @egen-civitas/esm-styleguide@5.1.0

## 3.0.0

### Major Changes

- aa66db3: **Retrait complet de Carbon et de SCSS.** Tailwind v4 est le seul système de style ; les composants de base sont les nôtres (`esm-styleguide/src/ui`, copiés de shadcn/ui et Radix, MIT).

  - `@egen-civitas/esm-styleguide` : plus de `@carbon/react`, `@carbon/charts` ni `sass`. Nouveaux composants exportés : `Button`, `IconButton`, `Link`, `Badge`, `Separator`, `Label`, `Input`, `TextInput`, `Switch`, `Spinner`, `InlineLoading`, `Layer`, `Tooltip`, `Tile*`, `Alert*`, `NotificationBanner`, `Dialog*`, `DropdownMenu*`, `Tabs*`, `Table*`, `ModalHeader` / `ModalBody` / `ModalFooter`, `AppHeader*`. `cn` utilise désormais `tailwind-merge`. Le type `CarbonTagColor` devient `TagColor` (et `carbonTagColors` → `tagColors`). Les composants du framework qui reposaient sur Carbon (modales, notifications, snackbars, tags, pagination, menu déroulant, barre d'actions par lots, sélecteur de dates, fenêtres d'espace de travail) sont réécrits sans lui.
  - Feuille globale : `@egen-civitas/esm-styleguide/styles` pointe sur un **fichier CSS standard** (`dist/styles.css`) ; l'export SCSS `./src/vars` et tous les partiels `.scss` disparaissent. Les modules `*.module.scss` sont devenus `*.module.css` (mêmes noms de classes). Les jetons `--cds-*` sont renommés `--ui-*`.
  - `@egen-civitas/rspack-config`, `@egen-civitas/webpack-config` : plus de règle `sass-loader`, `scssRuleConfig` supprimé, `.scss` retiré des extensions résolues.
  - `@egen-civitas/esm-app-shell` : la feuille globale est lue telle quelle (plus de compilation Sass) ; `@carbon/react` n'est plus une dépendance partagée ; la page d'erreur et le fil d'Ariane n'utilisent plus de classes Carbon.
  - `@egen-civitas/tailwind-preset` : importe `tw-animate-css` (animations des composants).
  - `@egen-civitas/esm-ai-tools` : l'identité des composants vient du `data-slot` des composants EGEN (`source: 'slot'`, champ `slot`) à la place du bloc Carbon (`source: 'carbon'`, champ `carbon`) ; `theme.carbonTheme` est supprimé.
  - `@egen-civitas/egen` : les dépendances `sass*` ne sont plus fournies.

  Guide de migration : `docs/MIGRATION-CARBON.md`.

### Patch Changes

- Updated dependencies [aa66db3]
- Updated dependencies [ad4ee68]
- Updated dependencies [3e0ab01]
  - @egen-civitas/esm-styleguide@5.0.0
  - @egen-civitas/esm-framework@5.0.0

## 2.11.1

### Patch Changes

- ab4991b: Chemins (B6) : `setupPaths` est isolé dans `src/paths.ts` (comportement inchangé) avec `resolveApiUrl()` pour l'URL de session ; documentation du chemin `/app` et de l'URL d'API absolue en natif.
- Updated dependencies [97e3565]
- Updated dependencies [b9d38a5]
  - @egen-civitas/esm-platform@1.3.1
  - @egen-civitas/esm-api@3.0.1

## 2.11.0

### Minor Changes

- 42d5a4e: Sécurité (G1, G3) : le build du shell échoue si un nom des ponts `EGEN_AI_*` / `EGEN_TENANT_*` évoque un secret. En natif, `navigate()` envoie les URL absolues par `platform.openExternal` au lieu de remplacer le SPA dans le WebView, et `switch_tenant` (changement d'établissement par sous-domaine) est refusé. Web inchangé.
- 5cbc37e: Cible native : un Host manquant ou incompatible (`PlatformError` `INCOMPATIBLE`) interrompt le démarrage — aucune application n'est enregistrée — et affiche un écran bloquant FR/EN (« mise à jour requise », bouton « Réessayer »). Les autres erreurs de plateforme et le Web sont inchangés.

### Patch Changes

- Updated dependencies [5cbc37e]
- Updated dependencies [cc6cd1a]
  - @egen-civitas/esm-tenant@1.1.0
  - @egen-civitas/esm-globals@2.4.0

## 2.10.0

### Minor Changes

- 522d154: Capacités natives P0 (C7) : `session`, `secureStorage`, `openExternal` et `lifecycle` branchées sur le client de pont, avec validation des réponses du Host (en-tête d'autorisation sans CR/LF, types stricts) et des arguments avant envoi. Session native (D4) : le Shell pose, de façon synchrone au début de `run()`, un fournisseur d'autorisation d'`egenFetch` qui attend le handshake ; sans effet en Web.
- a5d28d9: Service worker séparé des données hors ligne (E1) : `SpaConfig.serviceWorker` (défaut : la valeur de `offline`, comportement inchangé) et `window.serviceWorkerEnabled`. Une cible native garde le mode hors ligne des données (`offline`) sans service worker (fichiers embarqués) ; auparavant elle coupait les deux. Web : HTML et comportement inchangés.

### Patch Changes

- Updated dependencies [522d154]
- Updated dependencies [a5d28d9]
  - @egen-civitas/esm-platform@1.3.0
  - @egen-civitas/esm-globals@2.3.0

## 2.9.1

### Patch Changes

- 74f778d: Conformité à la TopBar neutre du core (niveaux déclarés par les apps).

  - `esm-extensions` : nouveau `TOPBAR_SLOT` (`topbar-slot`, seul slot d'extension de la TopBar) et types `TopBarPlacementMeta` / `TopBarRegion` / `TopBarContentRegion` pour la déclaration `meta.topbar` (niveau, rang, région, ordre, before/after). Retrait de `TOPBAR_LEVEL2_NAV_SLOT` et `TOPBAR_NAV_SLOTS` : le slot de navigation est uniquement `TOPBAR_NAV_SLOT` (`topbar-nav-slot`).
  - `esm-styleguide` : `SectionNavPanel` ne lit plus l'ancien slot `topbar-level2-nav`.
  - `esm-framework` : mocks alignés. `esm-app-shell` : documentation du layout-sync sans notion de niveau figé.

- Updated dependencies [c5d96c9]
- Updated dependencies [340f5fe]
- Updated dependencies [74f778d]
  - @egen-civitas/esm-platform@1.2.0
  - @egen-civitas/esm-framework@4.1.0
  - @egen-civitas/esm-globals@2.2.0
  - @egen-civitas/esm-styleguide@4.1.0

## 2.9.0

### Minor Changes

- d1d2d7d: Contrat d'app multiplateforme (F2) : `EgenAppRoutes.platforms` et `requiredCapabilities`. `registerApp` écarte (sans rien enregistrer) une app non éligible à la plateforme ou dont une capacité requise manque. `esm-globals` : `setCapabilityResolver` / `hasCapability`. `esm-platform` : `registerPlatformCapabilities()`. Shell : capacités rendues consultables avant l'enregistrement des apps. Sans champs dans `routes.json`, comportement inchangé.
- b3d9419: Le shell peut être reconstruit par cible chez le consommateur (`egen build`).

  - `esm-app-shell` : publie `rspack.config.js`, `dependencies.json`, `src/` et `tools/` en plus de `dist/` (le `dist/` précompilé reste servi tel quel par `egen develop`). Le dossier des thèmes est résolu via le paquet de l'ancien moteur de thème au lieu d'un chemin propre au monorepo.
  - ancien moteur de thème : publie `src/themes/` et exporte `./package.json`.
  - `esm-translations` : publie `translations/` (fichiers de langue importés par le shell).

- ef3c97f: Cible de build `EGEN_TARGET` (`web` par défaut | `android` | `ios`).

  - `esm-app-shell` : nouveau module `tools/targets.js` (`resolveTarget`, fonction pure) branché dans `rspack.config.js`. Sans `EGEN_TARGET`, le build Web est inchangé (dist identique octet pour octet). En natif, le build échoue si `EGEN_ENV` ≠ `production`, si `EGEN_DEV_NO_AUTH=true`, si `EGEN_API_URL` n'est pas en `https://` absolu, ou si l'import map / les routes ne sont pas fournies inline. Pont `window.egenTarget` (natif uniquement), posé avant `initializeSpa`.

- 478e80c: Cible native : démarrage compatible avec la CSP `script-src 'self'`.

  - `esm-app-shell` : en natif, le thème anti-FOUC, les ponts `window.egen*` et `initializeSpa` sont émis comme fichiers (`bootstrap-head.<hash>.js`, `bootstrap.<hash>.js`) ; les `onclick` du gabarit d'erreur deviennent `data-egen-action` ; la `<meta>` CSP issue de la cible est posée. Le HTML Web est inchangé (octet pour octet). Les sources `tools/targets.js` et `tools/bootstrap.js` sont publiées pour `egen build`.
  - `esm-styleguide` : `SplineScene` (runtime 3D, qui génère du code et compile du WebAssembly) ne charge rien en natif et rend un conteneur vide ; `preloadSplineScene` ne télécharge plus rien en natif. Web inchangé.

### Patch Changes

- Updated dependencies [d1d2d7d]
- Updated dependencies [669cbd6]
- Updated dependencies [b3d9419]
- Updated dependencies [5958a56]
- Updated dependencies [478e80c]
  - @egen-civitas/esm-globals@2.1.0
  - @egen-civitas/esm-platform@1.1.0
  - @egen-civitas/esm-api@3.0.0
  - @egen-civitas/esm-framework@4.0.0
  - ancien moteur de thème@1.1.0
  - @egen-civitas/esm-styleguide@4.0.0
  - @egen-civitas/esm-react-utils@3.0.1
  - @egen-civitas/esm-offline@1.0.4

## 2.8.2

### Patch Changes

- 60ff3d1: Reconstruit avec `esm-styleguide` 3.3.0 et `esm-extensions` 2.4.0. Le shell embarque sa propre copie du styleguide dans son bundle : sans cette republication, le panneau de section du rail ne lirait pas le nouveau slot de navigation `topbar-nav-slot` (seulement l'ancien `topbar-level2-nav`), et les apps qui migrent leur `routes.json` verraient leurs sous-options disparaître.

## 2.8.1

### Patch Changes

- 6c44ffa: Reconstruit avec `esm-styleguide` 3.2.0 et `esm-extensions` 2.3.0. Le shell embarque sa propre copie du styleguide dans son bundle : sans cette republication, les applications continuaient d'exécuter l'ancien `StaggeredMenuPanel` (sans bouton de fermeture ni extensions) même après la mise à jour des dépendances du core.

## 2.8.0

### Minor Changes

- 02f20b7: Republie le shell avec le plan de travail à compartiments verticaux (esm-styleguide 3.1.0, esm-extensions 2.2.0) : le `dist` précompilé du shell embarque les rails et zones, il doit donc être reconstruit pour que `meta.compartment` des options de rail soit pris en compte (compartiment propre à côté du compartiment par défaut).

## 2.7.0

### Minor Changes

- 33f2197: Le shell devient neutre : il n'embarque plus l'ancien favicon hérité, ni l'ancien slogan du manifest PWA, ni la couleur de thème `#005d5d`. Il livre un favicon et une icône PWA génériques (`src/assets/favicon.ico`, `src/assets/icon-512.png`) et le projet client fournit les siens via la nouvelle variable `EGEN_BRAND_DIR` (dossier dont `favicon.ico` et `icon-512.png` remplacent ceux du shell). Nouvelles variables : `EGEN_PAGE_DESCRIPTION` (défaut : le titre de la page) et `EGEN_THEME_COLOR` (défaut : `#161616`). Suppression de `src/assets/logo.svg` (un PNG renommé, jamais référencé).

### Patch Changes

- Updated dependencies [75af6f5]
- Updated dependencies [cf941e7]
- Updated dependencies [fc70c70]
- Updated dependencies [4c84714]
- Updated dependencies [8a39e13]
- Updated dependencies [159db44]
  - @egen-civitas/esm-styleguide@3.0.0
  - @egen-civitas/esm-api@2.0.0
  - @egen-civitas/esm-config@2.0.0
  - @egen-civitas/esm-react-utils@3.0.0
  - @egen-civitas/esm-utils@2.0.0
  - @egen-civitas/esm-globals@2.0.0
  - @egen-civitas/esm-framework@3.0.0
  - @egen-civitas/esm-offline@1.0.3
  - @egen-civitas/esm-state@1.0.3

## 2.6.7

### Patch Changes

- 450752c: `LiveOrb` : la tête est agrandie d'environ 9 % dans sa boîte (nouvelle constante exportée `HEAD_ZOOM = 1.09`). Le zoom est appliqué à toute la scène (caméra du shader, et conteneur du repli sans GPU) : crâne, yeux, trait, oreillettes et halo grandissent du même facteur, donc les proportions mesurées sur la mascotte restent identiques. Le halo néon et la rotation maximale de la tête restent dans le cadre.
- Updated dependencies [450752c]
  - @egen-civitas/esm-styleguide@2.3.1

## 2.6.6

### Patch Changes

- 477171f: `LiveOrb` devient une **tête 3D de type Baymax** au lieu d'une sphère : crâne large et arrondi, deux yeux ovales reliés par un trait fin, et deux oreillettes de casque avec anneau lumineux vert → jaune. Les proportions ont été mesurées sur la mascotte EGEN (rapport largeur/hauteur de la tête ≈ 1 : 0,74, yeux ≈ 3,7 fois leur largeur d'écart, trait ≈ 15 % de la hauteur d'un œil).

  - **Rendu** : un seul fragment shader raymarché (scène SDF : crâne ellipsoïdal, oreillettes à cuvette creuse + anneau néon, raccord doux). Éclairage fixe dans le monde (ombres douces, occlusion ambiante, reflet), halo néon, silhouette anti-crénelée.
  - **La tête pivote** vers le pointeur (lacet, tangage, léger roulis) avec un ressort amorti pour un mouvement de cou naturel, et un très léger balancement au repos. Les yeux, le trait et les oreilles sont solidaires du crâne : ils épousent sa courbure et se déforment en perspective quand il tourne. Le clignement écrase les yeux, le trait reste.
  - **Suivi du pointeur** par angle (et non plus saturé à quelques pixels du centre), donc fluide même pour un avatar de 38 px ; retour à la pose neutre quand le pointeur quitte la fenêtre.
  - **Repli sans GPU** refait dans le même design (tête, yeux, trait, oreilles à dégradé néon) avec un léger parallaxe vers le pointeur ; il ne dépend plus d'aucune classe Tailwind.
  - **Robustesse** : la boucle de rendu se met en pause hors écran / onglet masqué, et une perte de contexte WebGL bascule sur le repli.
  - **API rétro-compatible** : `variant` (`white`, `black`, `webgl`, `custom`), `color`, `eyeColor`, `colors`, `interactive`, `blink`, `size`, `className` sont inchangés, donc tous les usages existants (avec leurs variantes) sont mis à jour sans modification. Nouveautés : `ears` (défaut `true`), `earColors` (deux couleurs, défaut vert → jaune ; la matière `webgl` réutilise sa palette), `label` (nom accessible, défaut `Assistant avatar`). `createLiveOrb` accepte les mêmes options ; `headRotation` est exporté depuis le module.

  Le shell est republié pour embarquer cette version du styleguide.

- Updated dependencies [477171f]
  - @egen-civitas/esm-styleguide@2.3.0

## 2.6.5

### Patch Changes

- 1ffdcd4: `SectionSlot` : une page expose un slot d'extensions (`<SectionSlot name="home-sections" />`) et chaque app y branche sa propre `Section` depuis son `routes.json`. Les en-têtes de section sont **collants** : l'en-tête reste en haut de la zone de défilement tant que le corps de sa section est visible, puis la section suivante prend le relais. Le mode passe par des variables CSS héritées (`--section-header-position`, `--section-sticky-top`, `--section-sticky-z`, `--section-sticky-bg`), donc il traverse les parcels single-spa sans contexte React partagé.

  `Section` gagne `stickyHeader`, `stickyOffset` et `stickyZIndex` (hérités du `SectionSlot` quand absents ; `stickyHeader={false}` pour s'en exempter). Nouveaux exports : `SectionSlot`, `SectionCard`, `SectionCardTitleButton`, `SECTION_CARD_CLASS`, `stickyStyleVars`, `STICKY_VARS`. Le shell est republié pour embarquer cette version du styleguide.

- Updated dependencies [1ffdcd4]
  - @egen-civitas/esm-styleguide@2.2.0

## 2.6.4

### Patch Changes

- 7897917: Recompilation du shell avec `@egen-civitas/esm-styleguide` 2.1.1 : le framework qu'il fournit aux apps au runtime expose enfin `Section`, `SectionAction` et `SectionGrid` (le 2.6.3 embarquait la 2.1.0 où ils n'étaient pas exportés → React #130 sur l'accueil).

## 2.6.3

### Patch Changes

- b628765: Rebuild du shell avec `@egen-civitas/esm-styleguide` 2.1 : le framework fourni aux apps expose désormais `ToolWindowHeader` (le 2.6.2 avait été compilé avec le styleguide 2.0, sans lui, ce qui faisait planter les apps qui l'importent — React #130).

## 2.6.2

### Patch Changes

- Updated dependencies [b8a56e7]
  - @egen-civitas/esm-styleguide@2.0.0
  - @egen-civitas/esm-react-utils@2.0.0
  - @egen-civitas/esm-framework@2.0.0

## 2.6.1

### Patch Changes

- 0978f93: Rails : le rail droit porte aussi un groupe bas ; `ToolWindowMeta.rail` ('left' par défaut | 'right') choisit le rail d'une option de la zone basse (pleine largeur entre les rails).
- Updated dependencies [0978f93]
- Updated dependencies [5e15585]
- Updated dependencies [ac88343]
  - @egen-civitas/esm-styleguide@1.17.0
  - @egen-civitas/esm-framework@1.4.0
  - @egen-civitas/esm-globals@1.0.3

## 2.6.0

### Minor Changes

- f3bdd5e: Animations et loader : bibliothèque d'animations SCSS (classes `egen-anim-*`, mixins, tokens de mouvement), ouverture/fermeture animées des zones du plan de travail, entrée animée du contenu des pages, loader EGEN réutilisable (`Loader`, `showPageLoader`, `usePageLoading`) retenu pendant le chargement des pages.

### Patch Changes

- Updated dependencies [f3bdd5e]
  - @egen-civitas/esm-styleguide@1.16.0
  - @egen-civitas/esm-framework@1.3.0

## 2.5.7

### Patch Changes

- 057d9c8: Republie le shell et `esm-framework` avec `esm-styleguide` 1.15 et `esm-extensions` 1.4 : options globales du rail gauche (`meta.global`) et `SectionNavPanel`.
- Updated dependencies [057d9c8]
  - @egen-civitas/esm-framework@1.2.2

## 2.5.6

### Patch Changes

- 23488df: Scrollbars invisibles dans toutes les apps et tous les composants (le défilement reste intact). Règle globale dans la feuille de style du shell, avec `!important` pour neutraliser aussi les réglages locaux (`scrollbar-thin`, `scrollbar-thumb-*`, Carbon). Exception ponctuelle : attribut `data-scrollbar="visible"` sur l'élément concerné.
- Updated dependencies [23488df]
  - @egen-civitas/esm-styleguide@1.14.0

## 2.5.5

### Patch Changes

- 2a9541f: Plan de travail du shell : chaque racine (rails gauche/droit, zones gauche/droite/bas) est maintenant décorée par `egenComponentDecorator`. Avant, `renderWorkbench` montait `createRoot(...).render(<ToolWindowZone />)` sans `ComponentContext` : dès qu'on choisissait un outil dans un rail, la zone rendait son `ExtensionSlot` et levait « ComponentContext has not been provided. This should come from @egen-civitas/esm-react-utils ». Les composants du plan de travail ont aussi accès au namespace i18n `@egen-civitas/esm-styleguide`, à SWR et à la garde d'erreur, comme les autres apps. Test de régression : `workbench.render.test.tsx` (échoue sans le correctif). L'app-shell est republié car il embarque le styleguide.
- Updated dependencies [2a9541f]
  - @egen-civitas/esm-styleguide@1.13.2

## 2.5.4

### Patch Changes

- fdbe154: Plan de travail : corrige l'erreur « ComponentContext has not been provided » à l'ouverture d'une zone (clic sur un bouton de rail). Les zones sont montées par le shell hors de tout décorateur de composant ; elles fournissent maintenant leur propre `ComponentContext` à l'`ExtensionSlot` qui rend la fenêtre d'outils active.
- Updated dependencies [fdbe154]
  - @egen-civitas/esm-styleguide@1.13.1

## 2.5.3

### Patch Changes

- 5dd2fc9: Bypass d'authentification de développement (`EGEN_DEV_NO_AUTH`) : émule désormais le changement de langue, comme un vrai backend. Avant, changer de langue dans la TopBar ne produisait aucun effet en dev : `POST /session { locale }` renvoyait toujours la session en `fr` (la page se rechargeait en `fr`), et `POST /user/<uuid> { userProperties.defaultLocale }` n'était pas intercepté, partait vers un serveur sans API et échouait.

  - `POST /session { locale }` : langue de la session, conservée dans `sessionStorage` ; le store de session et `<html lang>` sont mis à jour tout de suite.
  - `POST /user/<uuid> { userProperties }` : langue par défaut, conservée dans `localStorage`.
  - Priorité à l'initialisation : langue de session, puis langue par défaut, puis `fr`. Les locales non autorisées sont ignorées.
  - Nouvelle fonction `getDevBypassSession()` (session fictive courante).
  - L'app-shell est republié car il embarque `esm-api` (le correctif n'atteint les apps que par le bundle du shell).

- Updated dependencies [5dd2fc9]
  - @egen-civitas/esm-api@1.1.3

## 2.5.2

### Patch Changes

- 10be7cc: Plan de travail : pastilles (compteurs) sur les boutons des rails.

  - Nouvelle API `setToolWindowBadge(id, badge)` (`id` = nom de l'extension du rail) : une app publie un compteur (ou un court texte) affiché sur son bouton de rail ; `null`, `0` ou `''` le retire. Les nombres supérieurs à 99 s'affichent « 99+ ».
  - Les pastilles vivent dans un store dédié (`workbenchBadgeStore`) et ne sont jamais mémorisées avec la disposition du plan de travail.

- Updated dependencies [10be7cc]
  - @egen-civitas/esm-styleguide@1.13.0

## 2.5.1

### Patch Changes

- 2468548: Plan de travail : rails transparents, cartes assombries et séparées par un écart.

  - Les rails gauche et droit sont toujours transparents (plus de fond ni de flou) et sans bordure : collés à la TopBar, ils se fondent avec elle sans aucune discontinuité.
  - Les zones et la carte centrale reçoivent un léger assombrissement de fond (`--egen-workbench-card-bg`, plus faible en thème clair) ; la bordure des zones disparaît.
  - Les cartes voisines sont séparées par un écart visible (`--egen-workbench-gap`, 6 px par défaut) : il matérialise la frontière, et la poignée de redimensionnement y est centrée. Elle s'illumine au survol, au focus et pendant le glissement, et la frontière suit le pointeur sans saut à la prise.
  - Routes publiques, écrans de moins de 768 px et impression : la carte centrale reste plein cadre, sans teinte.

- Updated dependencies [2468548]
  - @egen-civitas/esm-styleguide@1.12.1

## 2.5.0

### Minor Changes

- 6ddbd06: Shell : plan de travail façon IntelliJ (rails fixes et zones redimensionnables).

  - `esm-extensions` : contrat des fenêtres d'outils — slots `shell-rail-left-slot`, `shell-rail-bottom-slot` et `shell-rail-right-slot`, `ToolWindowMeta` (`title`, `titleKey`, `icon`, `order`) et `isToolWindowMeta`.
  - `esm-styleguide` : composants `LeftRail`, `RightRail`, `ToolWindowZone` et `Splitter`, store `workbenchStore` (tailles et fenêtres actives mémorisées dans le navigateur), `renderWorkbench`, `useToolWindows`, `useActiveAppModules`. La grille du body passe à rail | zone gauche | centre | zone droite | rail | workspaces, avec une zone basse entre les rails ; la zone centrale devient une carte arrondie.
  - `esm-app-shell` : nouveaux conteneurs `egen-rail-*-container` et `egen-zone-*-container`, montés au démarrage par `renderWorkbench`.

  Le rail gauche (groupe haut → zone gauche, groupe bas → zone basse) n'affiche que les outils de l'app montée ; le rail droit est global. Rails et zones sont masqués sur les routes publiques, en dessous de 768 px et à l'impression.

### Patch Changes

- Updated dependencies [6ddbd06]
  - @egen-civitas/esm-styleguide@1.12.0

## 2.4.4

### Patch Changes

- 4c8e659: Republie l'app-shell avec le styleguide courant (≥ 1.11, catégorie `sites` incluse). Le shell fournit `@egen-civitas/esm-framework` aux apps au runtime : le bundle publié (2.4.3) contenait un styleguide plus ancien, donc `SiteCarousel`, `SiteTabbedLayout`, etc. valaient `undefined` côté apps (erreur React #130 à l'ouverture de `/sites`).

## 2.4.3

### Patch Changes

- 6d26762: Republication du shell pour qu'il embarque `@egen-civitas/esm-framework` / `esm-extensions` 1.2.1. Le shell est livré pré-compilé avec le framework : le 2.4.2 (17 octobre) contenait encore l'ancien code de navigation et n'exposait donc ni `isNavEntryInWorkspace` ni `getNavBehavior`/`registerNavBehavior` aux apps (une app qui les appelle plante au rendu). Aucun changement de code dans le shell.

## 2.4.2

### Patch Changes

- 4bab617: Sécurité du canal IA : le frontend peut maintenant vérifier que les ordres `tool.call` viennent bien du backend, et refuser une destination de canal non sûre. Le frontend reste un simple exécutant — toute la décision reste côté backend.

  **Appels de tools signés (standards JWS RFC 7515 / JWT RFC 7519 / JWKS RFC 7517, via `jose`)** : le backend signe l'appel entier (`jws` dans `tool.call`) avec une clé privée ; le frontend ne détient que la clé publique. Il exécute uniquement le contenu signé (`tool`, `args`) et exige : signature valide (algorithmes asymétriques en liste blanche, jamais `none`/HS*), `typ` `egen-ai-call+jwt`, `aud` `egen-ai:frontend`, `sub` = `sessionId` du `session.welcome`, `iat` ≤ 120 s, `exp`, `jti` = `callId`. Un callId authentifié ne s'exécute jamais deux fois (anti-rejeu, y compris après éviction du cache de résultats). Les appels sont admis dans leur ordre d'arrivée (vérification asynchrone, exécution toujours séquentielle) et un `tool.cancel` précoce reste pris en compte. Un appel refusé reçoit un `tool.result` d'erreur explicite (`missing`, `signature`, `expired`, `session`, `claims`, `mismatch`, `replay`, `algorithm`, `key-unavailable`).

  **Désactivé par défaut — aucun changement de comportement tant que rien n'est configuré.** Déploiement progressif `EGEN_AI_SIGNED_CALLS=off → warn → enforce`. Un mode inconnu (faute de frappe) échoue fermé (`enforce`), jamais en `off`. Nouvelles variables relayées par le shell : `EGEN_AI_SIGNED_CALLS`, `EGEN_AI_CHANNEL_JWKS`, `EGEN_AI_CHANNEL_JWKS_URL`, `EGEN_AI_CHANNEL_ALGORITHMS`, `EGEN_AI_CHANNEL_ALLOWED_HOSTS`, `EGEN_AI_ALLOW_INSECURE_CHANNEL`. `validateAIConfig` rejette un JWKS contenant une clé privée ou symétrique, `enforce` sans clé, un algorithme non autorisé.

  **Garde-fou sur la destination du canal (actif par défaut)** : `wss://` obligatoire hors machine locale — **un canal `ws://` vers un hôte distant est désormais refusé** sauf `EGEN_AI_ALLOW_INSECURE_CHANNEL=true` — et épinglage optionnel des hôtes (`api.exemple.ga`, `*.exemple.ga`). Vérifié à chaque (re)connexion ; l'erreur est exposée dans l'état du canal.

  Documentation complète (contrat, exemples Node/Python, génération de clés, rotation, CSP recommandée, limites) dans le README d'`esm-ai-channel`.

## 2.4.1

### Patch Changes

- e716981: Durcissement des tools appelés à distance par le backend IA : `navigate` / `navigate_and_inspect` refusent les destinations externes ; `fetch_data` n'accepte que des chemins d'API relatifs (egenFetch envoyait sinon les credentials vers n'importe quel hôte) ; `download_file` refuse `javascript:` / `data:` et assainit le nom de fichier ; `switch_tenant` valide le slug ; la validation numérique ne convertit plus `''`, `[5]`, `true` en nombre ; les clés `__proto__` / `constructor` ne sont plus transmises ; le masquage des secrets dans les événements fonctionne (clé `apiKey` jamais masquée auparavant) et couvre les objets imbriqués ; des arguments absents ne font plus planter l'exécuteur.

  Correctif : la liste blanche des variables `EGEN_AI_*` du shell ne contenait pas les variables du canal (`EGEN_AI_CHANNEL_URL`, `HEARTBEAT_MS`, `RECONNECT_*`) qui étaient donc ignorées dans le navigateur, et embarquait encore `EGEN_AI_API_KEY`. Elle est resynchronisée et gardée par un test. Le mock de `esm-ai-framework` est aligné sur la config.

  Voir `MIGRATION-AI.md` pour le tableau complet des retraits d'API publique.

## 2.4.0

### Minor Changes

- f939c5e: Arrière-plan de page monté une seule fois, dans le shell. L'état de `page-background` passe d'un contexte React (qui ne traversait pas les racines React des apps) à un store global `@egen-civitas/esm-state` : `<PageBackground>` fonctionne désormais depuis n'importe quelle app, sans provider. Nouveau `renderPageBackground(conteneur)` (appelé par le shell, conteneur `#egen-page-background-container`, rendu vide tant qu'aucune page ne déclare de fond) ; `<GlobalPageBackground>` gagne `fallback="animated" | "none"`. Le démontage d'une page ne libère que son propre fond (un démontage tardif n'efface plus celui de la page suivante) et un changement de props ne repasse plus par le fond par défaut. `<PageBackgroundProvider>` est déprécié et ne fait plus que rendre ses enfants. Styles : le fond de canevas est porté par `html` seul (`body` transparent) pour ne pas masquer l'arrière-plan global.

### Patch Changes

- Updated dependencies [f939c5e]
  - @egen-civitas/esm-styleguide@1.9.0

## 2.3.0

### Minor Changes

- b49f9e8: Suppression définitive de la barre latérale globale : le conteneur `#egen-left-nav-container` est retiré du shell (il n'était plus que masqué) ainsi que ses règles CSS. `LeftNavMenu`, `useLeftNav`, `setLeftNav` et `unsetLeftNav` sont marqués `@deprecated` : la navigation de niveau 2 est portée par la TopBar (slot `topbar-level2-nav`) ; une app qui veut une navigation interne affiche sa propre barre latérale.

### Patch Changes

- Updated dependencies [b49f9e8]
  - @egen-civitas/esm-styleguide@1.8.0
  - @egen-civitas/esm-react-utils@1.0.5
  - @egen-civitas/esm-framework@1.1.4

## 2.2.2

### Patch Changes

- 6cac063: Relève les plages de dépendances pour embarquer `esm-extensions` 1.1.0 (`NavEntryMeta`, `TOPBAR_LEVEL2_NAV_SLOT`, `isNavEntryMeta`) et `esm-styleguide` 1.7.0 (grille du shell sans colonne `leftNav`). Sans cela, `esm-framework` 1.1.2 continuait de résoudre `esm-extensions` 1.0.2 et n'exposait pas les nouveaux exports.
- Updated dependencies [6cac063]
  - @egen-civitas/esm-framework@1.1.3

## 2.2.1

### Patch Changes

- 64b008f: Footer : l'espace réservé au footer fixe est désormais une ligne de grille vide (`footerGap`, hauteur `--egen-footer-height`) au lieu d'un `padding-bottom` sur le body, que les resets globaux (`html, body { padding: 0 }`) écrasaient — la zone de scroll passait donc sous le footer. La zone de scroll se termine maintenant exactement au bord haut du footer, symétrique de la TopBar.
- Updated dependencies [64b008f]
  - @egen-civitas/esm-styleguide@1.6.1

## 2.2.0

### Minor Changes

- 5a84ebe: Shell : la frontière basse du body est traitée comme la frontière haute. Le footer a une hauteur automatique mesurée en direct (`layout-sync.ts` → `--egen-footer-height`, en plus de `--egen-navbar-height`) ; la zone de scroll occupe exactement l'espace entre la TopBar et le footer et coupe son contenu net à chaque frontière. Les éléments positionnés par rapport à la fenêtre (side-nav, workspaces, action-menu) tiennent compte de la hauteur du footer. `setupNavbarHeightSync` devient `setupLayoutHeightSync` (alias conservé).

### Patch Changes

- 7e1c686: Ajout du module `filters` au styleguide, porté de Civitas---GED : `FilterBar` (barre de filtres pilotée par schéma JSON, avec `useFilterSchema`, `matchesFilters`, `evaluateFilter`, `buildFilterFields`, `DEFAULT_OPERATORS`…) et `DocumentToolbar` (catégories, tri, mode d'affichage). Ajoute la dépendance `lucide-react` au styleguide. Le shell et `esm-framework` sont republiés pour que le singleton partagé embarque ces exports.
- befb7ba: Footer fixe : `#egen-footer-app-container` sort de la grille du body (`position: fixed` en bas de la fenêtre) et ne défile plus. Il partage avec la TopBar le niveau d'empilement `--egen-shell-bar-z-index` (8100, au-dessus de la side-nav Carbon et des rails tablette, sous les modales). Le body réserve `--egen-footer-height` en `padding-bottom` : la zone de scroll s'arrête au bord haut du footer et y est coupée net. Les rails d'action tablette se posent au-dessus du footer.
- Updated dependencies [15bfdee]
- Updated dependencies [7e1c686]
- Updated dependencies [5a84ebe]
- Updated dependencies [befb7ba]
  - @egen-civitas/esm-styleguide@1.6.0
  - @egen-civitas/esm-framework@1.1.2

## 2.1.1

### Patch Changes

- 956fcef: Rebuild du shell avec esm-styleguide 1.5.x : le singleton `@egen-civitas/esm-framework` partagé (Module Federation) embarquait un styleguide antérieur au module assistant et aux sélections, ce qui rendait `MorphSelect`, `Autocomplete`, `Combobox`, `LiveOrb`, `PromptInput`, `RecursiveErosionBackground`, `ASSISTANT_MODES`… `undefined` dans les apps du core (React #130). Les ranges `esm-styleguide` passent à `^1.5.1` pour forcer la republication.
- Updated dependencies [956fcef]
  - @egen-civitas/esm-framework@1.1.1

## 2.1.0

### Minor Changes

- 9bb7f95: Layout du shell : le contenu défile dans `#egen-scroll-region` (sous la TopBar) au lieu de la fenêtre, donc il est coupé net à la frontière TopBar/body et ne passe plus derrière la barre. La TopBar a une hauteur automatique (niveau 1 + niveau 2) mesurée en direct par le shell (`layout-sync.ts`) dans `--egen-navbar-height`, ce qui décale correctement le début du contenu. Le pied de page défile avec le contenu. Impression inchangée.

### Patch Changes

- Updated dependencies [799d1a1]
- Updated dependencies [9bb7f95]
  - @egen-civitas/esm-styleguide@1.3.0

## 2.0.1

### Patch Changes

- 1f8d9e9: Rebuild du shell avec esm-framework 1.1.0 / esm-styleguide 1.2.0 : le singleton partagé (Module Federation) embarquait esm-framework 1.0.1 sans TopBar, ce qui rendait `TopBar` undefined dans les apps du core (React #130).

## 2.0.0

### Major Changes

- 25b41d1: change-kim

### Patch Changes

- Updated dependencies [9eb32b2]
- Updated dependencies [60eda59]
  - @egen-civitas/esm-api@1.1.0
  - @egen-civitas/esm-react-utils@1.0.2
  - @egen-civitas/esm-framework@1.0.2

## 1.0.3

### Patch Changes

- 8688154: Corrige le bypass d'authentification dev (`EGEN_DEV_NO_AUTH`) et le système
  multi-tenant (`EGEN_TENANT_*`), inertes depuis que `esm-app-shell` est
  consommé comme paquet npm pré-compilé par une app séparée.

  - `esm-api` : `isDevAuthBypassEnabled()` lit désormais `window.egenDevNoAuth`
    (canal runtime) en plus de `process.env.EGEN_DEV_NO_AUTH` (canal
    build-time historique, insuffisant seul pour un paquet déjà compilé).
  - `esm-globals` : déclaration TypeScript de `window.egenDevNoAuth`.
  - `esm-app-shell` : `run.ts` utilise `isDevAuthBypassEnabled()` comme
    source de vérité unique (au lieu d'un second check dupliqué) ; le défaut
    `EGEN_DEV_NO_AUTH` du `DefinePlugin` vient maintenant de
    `resolvePublicEnv()` (voir `rspack-config`) au lieu d'un `|| 'false'`
    codé en dur.
  - `rspack-config` : nouveau fichier `.env.defaults` (valeurs par défaut du
    framework, surchargeables en totalité par le `.env` du consommateur) ;
    `PUBLIC_ENV_PREFIXES` (`EGEN_AI_`, `EGEN_DEV_`, `EGEN_TENANT_`) remplace
    l'ancien `ADDITIONAL_RUNTIME_KEYS` codé en dur sur une seule clé ;
    `resolvePublicEnv()` exportée comme source unique de la hiérarchie
    framework-defaults < .env consommateur < process.env.
  - `egen` : `egen develop` calcule désormais ce pont runtime
    (`RUNTIME_BRIDGED_VARS` — `EGEN_DEV_NO_AUTH` et les 7 variables
    `EGEN_TENANT_*`) et l'injecte dans le `index.html` servi, avant l'appel à
    `initializeSpa()`.

- Updated dependencies [8688154]
  - @egen-civitas/esm-api@1.0.2
  - @egen-civitas/esm-globals@1.0.2
