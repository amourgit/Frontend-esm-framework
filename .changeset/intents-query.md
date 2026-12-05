---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-host': patch
'@egen-civitas/sdk': minor
---

Intents — paramètres de requête (D-06b). `provides[].query` : liste fermée (≤ 20 noms) des paramètres de requête que l'app fournisseuse accepte en plus du chemin ; refus à la validation d'un doublon, d'un paramètre sensible (`token`, `code`… et `navigation.sensitiveParams`) ou d'un nom déjà présent dans le chemin. `expandIntentPath(gabarit, params, query)` ne transporte que ces paramètres (valeurs encodées), écarte et liste les autres (`ignored`). `DEFAULT_SENSITIVE_PARAMS` et `isSensitiveParam` deviennent la source unique du protocole (l'hôte les réexporte). `createTestShell` sert `query` et signale les paramètres écartés dans `shell.warnings`.
