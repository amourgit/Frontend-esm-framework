---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-client': minor
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/sdk': minor
---

Notifications et dialogues étendus (B7), additifs : `notifications.show` renvoie une poignée `{ id, displayed, closed, dismiss }` (`closed` : `user | timeout | api | deduplicated`, jamais pendante) ; `notifications.dismiss` ; action de toast `{ label, topic }` (le Shell publie `topic` sur le bus, aucun code exécuté) ; `dialogs.alert` (servie seulement si le Core la fournit, pas de `prompt`). Nouveau contrat fournisseur optionnel `NotificationShown` (`closed`, `dismiss`) et `dialogs.alert`.
