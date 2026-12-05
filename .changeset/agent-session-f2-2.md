---
'@egen-civitas/esm-agent-channel': minor
'@egen-civitas/esm-agent-protocol': minor
'@egen-civitas/esm-agent-testing': minor
---

Poignée de main et négociation des capacités. `esm-agent-channel` : option `session` de `AgentChannel` ; `session.hello` envoyé à chaque ouverture, reconnexions comprises, avec la dernière session annoncée à reprendre ; le canal n'est prêt (`ready`, `open()` tenu) qu'après `session.welcome`, avant quoi `send` lève `NOT_READY` et tout message applicatif reçu est écarté ; seule l'intersection des capacités demandées et retenues est utilisable (un serveur ne peut pas imposer une capacité non demandée) ; délai maximal de réponse ; protocole incompatible refusé sans reconnexion ; battement annoncé par le serveur adopté, sans jamais descendre sous une seconde ; nouvelles API `ready`, `currentSession`, `hasCapability`, `onSession`. `esm-agent-protocol` publie les validateurs de la poignée de main (`validateSessionHello`, `validateSessionWelcome`, `PROTOCOL_VERSION`, `MIN_HEARTBEAT_MS`, `MAX_HEARTBEAT_MS`) : client et serveur valident la même forme. `esm-agent-testing` : le simulateur peut annoncer une autre version du protocole (option `protocol`).
