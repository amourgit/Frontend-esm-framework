---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-client': minor
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/sdk': minor
---

Audit du Shell (A6) : `HostProviders.audit` reçoit des événements SANS charge utile (`connection.opened|closed`, `call`, `subscribe` : module, capacité, méthode, résultat, durée). Télémétrie étendue (B9) : `telemetry.error`, `trace` (mesure sans gêner le résultat) et `health` ; politique opérateur du grant `telemetry` (`levels`, `sampleRate`, jamais d'échantillonnage des erreurs/health), plafonds de confidentialité (message 2000, pile 4096, détail 500, contexte 8 Kio), masquage `redact` par le Shell, repli sur `log`/`metric` pour un fournisseur plus ancien ; `diagnose()` expose `rttMs` et `recentErrors`.
