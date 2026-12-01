# @egen-civitas/esm-agent-interaction

**État : squelette (étape F1.6).** Le paquet compile et ne contient encore aucun code fonctionnel ; il est construit en **phase F3**.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

L'**Interaction Runtime** tourne dans la page : il **lit** l'écran, **exécute** clics et saisies, **détecte** l'intervention de l'utilisateur et applique une **garde locale**. Il est chargé par le Core et par les applications montées en iframe.

## Ce que ce paquet ne fait pas

- Il **n'a aucune autorité** : il n'exécute que des ordres signés par le backend.
- Il **ne contacte aucun connecteur** (le plan Provider relève d'un autre composant).
- Il n'existe **aucun outil d'exécution de code arbitraire**.
- Il ne dessine pas lui-même le curseur, les halos et les bulles : c'est `esm-agent-overlay`.
- Il n'ouvre aucune connexion : il enregistre ses outils dans le registre de `esm-agent-channel`.

## API publique prévue

| Étape | Élément |
| --- | --- |
| F3.1 | Perception `ui.describe` : instantané de l'écran avec ses éléments, noms accessibles calculés selon ARIA, valeurs sensibles masquées |
| F3.2 | Résolution d'une `Target` selon l'algorithme du §13.4 : résultat unique ou `AMBIGUOUS_TARGET`, jamais « le premier » ; sinon `NOT_INTERACTABLE` |
| F3.3 | Actionneurs `ui.click`, `ui.hover`, `ui.type`, `ui.select_option`, `ui.toggle`, `ui.press_key`, `ui.scroll`, `ui.drag`, `ui.upload`, `ui.focus`, `ui.wait_for` : séquences d'événements réels |
| F3.4 | Observateur : stabilité de l'écran, intervention de l'utilisateur (`USER_INTERRUPTED`), marquage des événements produits par le moteur |
| F3.5 | Garde locale : `SENSITIVE_FIELD`, `FORBIDDEN_ZONE`, `NAVIGATION_BLOCKED`, `FILE_NOT_ALLOWED`, `RATE_LIMITED` |
| F3.6 | Rapporteur : chaque action renvoie un `ActionResult` avec observation et vérification |
| F3.7 | `declareAgentAction` et `useAgentAction` ; attributs `data-agent-id`, `data-agent-risk`, `data-agent-sensitive`, `data-agent-forbidden`, `data-agent-busy` |
| F3.8 | Publication des descripteurs des outils `ui.*` et de `navigate` dans le registre du canal |
