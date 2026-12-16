---
'@egen-civitas/esm-agent-interaction': minor
---

Agent F3.2 : résolution des cibles. `createTargetResolver` transforme un descripteur `Target` en un élément unique (`declaredId`, `ref`, `role`+`name`, `label`, `text`, `within`, `nth`, `appId`, `frameId`, `route`) ou en erreur explicite (`AMBIGUOUS_TARGET` avec candidats, `TARGET_NOT_FOUND`, `NOT_INTERACTABLE` avec raison, `STALE_REF`). La perception expose `inspect`, `lastSnapshotId` et `refFor`.
