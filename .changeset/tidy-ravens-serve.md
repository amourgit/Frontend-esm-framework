---
'@egen-civitas/egen': major
---

Le shell applicatif `@egen-civitas/esm-app-shell` n'est plus développé dans ce dépôt : il passe de `dependencies` à `peerDependencies`. Chaque consommateur fournit désormais son propre shell (le paquet npm `esm-app-shell@^5` reste publié comme shell par défaut, ou un fork maison). Les projets utilisant `egen` doivent déclarer `@egen-civitas/esm-app-shell` dans leurs dépendances pour que `egen develop` / `egen start` / `egen build` trouvent le shell à servir.
