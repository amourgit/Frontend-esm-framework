---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-testing': minor
'@egen-civitas/sdk': minor
---

Intents (lot C4) — briques communes. `esm-embed-protocol` : `expandIntentPath(gabarit, params)` remplace les paramètres `:nom` du chemin d'un intent (`provides[].path`) par des valeurs encodées ; paramètre manquant ou de type refusé ⇒ échec explicite, aucune valeur ne sort de son segment. `esm-embed-testing` : option `intents` de `createTestHost` (`navigation.intent` servie, `NOT_FOUND` si inconnu). `sdk` : `createTestShell` sert par défaut les intents déclarés dans `provides` du manifeste (sous `/<route>`), ou une table fournie, ou `intents: false`.
