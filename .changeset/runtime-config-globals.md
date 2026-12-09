---
'@egen-civitas/esm-runtime-config': minor
---

Globales de l'hôte (FW-22) : trois nouvelles clés issues de `window` (`paths.spaBase` ← `spaBase`, `paths.apiBase` ← `egenBase`, `platform.target` ← `egenTarget`) avec les conversions `string` et `target` du pont d'environnement ; une transformation qui retourne `undefined` signifie « absente » (la clé retombe sur son défaut). Nouvel accesseur de capacité `getHostBridgeObject()` pour le pont natif, hors du magasin qui gèle en profondeur. `getEgenSpaBase()` reste une API du shell (ADR-23).
