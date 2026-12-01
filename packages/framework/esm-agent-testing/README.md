# @egen-civitas/esm-agent-testing

**État : squelette (étape F1.6).** Le paquet compile et ne contient encore aucun code fonctionnel ; le simulateur est construit à l'**étape F1.7**.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

Permettre de tester **tout le frontend sans backend** : un faux backend qui envoie des ordres, un faux navigateur, de faux connecteurs. Modèle : `esm-embed-testing`.

## Ce que ce paquet ne fait pas

- Ce n'est **pas un backend** : il ne contient aucune logique d'agent ni de passerelle de capacités ; il rejoue des scénarios.
- Il n'est pas destiné à être chargé en production.

## API publique prévue (étape F1.7)

| Élément | Rôle |
| --- | --- |
| Faux serveur WebSocket (Node, bibliothèque `ws`) pilotable par script | Envoyer des `tool.call` signés et des `run.event` ; simuler coupure, latence, doublons, messages trop gros |
| Faux navigateur | Fabrique d'un `window` et d'un DOM minimaux |
| Faux connecteurs | Simuler le plan Provider |
