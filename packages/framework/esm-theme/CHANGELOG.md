# @egen-civitas/esm-theme

## 3.1.0

### Minor Changes

- 92248b8: En-tête anti-CSRF configurable (`csrf.headerName`, vide par défaut) ajouté par `egenFetch` aux écritures de même
  origine ; `getCsrfHeaders()` pour les appels directs ; option `writeHeaders` du thème.

## 3.0.0

### Major Changes

- cfaa0d4: Retrait des dernières traces du multitenancy (ADR-21).

  `esm-agent-protocol` : le champ `tenant` est supprimé du type `Run` ; la visibilité d'un script `'tenant'` devient `'instance'` (`Script.visibility`, `SCRIPT_VISIBILITIES`), `'tenant'` est désormais refusé par `validateScript`. Le backend doit lire/écrire `instance` et ne plus attendre ni émettre `tenant`.

  `esm-theme` : le champ `meta.tenantId` est supprimé du document de jetons (`EgenTokensMeta`, `buildEgenTokensDocument`) ; un `tenantId` porté par un thème déjà stocké est écarté. Le backend ne doit plus attendre ni persister `meta.tenantId`.

## 2.1.0

### Minor Changes

- fc07f64: Thème : squelette étendu TokiForge, vocabulaire ouvert, cache de démarrage et typographie réellement appliquée.

  - `esm-theme` : porte le squelette étendu de TokiForge (`tokens`, couleurs dérivées, politique, document `egen-tokens.json`) ; plus aucune clé ni groupe inconnu n'est ignoré (assainissement tolérant `sanitizeThemeStyles`, clés d'extension via `getExtensions()`) ; cache `localStorage` revalidé à chaque démarrage (ETag), synchronisation entre onglets et au retour au premier plan ; chargement des polices du thème ; `getThemeState`, `resetThemeCache`.
  - `esm-app-shell` : le script du `<head>` pose le thème de la dernière visite (CSS et polices) dès la première peinture.
  - `esm-styleguide` : repliers déplacés dans la couche `egen-fallback` (le thème gagne toujours, quel que soit l'ordre des feuilles) ; typographie du thème appliquée (`html`, titres, code, champs), classes `.typo-*`, alias Tailwind complets (tailles 5xl–9xl, graisses, interlignes, crénages).
  - `tailwind-preset` : `font-heading`, `font-body`, `font-display`, `font-ui`, `font-code`.

## 2.0.0

### Major Changes

- c8a968b: Bascule du moteur de thème sur TokiForge : suppression de l'ancien moteur (`setupThemeEngine`, `engine.ts`, `loader.ts`, `schema.ts`, `flatten.ts`, `inject.ts`, `types.ts`, `theme.default.json`) au profit du nouveau système `setupTheme` (styles de thème runtime, client, singleton, DTCG). `esm-app-shell` initialise désormais le thème via `setupTheme`.

## 1.1.0

### Minor Changes

- b3d9419: Le shell peut être reconstruit par cible chez le consommateur (`egen build`).

  - `esm-app-shell` : publie `rspack.config.js`, `dependencies.json`, `src/` et `tools/` en plus de `dist/` (le `dist/` précompilé reste servi tel quel par `egen develop`). Le dossier des thèmes est résolu via le paquet de l'ancien moteur de thème au lieu d'un chemin propre au monorepo.
  - ancien moteur de thème : publie `src/themes/` et exporte `./package.json`.
  - `esm-translations` : publie `translations/` (fichiers de langue importés par le shell).
