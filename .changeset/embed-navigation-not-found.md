---
'@egen-civitas/esm-embed-protocol': minor
'@egen-civitas/esm-embed-host': minor
'@egen-civitas/esm-embed-client': minor
'@egen-civitas/esm-embed-testing': minor
---

Contrat « page introuvable » : une app embarquée ne rend plus sa propre 404, elle la délègue au Shell.

- **protocole** : méthode `navigation.notFound(path?)` (chemin interne ou aucun argument ; tout autre argument est rejeté) dans la capacité `navigation` existante (aucune nouvelle capacité, rétrocompatible).
- **hôte** : option `onNotFound({ path })` de `createEmbedHost` ; le chemin est normalisé et débarrassé des paramètres sensibles, l'appel est limité en débit comme `report`. Sans callback : accepté, sans effet.
- **client** : `egen.navigation.notFound(path?)`.
- **testing** : le simulateur journalise `notFound` dans `calls`.
