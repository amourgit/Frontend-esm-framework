---
'@egen-civitas/esm-styleguide': minor
---

`showSnackbar` renvoie un handle `SnackbarHandle` (`closed` : promesse résolue avec la cause `user` | `timeout` | `action` | `api` | `replaced`, et `close()`), ce qui permet au Shell de suivre et fermer un toast (notifications `closed`/`dismiss` du SDK). Compatible : l'ignorer reste valide ; un titre invalide renvoie `undefined`. Fermer avant l'affichage empêche le toast d'apparaître.
