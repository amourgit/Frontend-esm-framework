---
'@egen-civitas/esm-embed-client': minor
---

`egen.navigation.bindHistory(options?)` : navigation partagée clés en main pour les apps dont le routeur utilise l'API History, y compris celles dont la **page ne tient que dans la query-string** (Penpot : `/?screen=workspace&file-id=…`, toujours à la racine).

- observe `pushState` / `replaceState` (silencieux : aucun événement) et `popstate`, sans changer le comportement de l'app ; l'arrêt restitue les méthodes d'origine ;
- ouvre une page demandée par le Core par `replaceState` + `popstate` (aucune entrée d'historique ajoutée par l'app) ;
- `ignoreParams` / `pageParams` : les paramètres qui ne définissent pas la page (zoom, panneau…) ne sont pas des navigations et sont conservés quand le Core demande une page ;
- `createHistoryAdapter` et `historyPath` exportés pour composer avec `egen.navigation.bind`.

Hôte : tests de non-régression d'une navigation dont seule la query change (URL du Core, retour/avance, paramètres sensibles, longues URLs).
