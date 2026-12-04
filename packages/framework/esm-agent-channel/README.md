# @egen-civitas/esm-agent-channel

**État : étape F2.1 faite** (`AgentChannel` : connexion, états, reconnexion, battement, bornes de taille). Les étapes F2.2 à F2.8 (négociation, authentification, vérification des ordres signés, modules, catalogue, reprise des runs) restent à construire.

Spécification : document d'architecture « L'agent qui agit dans l'interface » et document de suivi « Agent : phases et étapes du développement frontend », dans le dossier `docs/` du dépôt Core.

## Responsabilité

Transporter les messages entre le navigateur et le backend d'agents, **authentifier** l'ouverture, **reconnecter** et **vérifier les ordres signés** avant qu'ils n'atteignent le moteur d'interaction.

## Ce que ce paquet ne fait pas

- Il **ne connaît ni plan ni mode** : il ne sait pas ce qu'est un run, seulement comment ses messages circulent.
- Il n'agit pas sur l'écran (c'est `esm-agent-interaction`) et n'affiche rien (c'est `esm-agent-overlay`).
- Il ne définit pas la forme des messages (c'est `esm-agent-protocol`).
- Un ordre dont la signature est invalide n'atteint **jamais** le répartiteur d'outils.

## `AgentChannel` (étape F2.1)

```ts
import { AgentChannel } from '@egen-civitas/esm-agent-channel';

const channel = new AgentChannel({ url: 'wss://exemple.test/agent' });
channel.onStateChange(({ state, attempt, delayMs, reason }) => { /* … */ });
channel.onMessage((message) => { /* enveloppe valide */ });
channel.onError((error) => { /* error.code : NOT_OPEN, MESSAGE_TOO_LARGE, INVALID_MESSAGE, CONNECT_FAILED, LISTENER_ERROR */ });
await channel.open();
channel.send({ v: 1, id: 'c-1', type: 'ping', ts: Date.now(), payload: { t: Date.now() } });
await channel.close();
```

**États** : `idle`, `connecting`, `open`, `closing`, `closed`. Après une coupure inattendue, le canal repasse en `connecting` (avec le numéro de tentative et le délai avant la suivante) ; `closed` n'est atteint que par `close()` ou à l'abandon (`reason` : `closed-by-client`, `max-attempts`, `reconnect-disabled`, `no-reconnect-code`).

| Sujet | Comportement | Réglage |
| --- | --- | --- |
| Reconnexion | recul **exponentiel avec jitter**, plafonné ; abandon après un nombre maximal de tentatives | `reconnect` : `initialDelayMs` (500), `maxDelayMs` (30 000), `factor` (2), `jitter` (0,5), `maxAttempts` (10, ou `Infinity`), `stableAfterMs` (10 000), `noReconnectCodes` (`[1008]`) ; `false` pour désactiver |
| Anti-boucle | le compteur de tentatives ne revient à zéro qu'après une connexion **stable** : un serveur qui accepte puis coupe aussitôt ne remet pas le recul à zéro | `stableAfterMs` |
| Pas de reconnexion | après le code 1008 (violation de politique : un refus d'accès ne se règle pas en insistant) | `noReconnectCodes` |
| Battement | `ping` régulier ; **tout message reçu** prouve que la connexion vit ; sans réponse dans le délai, la connexion est coupée (code 4000) puis rétablie | `heartbeat` : `intervalMs` (25 000), `timeoutMs` (10 000) ; `false` pour désactiver |
| Taille maximale | mesurée en **octets** (UTF-8), refusée **en entrée** (la connexion est coupée, code 1009, puis rétablie) **et en sortie** (`send` lève `MESSAGE_TOO_LARGE`) | `maxMessageBytes` (1 048 576) |
| Délais | ouverture et fermeture bornées | `connectTimeoutMs` (10 000), `closeTimeoutMs` (2 000) |
| Adresse | une chaîne, ou une fonction rappelée à **chaque** connexion (ticket à usage unique, étape F2.3) | `url` |

**Aucune file d'attente cachée** : `send` échoue clairement (`NOT_OPEN`) si le canal n'est pas ouvert, car rejouer des messages après une coupure poserait des problèmes d'ordre et de doublons, qui relèvent des couches au-dessus (`run.sync`, étape F2.7). Les doublons venus du serveur sont transmis tels quels. Seules des **enveloppes valides** sont remises aux abonnés ; le `pong` du battement est traité en interne. Un abonné qui lève une exception est signalé (`LISTENER_ERROR`) sans casser le canal ni les autres abonnés.

**Testable** : le constructeur `WebSocket` (celui du navigateur par défaut) et le hasard du jitter sont injectables. Les tests utilisent un faux socket et l'horloge simulée pour les délais exacts, et le simulateur d'`esm-agent-testing` pour de vraies coupures.

## API publique prévue (étapes suivantes)

| Étape | Élément |
| --- | --- |
| F2.2 | Poignée de main `session.hello` / `session.welcome` et négociation des capacités (dont `agent-runs.v1`) : le client n'utilise que les capacités retenues |
| F2.3 | Authentification de l'ouverture : cookie de session ou ticket court à usage unique |
| F2.4 | Vérification des ordres signés des `tool.call` (modes `off`, `warn`, `enforce`), contenu signé exécuté (contrat de `esm-agent-protocol`) |
| F2.5 | `defineChannelModule({ name, attach(channel) })` ; répartiteur d'outils avec délai maximal et gestion de `tool.cancel` ; registre d'outils (interface) |
| F2.6 | Publication du catalogue : `tools.sync` puis `tools.delta`, filtré par droits |
| F2.7 | Reprise par `run.sync` et détection des trous de numéros |
