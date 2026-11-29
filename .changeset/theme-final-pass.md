---
"@egen-civitas/esm-styleguide": minor
"@egen-civitas/esm-app-shell": patch
---

Thème : plus aucune couleur de marque en dur. `Brand color #1/#2/#3` valent désormais `''` par défaut (= `--primary` du thème) et `brand.ts` ne les applique que si elles sont renseignées. Les jetons `--*-hover` / `--*-active` et `--link-hover` n'utilisent plus de mélange avec le noir (équivalents `/90` et `/80`), `--overlay` dérive de `--foreground`, fond de workspace sur `--background`, textes cohérents avec leur surface (`-foreground`), paliers d'alpha alignés sur Tweakcn.
