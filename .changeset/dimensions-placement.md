---
'@egen-civitas/esm-dimensions': minor
'@egen-civitas/esm-extensions': minor
'@egen-civitas/esm-routes': minor
'@egen-civitas/esm-framework': minor
---

Le placement d'une app ne vient que de l'administration (`docs/dimensions/ARCHITECTURE.md`, règle 7).

- `esm-dimensions` : une affectation désigne une app (`module`) ou une contribution (`module/nom`, prioritaire) ; sans affectation,
  l'app est dans la dimension par défaut. `meta.dimensions` déclaré par une app n'est lu que si le réglage `declarations` est actif
  (faux par défaut : **changement de comportement**). Nouvelle commande `updateSettings` et réglages effectifs dans le contexte
  (`settings`), pour tout administrer à chaud. `setAssignment` refuse une instance inconnue. `placementOf` donne l'origine du placement.
- `esm-extensions` : inventaire des contributions connues (`noteContribution`, `getKnownContributions`, `subscribeContributions`).
- `esm-routes` : chaque page, extension et modal d'une app est inventoriée dès son enregistrement.
