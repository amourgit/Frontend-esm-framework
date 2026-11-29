---
"@egen-civitas/esm-styleguide": patch
---

`StaggeredMenuPanel` : le panneau ne prend plus jamais 100 % de la largeur — tablette et mobile (`<= 1024px`) passent à 80 % (le pourcentage établi pour le mobile), le bureau garde `clamp(260px, 38vw, 420px)`. Son padding de contenu est supprimé (`padding: 0`) : chaque app contributrice du slot fournit le sien.
