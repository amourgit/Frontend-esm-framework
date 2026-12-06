# @egen-civitas/esm-agent-protocol

Types de référence du protocole **`egen-agent.v1`**, entre le navigateur et le backend d'agents. **Aucune dépendance d'exécution** : le paquet ne contient que des types.

Spécification : document d'architecture « L'agent qui agit dans l'interface » (annexe A) et document de suivi « Agent : phases et étapes du développement frontend » (phase F1), dans le dossier `docs/` du dépôt Core.

## Responsabilité

Dire, de façon unique et typée, **la forme** de ce que le navigateur et le backend s'échangent.

## Ce que ce paquet ne fait pas

- Il n'ouvre aucune connexion (c'est `esm-agent-channel`).
- Il n'agit pas sur l'écran (c'est `esm-agent-interaction`).

## API publique

| Type                                                                                                  | Rôle                                                                 |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `ExecutionMode`, `PresentationStyle`, `Plane`, `RiskClass`, `RunState`, `StepState`, `TutorialFormat` | Unions littérales                                                    |
| `Run`, `Step`                                                                                         | Un run et son plan                                                   |
| `Action`, `ActionResult`                                                                              | Une action et son résultat normalisé                                 |
| `Target`, `Observation`                                                                               | Viser un élément ; décrire ce qu'on doit observer                    |
| `JournalEvent`                                                                                        | Un événement du journal d'exécution                                  |
| `CapabilityDescriptor`                                                                                | Descripteur d'une capacité du catalogue                              |
| `Script`, `ScriptParameter`                                                                           | Procédure rejouable et ses paramètres                                |
| `Tutorial`                                                                                            | Tutoriel et ses formats                                              |
| `Envelope<T>`                                                                                         | `{ v, id, type, ts, replyTo?, payload }` : enveloppe de tout message |

### Messages du canal (étape F1.2)

Un payload typé par type de message, par sens. `MessageType` = les **23** messages :

| Sens | Messages |
| --- | --- |
| Navigateur → backend (`ClientMessagePayloads`) | `session.hello`, `context.update`, `tools.sync`, `tools.delta`, `tool.result`, `run.control`, `run.observation`, `run.sync`, `conversation.message`, `conversation.audio`, `speech.request`, `ping` |
| Backend → navigateur (`ServerMessagePayloads`) | `session.welcome`, `tool.call`, `tool.cancel`, `run.event`, `run.snapshot`, `conversation.delta`, `conversation.audio_chunk`, `conversation.end`, `conversation.error`, `speech.audio`, `pong` |

`TypedEnvelope<K>` lie le `type` et son payload ; `ClientMessage`, `ServerMessage` et `AgentMessage` sont des unions discriminées par `type`. `RunControlPayload` a **un membre par commande** : `approve` et `deny` exigent un `approvalId`, `set_style` et `set_mode` exigent leur valeur.

### Ordres signés (contrat de F2.4, décision I14)

Le module `signed-call` décrit **ce qui est signé** dans un ordre `tool.call` et **ce qui doit être contrôlé** autour de la signature (la signature elle-même est vérifiée par le canal). Le frontend **exécute le contenu signé**, jamais les champs en clair.

| Élément | Rôle |
| --- | --- |
| `ToolCallClaims` | `aud`, `sub`, `iat`, `exp`, `jti` (= `callId`), `tool`, `arguments`, `timeoutMs?`, `runId?`, `actionId?` |
| `validateToolCallJwsHeader` | algorithme de la liste blanche (`ES256` ; jamais `none` ni `HS*`) et `typ` dédié `egen-agent-call+jwt` |
| `validateToolCallClaims` | forme des claims ; durée de vie de 120 secondes au plus |
| `checkClaimsTimeWindow` | ni daté du futur, ni trop ancien, ni expiré ; dérive d'horloge de 30 secondes tolérée |
| `matchSignedPayload` | les champs en clair du message sont **identiques** aux claims, sinon refus (altération) |
| `toolCallFromClaims` | l'ordre à exécuter, tiré des claims |
| `TOOL_CALL_AUDIENCE`, `TOOL_CALL_JWT_TYPE`, `TOOL_CALL_ALGORITHMS` | constantes du contrat |

### Poignée de main (étape F2.2)

`validateSessionHello` et `validateSessionWelcome` valident les deux messages de la négociation (enveloppe, type, payload). **Client et serveur valident la même forme** : un nom de capacité (minuscules, chiffres, `.`, `_`, `-`) ou un identifiant de session mal formé est refusé des deux côtés, les capacités en double aussi. `PROTOCOL_VERSION` (1) est la version parlée ; `MIN_HEARTBEAT_MS` et `MAX_HEARTBEAT_MS` bornent le battement qu'un serveur peut annoncer (de 1 seconde à 1 heure).

### Cibles, observations et scripts (décision I10)

`validateTarget` refuse une cible **sans critère d'identification** ou avec un critère inconnu. `validateObservation` valide chaque forme d'observation. `validateScript` valide un script enregistré (`ScriptStep` : pas d'état d'exécution ; `ScriptAction` : capacité, cible, paramètres, condition) et impose : chaque `{{nom}}` renvoie à un paramètre déclaré ; **un paramètre `sensitive` ne porte ni valeur par défaut ni exemple** (un secret n'est jamais écrit dans un script).

### Codes d'erreur (étape F1.2)

`ERROR_CODES` : les **34** codes de l'annexe E, chacun avec son **origine**, son **sens**, le texte de **nouvel essai** (`retry`) et un `retryable` (`no`, `yes`, `conditional`). `ErrorCode` en est l'union. La table de l'annexe est copiée telle quelle dans `src/__fixtures__/annexe-e-codes.md` ; `error-codes.test.ts` la compare ligne à ligne.

### Validateurs d'exécution (étape F1.3)

Fonctions pures, sans dépendance. Convention de `esm-embed-protocol` : elles renvoient **`null` si la valeur est valide, sinon une phrase d'erreur précise** qui nomme le champ en cause.

| Fonction | Valide |
| --- | --- |
| `validateEnvelope` | l'enveloppe commune de tout message (un `type` inconnu est accepté) |
| `validateToolCall` | un message `tool.call` (forme seulement ; la signature relève de F2.4) |
| `validateRunEvent` | un message `run.event`, cohérent avec l'événement de journal qu'il porte |
| `validateRunControl` | un message `run.control` : une règle par commande (`approve`/`deny` exigent `approvalId`, etc.) |
| `validateScript`, `validateTarget`, `validateObservation` | un script enregistré, une cible, une observation (voir plus bas) |
| `validateCapabilityDescriptor` | un descripteur de capacité ; `parameters` est un JSON Schema de racine `type: 'object'` |

Règles communes : types, longueurs, tailles et nombres hors bornes refusés ; valeur inconnue d'une énumération fermée refusée ; clés `__proto__`, `constructor`, `prototype` refusées partout ; champs supplémentaires inoffensifs **tolérés** (l'ajout futur d'un champ ne casse aucun client).

Les bornes sont des constantes exportées (`DEFAULT_VALIDATION_LIMITS`, `MAX_DEPTH`, `MAX_NODES`, `FORBIDDEN_KEYS`) ; chaque validateur accepte un second argument `Partial<ValidationLimits>` pour les surcharger.

## Ce que ce paquet ne fait pas (suite)

- Il ne vérifie pas la signature d'un `tool.call` (F2.4).

## Fixtures de contrat (étape F1.4)

Les exemples du document d'architecture sont copiés **tels quels** dans `src/__fixtures__/` : annexe B (deux descripteurs de capacité), annexe C (extrait de journal, scénario S4), annexe D (script), annexe E (codes d'erreur), plus `plan-run-s4.ts` (plan du run, typé `Step[]`). `src/fixtures.test.ts` passe chaque fixture aux validateurs et les recoupe entre elles.

Ces fichiers ne sont **jamais retapés ni reformatés** (ils sont dans `.prettierignore`). Pour les régénérer, ou pour vérifier qu'ils correspondent encore au document :

```sh
node scripts/sync-fixtures.mjs <chemin du document d'architecture>           # régénère
node scripts/sync-fixtures.mjs <chemin du document d'architecture> --check   # échoue s'il y a un écart
```

## Tests

- `src/*.test-d.ts` : types, vérifiés par `expectTypeOf` (option `typecheck` de `vitest`).
- `src/error-codes.test.ts` : `ERROR_CODES` contre l'annexe E.
- `src/validators.test.ts`, `src/signed-call.test.ts`, `src/script-validators.test.ts` : cas valides et une mutation par branche d'erreur (couverture 100 %).
- `src/fixtures.test.ts` et `src/fixtures.test-d.ts` : les exemples du document d'architecture contre les validateurs et les types.

Un écart avec la documentation fait échouer `yarn test`.
