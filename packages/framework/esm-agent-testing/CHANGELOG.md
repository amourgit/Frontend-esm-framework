# @egen-civitas/esm-agent-testing

## 0.2.0

### Minor Changes

- f279ea5: Les ordres `tool.call` signés sont désormais **liés à leur contenu** : les claims portent `tool`, `arguments` et `timeoutMs` en plus de `runId` et `actionId`, le frontend exécute le contenu signé et refuse tout ordre dont les champs en clair diffèrent des claims. `esm-agent-protocol` publie le contrat de vérification (`ToolCallClaims`, `validateToolCallJwsHeader` avec `typ` dédié et liste blanche ES256, `validateToolCallClaims`, `checkClaimsTimeWindow`, `matchSignedPayload`, `toolCallFromClaims`), trois messages de plus (`session.welcome`, `conversation.audio`, `conversation.audio_chunk`, soit 23 au total), le format des scripts (`ScriptStep`, `ScriptAction` ; `Script.steps` devient `ScriptStep[]`, sans état d'exécution) et les validateurs `validateScript`, `validateTarget` et `validateObservation` (une cible sans critère d'identification est refusée ; un paramètre `sensitive` ne peut porter ni valeur par défaut ni exemple). `esm-agent-testing` signe ses ordres selon ce contrat (destinataire `egen-agent:frontend`, en-tête `typ` dédié) et répond à `session.hello` par `session.welcome`.

### Patch Changes

- Updated dependencies [f279ea5]
  - @egen-civitas/esm-agent-protocol@0.2.0

## 0.1.0

### Minor Changes

- 7b19390: Phase F1 de l'intégration « agent » : contrats et squelettes. `esm-agent-protocol` publie les types de référence de `egen-agent.v1` (runs, étapes, actions, cibles, observations, journal, capacités, scripts, tutoriels), l'enveloppe des messages, les 20 messages du canal, les 34 codes d'erreur de l'annexe E et les validateurs d'exécution. `esm-agent-testing` fournit le simulateur de canal (faux serveur WebSocket scripté, ordres signés, pannes simulées), un faux navigateur et de faux connecteurs. `esm-agent-channel`, `-interaction`, `-overlay`, `-runs` et `-guide` sont des squelettes (README : responsabilité, limites, API prévue), construits dans les phases suivantes. Les paquets restent en `0.x` tant que les contrats ne sont pas stabilisés.

### Patch Changes

- Updated dependencies [7b19390]
  - @egen-civitas/esm-agent-protocol@0.1.0
