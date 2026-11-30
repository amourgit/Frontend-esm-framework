# @egen-civitas/esm-agent-protocol

Types de référence du protocole **`egen-agent.v1`**, entre le navigateur et le backend d'agents. **Aucune dépendance d'exécution** : le paquet ne contient que des types.

Spécification : document d'architecture « L'agent qui agit dans l'interface » (annexe A) et document de suivi « Agent : phases et étapes du développement frontend » (phase F1), dans le dossier `docs/` du dépôt Core.

## Responsabilité

Dire, de façon unique et typée, **la forme** de ce que le navigateur et le backend s'échangent.

## Ce que ce paquet ne fait pas

- Il n'ouvre aucune connexion (c'est `esm-agent-channel`).
- Il n'agit pas sur l'écran (c'est `esm-agent-interaction`).
- Il ne valide pas encore les valeurs à l'exécution (validateurs : étape F1.3).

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

Un payload typé par type de message, par sens. `MessageType` = les **20** messages :

| Sens | Messages |
| --- | --- |
| Navigateur → backend (`ClientMessagePayloads`) | `session.hello`, `context.update`, `tools.sync`, `tools.delta`, `tool.result`, `run.control`, `run.observation`, `run.sync`, `conversation.message`, `speech.request`, `ping` |
| Backend → navigateur (`ServerMessagePayloads`) | `tool.call`, `tool.cancel`, `run.event`, `run.snapshot`, `conversation.delta`, `conversation.end`, `conversation.error`, `speech.audio`, `pong` |

`TypedEnvelope<K>` lie le `type` et son payload ; `ClientMessage`, `ServerMessage` et `AgentMessage` sont des unions discriminées par `type`. `RunControlPayload` a **un membre par commande** : `approve` et `deny` exigent un `approvalId`, `set_style` et `set_mode` exigent leur valeur.

### Codes d'erreur (étape F1.2)

`ERROR_CODES` : les **34** codes de l'annexe E, chacun avec son **origine**, son **sens**, le texte de **nouvel essai** (`retry`) et un `retryable` (`no`, `yes`, `conditional`). `ErrorCode` en est l'union. La table de l'annexe est copiée telle quelle dans `src/__fixtures__/annexe-e-codes.md` ; `error-codes.test.ts` la compare ligne à ligne.

## Tests

- `src/*.test-d.ts` : types, vérifiés par `expectTypeOf` (option `typecheck` de `vitest`).
- `src/error-codes.test.ts` : `ERROR_CODES` contre l'annexe E.

Un écart avec la documentation fait échouer `yarn test`.
