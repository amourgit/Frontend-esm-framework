---
'@egen-civitas/esm-regions': patch
---

Les règles de route (`route`, `notRoute`) sont évaluées relativement à la base de la dimension courante
(`getEgenSpaBase()`) : une règle `/home` vaut dans toutes les dimensions, plus seulement dans celle par défaut.
