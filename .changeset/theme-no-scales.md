---
"@egen-civitas/esm-styleguide": minor
"@egen-civitas/tailwind-preset": minor
"@egen-civitas/esm-app-shell": patch
---

Suppression des échelles de couleurs dérivées (`primary-50…950`, `secondary-*`, `destructive-*`/`error-*`, `success|warning|info-*` sauf `-500`, `neutral-*`) du styleguide et du preset Tailwind : utiliser les tokens directs du thème (`primary`, `muted`, `accent`, `card`, `border`…). Ombres alignées sur `--shadow-*`, textes sur surfaces `card`/`popover`/`destructive` avec leur `-foreground`, anneaux de focus sur `--ring`.
