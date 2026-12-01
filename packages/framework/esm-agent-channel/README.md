# @egen-civitas/esm-agent-channel

**État : squelette (étape F1.6).** Le paquet compile et ne contient encore aucun code fonctionnel ; il est construit en **phase F2**.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

Transporter les messages entre le navigateur et le backend d'agents, **authentifier** l'ouverture, **reconnecter** et **vérifier les ordres signés** avant qu'ils n'atteignent le moteur d'interaction.

## Ce que ce paquet ne fait pas

- Il **ne connaît ni plan ni mode** : il ne sait pas ce qu'est un run, seulement comment ses messages circulent.
- Il n'agit pas sur l'écran (c'est `esm-agent-interaction`) et n'affiche rien (c'est `esm-agent-overlay`).
- Il ne définit pas la forme des messages (c'est `esm-agent-protocol`).
- Un ordre dont la signature est invalide n'atteint **jamais** le répartiteur d'outils.

## API publique prévue

| Étape | Élément |
| --- | --- |
| F2.1 | `AgentChannel` : états `idle`, `connecting`, `open`, `closing`, `closed` ; reconnexion automatique avec recul exponentiel et jitter ; battement `ping`/`pong` ; taille maximale de message configurable |
| F2.2 | Poignée de main `session.hello` et négociation des capacités (dont `agent-runs.v1`) : le client n'utilise que les capacités retenues par le serveur |
| F2.3 | Authentification de l'ouverture : cookie de session ou ticket court à usage unique |
| F2.4 | Vérification des signatures JWS des `tool.call` (modes `off`, `warn`, `enforce`) |
| F2.5 | `defineChannelModule({ name, attach(channel) })` ; répartiteur d'outils avec délai maximal et gestion de `tool.cancel` ; registre d'outils (interface) |
| F2.6 | Publication du catalogue : `tools.sync` puis `tools.delta`, filtré par droits |
| F2.7 | Reprise par `run.sync` et détection des trous de numéros |
