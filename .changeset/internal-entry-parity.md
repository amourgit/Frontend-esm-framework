---
'@egen-civitas/esm-framework': patch
---

L'entrée `src/internal`, celle que le shell partage aux apps, réexporte `esm-matching`, `esm-context` et
`esm-dimensions` comme `index` : les apps ne meurent plus au chargement (`matchRule is not a function`).
