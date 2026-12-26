# @egen-civitas/esm-regions

## 0.14.0

### Minor Changes

- 9839b8d: Une seule page montée dans `page.principal` ; pages de service (`region: false`) et de repli (`fallback`) ; les régions internes d'une page sont de nouveau atteignables en mode édition.

## 0.13.1

### Patch Changes

- 3852d82: `<Region>` aplatit ses enfants : des enfants fixes mêlés à un tableau issu d'un `.map()` restent des enfants de la région (le tableau devenait auparavant un seul élément rangé dans un dossier automatique).

## 0.13.0

### Minor Changes

- 73775b9: Une région supprimée par une couche (ou expirée) fait remonter son contenu chez le plus proche ancêtre encore présent, de grand-parent en grand-parent,, et non à la racine. Une `<Region>` déclarée sur place (composant enveloppé dans son conteneur) s'affiche à cet endroit tant qu'elle n'a pas de parent ; rangée sous un parent, c'est le parent qui l'affiche (jamais deux fois).

## 0.12.0

### Minor Changes

- c9e1bc1: `esm-regions` : un nœud inchangé garde son identité d'un arbre à l'autre (`ResolveOptions.previous`) et les nœuds sont mémoïsés avec un contexte réduit à ce qu'ils lisent : une navigation, un survol ou une mise à jour d'une région ne redessine plus tout l'arbre.
  `esm-routes` : les anciens conteneurs d'`index.ejs` (`egen-apps-container`, rails, zones, footer…) sont traduits en régions de l'ossature `page.*` tant qu'aucun élément du DOM n'a cet identifiant ; une page dont le conteneur est introuvable n'empêche plus l'enregistrement des autres.

## 0.11.3

### Patch Changes

- 386184c: `keep` interdit aussi la suppression d'une région (et d'une région qui en contient une) ; la base de l'adresse des règles de route se compare sur une frontière de segment et tolère une barre finale (`/egen/`) ; un changement de contexte garde les couches encore valables (plus de retour fugitif à la disposition par défaut) ; README aligné sur l'ossature `page.*`.

## 0.11.2

### Patch Changes

- c639b32: Les règles de route (`route`, `notRoute`) sont évaluées relativement à la base de la dimension courante
  (`getEgenSpaBase()`) : une règle `/home` vaut dans toutes les dimensions, plus seulement dans celle par défaut.

## 0.11.1

### Patch Changes

- 82a7436: feat(extensions): `registerComposition(source, document, rank)` — un rang départage les compositions (une disposition par défaut se pose à un rang négatif)
- Updated dependencies [82a7436]
  - @egen-civitas/esm-extensions@3.4.0

## 0.11.0

### Minor Changes

- 4246307: Renommage pour un vocabulaire générique (garde `no-business-code`), **cassant** pour les appelants de la 0.10.0 : `system.setLocation(path)` devient `system.setPath(path)` et la propriété `location` de l'état du système de régions devient `path`.

## 0.10.0

### Minor Changes

- 070b18a: feat(regions): les pages se placent dans les régions (`region`), vivent à la navigation (`lifecycle` : route, kept, permanent), règles de visibilité par route, instantanés d'état liés à l'utilisateur (`useSnapshotState`)

### Patch Changes

- Updated dependencies [070b18a]
  - @egen-civitas/esm-extensions@3.3.0
  - @egen-civitas/esm-state@1.1.0
  - @egen-civitas/esm-react-utils@3.3.0

## 0.9.0

### Minor Changes

- a783034: feat(extensions): les apps contribuent des sous-arborescences de régions (clé `regions` de `routes.json`, registre `registerComposition`) ; une extension sans slot qui déclare `meta.region` ou `meta.regions` est posée d'office dans l'arbre

### Patch Changes

- Updated dependencies [a783034]
  - @egen-civitas/esm-extensions@3.2.0

## 0.8.0

### Minor Changes

- 9eaace4: feat(regions): régions en bloc (`rules.block`, `rules.lock`, règles fermes déclarées par les apps) ; masquer une région garde tout son contenu monté avec son état (`keepHidden`, `TreeNode.hidden`)

## 0.7.0

### Minor Changes

- 875c439: Animations communes à toutes les régions : glissement d'un nœud déplacé, apparition d'un nœud créé, effacement d'un nœud
  retiré, éclat du contenant qui reçoit, transitions des réglages en temps réel. Pendant un glissement, un fantôme suit le
  pointeur, un trait ou un cadre marque la destination exacte et une étiquette la nomme (ou refuse). Le nœud lâché part de
  l'endroit du dépôt. Respecte `prefers-reduced-motion`.

## 0.6.0

### Minor Changes

- aa2cc5a: Correction d'une boucle de rendu infinie qui figeait l'onglet au clic sur une région ou sur « Nouvelle région ».
  La région sélectionnée est désormais encadrée. Les régions se glissent librement (dans, à côté, ou aux coordonnées en
  placement libre) et `data-region-drag="new"` crée une région à l'endroit du dépôt.

## 0.5.0

### Minor Changes

- 1498080: Une région contient tout : `<Region>` imbriquées comme des dossiers, tout composant comme un fichier déplaçable sans remontage (`RegionItem`), et secours `?regions=safe`.

## 0.4.0

### Minor Changes

- 0d0b9bd: Mode édition global (`setEditMode`/`useEditMode`), cadre et nom au survol seulement, panneau ouvert à côté de la région cliquée, clic droit libre.

## 0.3.0

### Minor Changes

- f395790: **Rupture** : les rôles et la politique de droits sont retirés ; `hideOn` et les appareils figés sont remplacés par
  des écrans définis explicitement (intervalle ou valeur unique) qui surchargent tout réglage, placement compris.
  Les apps configurent tout via `meta.region` / `meta.regions`, et la couche la plus haute (l'UI) prime toujours.

## 0.2.0

### Minor Changes

- 25e92aa: Registre des éléments non placés (`move` avec `parent: null`), glisser-déposer pendant l'édition, lot de commandes
  atomique, état transmis aux extensions, filtre de disponibilité et sources d'éléments multiples.

## 0.1.0

### Minor Changes

- 65fa40d: Moteur de régions : régions imbriquées en JSON, couches de surcharge, droits, brouillon avec conflits et historique, rendu React et interactions d'édition.
