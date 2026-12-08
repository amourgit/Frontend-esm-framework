# @egen-civitas/esm-agent-runs

**État : squelette (étape F1.6).** Le paquet compile et ne contient encore aucun code fonctionnel ; il est construit en **phase F5**.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

Construire l'**état d'un run** à partir du flux d'événements du backend, et exposer ce qu'il faut pour l'afficher et le contrôler : plan, étapes, action courante, mode effectif, approbation en attente, erreurs, bilan.

## Ce que ce paquet ne fait pas

- **Une commande n'est jamais appliquée localement** : l'état change seulement quand le backend l'annonce.
- Il n'ouvre aucune connexion (c'est `esm-agent-channel`) et ne dessine rien.
- Les composants visuels (badges, liste du plan, carte d'accord…) vivent dans `esm-styleguide/src/agent/` (styleguide désormais dans le repo Core), pas ici.
- Il n'exécute aucune action métier.

## API publique prévue

| Étape | Élément |
| --- | --- |
| F5.1 | Réducteur pur `reduce(state, runEvent)` : ordre par `seq`, doublon ignoré, trou détecté (demande de `run.sync`) |
| F5.2 | Sélecteurs (plan avec états, action courante, étiquette de mode, bascules, approbations) et fonctions de contrôle qui envoient `run.control` : `pause`, `resume`, `cancel`, `next`, `approve`, `deny`, `set_style`, `set_mode` |
| F5.3 | Hooks React `useRun(runId)`, `useRuns()`, `useRunControls(runId)` branchés sur le canal |
