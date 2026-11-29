---
"@egen-civitas/esm-styleguide": patch
---

`StaggeredMenuPanel` : les extensions du panneau ne sont plus enveloppées de rien — ni `<section>`, ni titre `sm-ext-title`, ni `aria-label` automatique. Chaque app injecte sa section complète (titre, padding, contenu) comme elle l'entend ; le panneau ne fournit que les zones (`top`/`content`/`bottom`), l'ordre et l'état (`closeMenu`, `position`, `isOpen`).
