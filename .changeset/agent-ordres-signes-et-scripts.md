---
'@egen-civitas/esm-agent-protocol': minor
'@egen-civitas/esm-agent-testing': minor
---

Les ordres `tool.call` signés sont désormais **liés à leur contenu** : les claims portent `tool`, `arguments` et `timeoutMs` en plus de `runId` et `actionId`, le frontend exécute le contenu signé et refuse tout ordre dont les champs en clair diffèrent des claims. `esm-agent-protocol` publie le contrat de vérification (`ToolCallClaims`, `validateToolCallJwsHeader` avec `typ` dédié et liste blanche ES256, `validateToolCallClaims`, `checkClaimsTimeWindow`, `matchSignedPayload`, `toolCallFromClaims`), trois messages de plus (`session.welcome`, `conversation.audio`, `conversation.audio_chunk`, soit 23 au total), le format des scripts (`ScriptStep`, `ScriptAction` ; `Script.steps` devient `ScriptStep[]`, sans état d'exécution) et les validateurs `validateScript`, `validateTarget` et `validateObservation` (une cible sans critère d'identification est refusée ; un paramètre `sensitive` ne peut porter ni valeur par défaut ni exemple). `esm-agent-testing` signe ses ordres selon ce contrat (destinataire `egen-agent:frontend`, en-tête `typ` dédié) et répond à `session.hello` par `session.welcome`.
