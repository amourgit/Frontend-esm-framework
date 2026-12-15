# @egen-civitas/esm-regions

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
