# @egen-civitas/esm-agent-guide

**État : squelette (étape F1.6).** Le paquet compile et ne contient encore aucun code fonctionnel ; il est construit en **phase F8**.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

**Guider** l'utilisateur dans une procédure enregistrée : un lecteur prend un `Script` et un jeu de paramètres et pilote l'overlay étape par étape. Il fournit aussi la **relecture** (chronologie en lecture seule d'un run).

## Ce que ce paquet ne fait pas

- Il **n'a pas besoin du modèle** : le script et l'Interaction Runtime suffisent ; le guidage fonctionne même si l'agent est indisponible.
- Il ne valide **jamais** une saisie en la comparant au contenu exact : la valeur doit être « du bon type ».
- Le mode relecture **n'exécute rien**.
- Il ne dessine pas lui-même les halos et les bulles (c'est `esm-agent-overlay`).

## API publique prévue

| Étape | Élément |
| --- | --- |
| F8.1 | Lecteur de script qui pilote l'overlay étape par étape |
| F8.2 | Validation des gestes de l'utilisateur : clic de confiance sur la cible, valeur du bon type, option choisie, route atteinte |
| F8.3 | Contrôles du lecteur : indice, montrer, passer, précédent, quitter ; barre de progression ; usage au clavier |
| F8.4 | Cibles `real` et `training` (`training` refusée si aucun environnement de démonstration n'est configuré) |
| F8.5 | Formulaire de paramètres construit à partir des `ScriptParameter` |
| F8.6 | Mode relecture (`review`) : chronologie en lecture seule avec filtres |
