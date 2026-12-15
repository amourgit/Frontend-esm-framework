# @egen-civitas/esm-agent-channel

## 0.4.0

### Minor Changes

- ea7f0a7: Agent F2.3 : authentification de l’ouverture du canal. Mode cookie (web) ou ticket à usage unique (natif), présenté en sous-protocole WebSocket, jamais dans l’adresse ; contrat partagé dans le protocole ; le simulateur émet les tickets et refuse le rejeu (1008).
- 9d34077: Agent F2.4 à F2.7 : vérification des ordres signés (`jose`, modes off/warn/enforce), modules du canal, registre et répartiteur d’outils (délai maximal, annulation, droits), publication du catalogue (`tools.sync`/`tools.delta`) et reprise des runs (`run.sync`).

### Patch Changes

- Updated dependencies [ea7f0a7]
  - @egen-civitas/esm-agent-protocol@1.1.0

## 0.3.1

### Patch Changes

- Updated dependencies [cfaa0d4]
  - @egen-civitas/esm-agent-protocol@1.0.0

## 0.3.0

### Minor Changes

- 2d5ebb4: Poignée de main et négociation des capacités. `esm-agent-channel` : option `session` de `AgentChannel` ; `session.hello` envoyé à chaque ouverture, reconnexions comprises, avec la dernière session annoncée à reprendre ; le canal n'est prêt (`ready`, `open()` tenu) qu'après `session.welcome`, avant quoi `send` lève `NOT_READY` et tout message applicatif reçu est écarté ; seule l'intersection des capacités demandées et retenues est utilisable (un serveur ne peut pas imposer une capacité non demandée) ; délai maximal de réponse ; protocole incompatible refusé sans reconnexion ; battement annoncé par le serveur adopté, sans jamais descendre sous une seconde ; nouvelles API `ready`, `currentSession`, `hasCapability`, `onSession`. `esm-agent-protocol` publie les validateurs de la poignée de main (`validateSessionHello`, `validateSessionWelcome`, `PROTOCOL_VERSION`, `MIN_HEARTBEAT_MS`, `MAX_HEARTBEAT_MS`) : client et serveur valident la même forme. `esm-agent-testing` : le simulateur peut annoncer une autre version du protocole (option `protocol`).

### Patch Changes

- Updated dependencies [2d5ebb4]
  - @egen-civitas/esm-agent-protocol@0.3.0

## 0.2.0

### Minor Changes

- d44916f: Première implémentation du canal de l'intégration « agent » : `AgentChannel`, le client WebSocket de `egen-agent.v1`. Machine à états (`idle`, `connecting`, `open`, `closing`, `closed`), reconnexion automatique avec recul exponentiel et jitter (anti-boucle : le compteur de tentatives ne revient à zéro qu'après une connexion stable ; aucune reconnexion après le code 1008), battement `ping`/`pong` qui détecte une connexion morte, taille maximale de message mesurée en octets et refusée en entrée comme en sortie, enveloppes valides seulement remises aux abonnés, aucune file d'attente cachée à l'envoi. Constructeur WebSocket et hasard injectables.

## 0.1.0

### Minor Changes

- 7b19390: Phase F1 de l'intégration « agent » : contrats et squelettes. `esm-agent-protocol` publie les types de référence de `egen-agent.v1` (runs, étapes, actions, cibles, observations, journal, capacités, scripts, tutoriels), l'enveloppe des messages, les 20 messages du canal, les 34 codes d'erreur de l'annexe E et les validateurs d'exécution. `esm-agent-testing` fournit le simulateur de canal (faux serveur WebSocket scripté, ordres signés, pannes simulées), un faux navigateur et de faux connecteurs. `esm-agent-channel`, `-interaction`, `-overlay`, `-runs` et `-guide` sont des squelettes (README : responsabilité, limites, API prévue), construits dans les phases suivantes. Les paquets restent en `0.x` tant que les contrats ne sont pas stabilisés.
