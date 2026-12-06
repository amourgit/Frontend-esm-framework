---
'@egen-civitas/esm-theme': minor
'@egen-civitas/esm-styleguide': minor
'@egen-civitas/esm-app-shell': minor
'@egen-civitas/tailwind-preset': minor
---

Thème : squelette étendu TokiForge, vocabulaire ouvert, cache de démarrage et typographie réellement appliquée.

- `esm-theme` : porte le squelette étendu de TokiForge (`tokens`, couleurs dérivées, politique, document `egen-tokens.json`) ; plus aucune clé ni groupe inconnu n'est ignoré (assainissement tolérant `sanitizeThemeStyles`, clés d'extension via `getExtensions()`) ; cache `localStorage` revalidé à chaque démarrage (ETag), synchronisation entre onglets et au retour au premier plan ; chargement des polices du thème ; `getThemeState`, `resetThemeCache`.
- `esm-app-shell` : le script du `<head>` pose le thème de la dernière visite (CSS et polices) dès la première peinture.
- `esm-styleguide` : repliers déplacés dans la couche `egen-fallback` (le thème gagne toujours, quel que soit l'ordre des feuilles) ; typographie du thème appliquée (`html`, titres, code, champs), classes `.typo-*`, alias Tailwind complets (tailles 5xl–9xl, graisses, interlignes, crénages).
- `tailwind-preset` : `font-heading`, `font-body`, `font-display`, `font-ui`, `font-code`.
