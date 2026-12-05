---
'@egen-civitas/egen': patch
'@egen-civitas/esm-styleguide': patch
'@egen-civitas/esm-vue-utils': patch
---

Nettoyage de lint sans changement de comportement : import dupliqué fusionné (`egen`, `devserver`), commentaire `eslint-disable` visant une règle inexistante retiré (`esm-styleguide`, loader), expression sans effet rendue explicite et exceptions de lint justifiées (`esm-vue-utils`, `esm-styleguide`).
