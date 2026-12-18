---
'@egen-civitas/esm-regions': patch
---

`keep` interdit aussi la suppression d'une région (et d'une région qui en contient une) ; la base de l'adresse des règles de route se compare sur une frontière de segment et tolère une barre finale (`/egen/`) ; un changement de contexte garde les couches encore valables (plus de retour fugitif à la disposition par défaut) ; README aligné sur l'ossature `page.*`.
