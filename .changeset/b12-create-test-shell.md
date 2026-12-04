---
'@egen-civitas/sdk': minor
'@egen-civitas/esm-embed-testing': minor
---

B12 — `createTestShell` (sous-chemin `@egen-civitas/sdk/testing`) : Shell simulé pour tester une app EGEN dans le mode `embedded` (vrai `HostConnection` en mémoire) ou `standalone`, sans navigateur ni Core. Expose `app`, `calls`, `notifications`, `published`, `provide`, `emit.*`, `hostDown`, `advance`, `destroy` ; valide le manifeste comme le Shell. `createTestHost` gagne l'option `providers`, `providers` (fournisseurs vivants) et `hostDown()`. `@egen-civitas/esm-embed-testing` devient pair facultatif du SDK.
