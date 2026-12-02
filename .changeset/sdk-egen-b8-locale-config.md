---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-client': minor
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/sdk': minor
---

Locale et configuration étendues (B8), additives : `locale.set` (demande, grant `write` approuvé par l'opérateur), `locale.fallbackChain` (restreinte aux `locales` du manifeste), `locale.format.date/number/relativeTime` (local, dans la langue du Shell) ; `config.getValue(path, fallback)` (chemins protégés) et `config.environment()` (clés fermées `{ name, appBaseUrl }`, fournisseur optionnel `environment`). Helpers `buildFallbackChain` et `isLocaleTag`.
