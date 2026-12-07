---
'@egen-civitas/esm-agent-protocol': major
'@egen-civitas/esm-theme': major
---

Retrait des dernières traces du multitenancy (ADR-21).

`esm-agent-protocol` : le champ `tenant` est supprimé du type `Run` ; la visibilité d'un script `'tenant'` devient `'instance'` (`Script.visibility`, `SCRIPT_VISIBILITIES`), `'tenant'` est désormais refusé par `validateScript`. Le backend doit lire/écrire `instance` et ne plus attendre ni émettre `tenant`.

`esm-theme` : le champ `meta.tenantId` est supprimé du document de jetons (`EgenTokensMeta`, `buildEgenTokensDocument`) ; un `tenantId` porté par un thème déjà stocké est écarté. Le backend ne doit plus attendre ni persister `meta.tenantId`.
