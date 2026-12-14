# @egen-civitas/esm-agent-channel

**État : phase F2 construite** (F2.1 à F2.7) : connexion, session, authentification, ordres signés, modules et répartiteur d'outils, catalogue, reprise des runs.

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

## Session : poignée de main et négociation (étape F2.2)

Avec l'option `session`, le canal envoie **`session.hello`** à **chaque** ouverture (reconnexions comprises) et attend **`session.welcome`**. Sans cette option, rien n'est négocié et `session.welcome` est remis aux abonnés comme tout message (l'application gère alors elle-même la poignée de main).

```ts
const channel = new AgentChannel({
  url: 'wss://exemple.test/agent',
  session: { clientId: 'tab-1', locale: 'fr-FR', capabilities: ['agent-runs.v1', 'voice.v1'] },
});
await channel.open();                          // tenu quand session.welcome est reçu, pas avant
channel.ready;                                 // vrai : socket ouvert ET session établie
channel.currentSession;                        // { sessionId, protocol, capabilities, heartbeatMs?, resumed }
channel.hasCapability('agent-runs.v1');        // n'utiliser une fonction que si elle a été retenue
channel.onSession((info) => { /* à chaque session établie */ });
```

| Sujet | Comportement |
| --- | --- |
| Prêt | `open()` n'est tenu et `ready` n'est vrai qu'après `session.welcome`. **Avant**, `send` lève `NOT_READY` et tout message applicatif reçu est **écarté** et signalé. |
| Capacités | Seule l'**intersection** de ce qui a été demandé et de ce que le serveur retient est utilisable (`currentSession.capabilities`, dans l'ordre de la demande) : un serveur ne peut pas imposer une capacité non demandée. Serveur qui accepte tout, partiellement, ou refuse tout : le canal fonctionne dans les trois cas. |
| Délai | Sans `session.welcome` dans `welcomeTimeoutMs` (5 000), la connexion est coupée (code 4001) et rétablie. |
| Réponse invalide | Un `session.welcome` mal formé ou inattendu (second welcome) est signalé (`HANDSHAKE_FAILED`) ; un welcome mal formé coupe et rétablit la connexion ; la session déjà établie n'est jamais remplacée. |
| Protocole incompatible | Le serveur parle une autre version : erreur et fermeture **sans reconnexion** (`reason` : `protocol-mismatch`, code 4002). |
| Reprise | Chaque nouveau `session.hello` propose la dernière session annoncée (`resumeSessionId`). `currentSession.resumed` dit si le serveur l'a reprise. La session est **effacée** à chaque coupure : le canal n'est pas prêt tant que la nouvelle poignée de main n'est pas faite. |
| Battement | Si le serveur annonce `heartbeatMs`, le client ne dépasse jamais cet intervalle, **borné à une seconde au plus bas** (le serveur ne peut pas faire marteler le client). Aucun `ping` avant `session.welcome`. |
| Compatibilité | Un type de message inconnu est remis aux abonnés tel quel : l'ajout d'un message ne casse aucun client. |
| Réglage | `session` est validé à la construction par les validateurs du protocole (`validateSessionHello`) : un `clientId` ou un nom de capacité mal formé lève une `RangeError` tout de suite. |

Le `sessionId` annoncé est le `sub` des ordres signés de la session (étape F2.4).

## Authentification de l'ouverture (étape F2.3)

```ts
new AgentChannel({ url, auth: { mode: 'cookie' } });                 // web (par défaut)
new AgentChannel({ url, auth: { mode: 'ticket', getTicket: ({ signal }) => fetchTicket(signal) } }); // natif
```

En mode `ticket`, `getTicket` est appelée **avant chaque connexion** (jamais de réutilisation). Le ticket est présenté en **sous-protocole** (`egen-agent.v1`, puis `egen-agent.ticket.<ticket>`) : il n'entre ni dans l'adresse, ni dans un message, ni dans une erreur. Le serveur retient `egen-agent.v1` et ferme avec **1008** un ticket absent, inconnu, expiré ou rejoué (le canal ne reconnecte alors pas). Un échec d'obtention donne `AUTH_FAILED` et suit la politique de reconnexion.

## Ordres signés, outils, catalogue, reprise (étapes F2.4 à F2.7)

Tout passe par des **modules** (`defineChannelModule`, `attachChannelModules`) : le cœur du canal ne change pas.

```ts
const registry = createToolRegistry();                 // le moteur d'interaction y enregistre ses outils
const detach = attachChannelModules(channel, [
  createToolDispatcher({ registry, hasPrivileges, verifier: createToolCallVerifier({ mode: 'enforce', keys }) }),
  createToolCatalog({ registry, hasPrivileges, subscribePrivileges }),
  createRunSync({ onEvent, onSnapshot }),
]);
```

| Sujet | Comportement |
| --- | --- |
| Signature (`enforce`) | JWS `ES256`, `typ` dédié, `aud`, `sub` = session, fenêtre de 120 s (dérive 30 s), `jti` unique, `runId` et `actionId` exigés, clair identique au signé ; **le contenu signé est exécuté** |
| `warn` | accepte l'absence de signature (signalée) ; **refuse** toute signature invalide |
| `off` | aucune vérification de signature (développement) |
| Droits | un outil avec `requiredPrivileges` est refusé et non publié sans `hasPrivileges` |
| Délai | le `timeoutMs` du descripteur est un maximum |
| `tool.cancel` | signal d'abandon ; rien ne démarre après ; pas de réponse, sauf si l'outil a tout de même abouti |
| Catalogue | `tools.sync` à chaque session, `tools.delta` ensuite |
| Runs | remise ordonnée et unique ; `run.sync` sur trou et à la reconnexion (`seq` à partir de 1, sans saut) |
