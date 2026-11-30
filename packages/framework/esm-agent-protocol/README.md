# @egen-civitas/esm-agent-protocol

Types de référence du protocole **`egen-agent.v1`**, entre le navigateur et le backend d'agents. **Aucune dépendance d'exécution** : le paquet ne contient que des types.

Spécification : document d'architecture « L'agent qui agit dans l'interface » (annexe A) et document de suivi « Agent : phases et étapes du développement frontend » (phase F1), dans le dossier `docs/` du dépôt Core.

## Responsabilité

Dire, de façon unique et typée, **la forme** de ce que le navigateur et le backend s'échangent.

## Ce que ce paquet ne fait pas

- Il n'ouvre aucune connexion (c'est `esm-agent-channel`).
- Il n'agit pas sur l'écran (c'est `esm-agent-interaction`).
- Il ne valide pas encore les valeurs à l'exécution (validateurs : étape F1.3).

## API publique (étape F1.1)

| Type | Rôle |
| --- | --- |
| `ExecutionMode`, `PresentationStyle`, `Plane`, `RiskClass`, `RunState`, `StepState`, `TutorialFormat` | Unions littérales |
| `Run`, `Step` | Un run et son plan |
| `Action`, `ActionResult` | Une action et son résultat normalisé |
| `Target`, `Observation` | Viser un élément ; décrire ce qu'on doit observer |
| `JournalEvent` | Un événement du journal d'exécution |
| `CapabilityDescriptor` | Descripteur d'une capacité du catalogue |
| `Script`, `ScriptParameter` | Procédure rejouable et ses paramètres |
| `Tutorial` | Tutoriel et ses formats |
| `Envelope<T>` | `{ v, id, type, ts, replyTo?, payload }` : enveloppe de tout message |

## Tests de types

Les types sont vérifiés par `expectTypeOf` dans `src/*.test-d.ts`, exécutés par `vitest` (option `typecheck`). Un écart avec l'annexe A fait échouer `yarn test`.
