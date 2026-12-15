# @egen-civitas/esm-agent-protocol

## 1.2.0

### Minor Changes

- dd724bf: Agent F3.1 : perception `ui.describe`. Le protocole publie les types de l’instantané (`UiSnapshot`, `UiElement`…) ; le moteur d’interaction lit la page (éléments interactifs et repères, nom accessible ARIA, valeurs sensibles masquées, plafonds) et retrouve un élément par `ref` ou répond `STALE_REF`.

## 1.1.0

### Minor Changes

- ea7f0a7: Agent F2.3 : authentification de l’ouverture du canal. Mode cookie (web) ou ticket à usage unique (natif), présenté en sous-protocole WebSocket, jamais dans l’adresse ; contrat partagé dans le protocole ; le simulateur émet les tickets et refuse le rejeu (1008).

## 1.0.0

### Major Changes

- cfaa0d4: Retrait des dernières traces du multitenancy (ADR-21).

  `esm-agent-protocol` : le champ `tenant` est supprimé du type `Run` ; la visibilité d'un script `'tenant'` devient `'instance'` (`Script.visibility`, `SCRIPT_VISIBILITIES`), `'tenant'` est désormais refusé par `validateScript`. Le backend doit lire/écrire `instance` et ne plus attendre ni émettre `tenant`.

  `esm-theme` : le champ `meta.tenantId` est supprimé du document de jetons (`EgenTokensMeta`, `buildEgenTokensDocument`) ; un `tenantId` porté par un thème déjà stocké est écarté. Le backend ne doit plus attendre ni persister `meta.tenantId`.

## 0.3.0

### Minor Changes

- 2d5ebb4: Poignée de main et négociation des capacités. `esm-agent-channel` : option `session` de `AgentChannel` ; `session.hello` envoyé à chaque ouverture, reconnexions comprises, avec la dernière session annoncée à reprendre ; le canal n'est prêt (`ready`, `open()` tenu) qu'après `session.welcome`, avant quoi `send` lève `NOT_READY` et tout message applicatif reçu est écarté ; seule l'intersection des capacités demandées et retenues est utilisable (un serveur ne peut pas imposer une capacité non demandée) ; délai maximal de réponse ; protocole incompatible refusé sans reconnexion ; battement annoncé par le serveur adopté, sans jamais descendre sous une seconde ; nouvelles API `ready`, `currentSession`, `hasCapability`, `onSession`. `esm-agent-protocol` publie les validateurs de la poignée de main (`validateSessionHello`, `validateSessionWelcome`, `PROTOCOL_VERSION`, `MIN_HEARTBEAT_MS`, `MAX_HEARTBEAT_MS`) : client et serveur valident la même forme. `esm-agent-testing` : le simulateur peut annoncer une autre version du protocole (option `protocol`).

## 0.2.0

### Minor Changes

- f279ea5: Les ordres `tool.call` signés sont désormais **liés à leur contenu** : les claims portent `tool`, `arguments` et `timeoutMs` en plus de `runId` et `actionId`, le frontend exécute le contenu signé et refuse tout ordre dont les champs en clair diffèrent des claims. `esm-agent-protocol` publie le contrat de vérification (`ToolCallClaims`, `validateToolCallJwsHeader` avec `typ` dédié et liste blanche ES256, `validateToolCallClaims`, `checkClaimsTimeWindow`, `matchSignedPayload`, `toolCallFromClaims`), trois messages de plus (`session.welcome`, `conversation.audio`, `conversation.audio_chunk`, soit 23 au total), le format des scripts (`ScriptStep`, `ScriptAction` ; `Script.steps` devient `ScriptStep[]`, sans état d'exécution) et les validateurs `validateScript`, `validateTarget` et `validateObservation` (une cible sans critère d'identification est refusée ; un paramètre `sensitive` ne peut porter ni valeur par défaut ni exemple). `esm-agent-testing` signe ses ordres selon ce contrat (destinataire `egen-agent:frontend`, en-tête `typ` dédié) et répond à `session.hello` par `session.welcome`.

## 0.1.0

### Minor Changes

- 7b19390: Phase F1 de l'intégration « agent » : contrats et squelettes. `esm-agent-protocol` publie les types de référence de `egen-agent.v1` (runs, étapes, actions, cibles, observations, journal, capacités, scripts, tutoriels), l'enveloppe des messages, les 20 messages du canal, les 34 codes d'erreur de l'annexe E et les validateurs d'exécution. `esm-agent-testing` fournit le simulateur de canal (faux serveur WebSocket scripté, ordres signés, pannes simulées), un faux navigateur et de faux connecteurs. `esm-agent-channel`, `-interaction`, `-overlay`, `-runs` et `-guide` sont des squelettes (README : responsabilité, limites, API prévue), construits dans les phases suivantes. Les paquets restent en `0.x` tant que les contrats ne sont pas stabilisés.
