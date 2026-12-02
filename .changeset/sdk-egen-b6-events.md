---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-client': minor
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/sdk': minor
---

Événements étendus (B6), additifs : `publish(topic, payload, { to, correlationId, v })`, abonnement enveloppe `events.on` (`EgenEvent` avec `meta.source` posé par le Shell, non falsifiable), `once`, `request`/`respond` (corrélation, délai 10 s, `TIMEOUT`), `define` (sujets typés validés localement). L'hôte applique le ciblage `to` et fournit le bus de référence `createEventBus`. Les fournisseurs et clients plus anciens restent compatibles (`source` vaut `unknown` sans `meta` du fournisseur ; `subscribe` historique inchangé).
