---
'@egen-civitas/esm-regions': minor
---

Une région supprimée par une couche (ou expirée) fait remonter son contenu chez le plus proche ancêtre encore présent, de grand-parent en grand-parent,, et non à la racine. Une `<Region>` déclarée sur place (composant enveloppé dans son conteneur) s'affiche à cet endroit tant qu'elle n'a pas de parent ; rangée sous un parent, c'est le parent qui l'affiche (jamais deux fois).
