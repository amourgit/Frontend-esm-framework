---
'@egen-civitas/esm-regions': minor
'@egen-civitas/esm-routes': patch
---

`esm-regions` : un nœud inchangé garde son identité d'un arbre à l'autre (`ResolveOptions.previous`) et les nœuds sont mémoïsés avec un contexte réduit à ce qu'ils lisent : une navigation, un survol ou une mise à jour d'une région ne redessine plus tout l'arbre.
`esm-routes` : les anciens conteneurs d'`index.ejs` (`egen-apps-container`, rails, zones, footer…) sont traduits en régions de l'ossature `page.*` tant qu'aucun élément du DOM n'a cet identifiant ; une page dont le conteneur est introuvable n'empêche plus l'enregistrement des autres.
