# Suivi — système de matching

Reprise : lire `ARCHITECTURE.md`, puis ce fichier. Guide pour les applications : `GUIDE.md` (à tenir à jour). Mettre à jour à chaque étape, avant de pousser.

## Framework
- [x] M1 Paquet `@egen-civitas/esm-matching` : contrats, données, types, opérateurs, compilation
- [x] M2 Exécution : logique des groupes, progression temps réel, actions, politique de sécurité
- [x] M3 Hooks React, ports framework, README
- [x] M4 Façade `esm-framework`, mocks, changeset, chaîne complète

- [x] M5 Mode immédiat `engine.test` (préalable à l’alignement du Core)

## Alignement du Core (après publication de M5)
- [x] C1 Filtres de `ui-kit` (`filter-bar`)
- [x] C2 Audiences (`esm-informations-app`) et annuaire
- [x] C3 Règles de la TopBar
- [x] C4 Validation des champs (`ui-kit`)
- Hors périmètre : outillage de build, service worker, simples contrôles d’URL et d’identifiant (aucune donnée confrontée à des configurations).

## Décisions (prises selon la règle : sécurité et fiabilité d'abord)
- 2026-12-12 — Configuration en données pures ; le code est enregistré par nom.
- 2026-12-12 — Valeur absente ou de mauvais type : `error` par défaut ; `negate` ne transforme jamais une erreur en succès.
- 2026-12-12 — Actions après l'évaluation complète par défaut.
- 2026-12-12 — Moteur sans interface ; `toast` et `notify` sont des ports fournis par l'application.

## Limites connues
- Évaluation dans le navigateur : ne remplace pas un contrôle serveur.
- La protection contre les regex lentes est une heuristique : un motif écrit par un tiers non fiable doit être évité.
- Un opérateur asynchrone qui ignore le signal d'annulation continue en arrière-plan (son résultat est ignoré).
