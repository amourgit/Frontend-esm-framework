---
'@egen-civitas/esm-globals': major
'@egen-civitas/esm-extensions': major
'@egen-civitas/rspack-config': major
'@egen-civitas/esm-framework': major
---

Retrait complet de l'ancien modèle Espace / Site, remplacé par le système de dimensions (`docs/dimensions/ARCHITECTURE.md`).

**Changements cassants**

- `esm-globals` : suppression des types `Window.egenCtx*` (`egenCtxMode`, `egenCtxDefaultSpace`, …).
- `esm-extensions` : suppression de `NavEntryMeta.workspaces`, de `NAV_ALL_WORKSPACES` et de `isNavEntryInWorkspace`. La visibilité d'une
  contribution se déclare avec `meta.dimensions` (identifiants d'instances) et se calcule avec le pipeline de visibilité.
- `rspack-config` : `PUBLIC_ENV_PREFIXES` ne contient plus `EGEN_CTX_` ; `EGEN_CTX_MODE` n'a plus de défaut dans `.env.defaults`.
- `esm-framework` : les exports ci-dessus disparaissent de la façade et des mocks.

**Migration** : remplacer `workspaces: ['a']` par `dimensions: ['<idInstance>']`, et supprimer les variables `EGEN_CTX_*` des fichiers `.env`.
