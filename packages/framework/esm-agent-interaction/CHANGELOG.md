# @egen-civitas/esm-agent-interaction

## 0.2.0

### Minor Changes

- dd724bf: Agent F3.1 : perception `ui.describe`. Le protocole publie les types de l’instantané (`UiSnapshot`, `UiElement`…) ; le moteur d’interaction lit la page (éléments interactifs et repères, nom accessible ARIA, valeurs sensibles masquées, plafonds) et retrouve un élément par `ref` ou répond `STALE_REF`.

### Patch Changes

- Updated dependencies [dd724bf]
  - @egen-civitas/esm-agent-protocol@1.2.0

## 0.1.0

### Minor Changes

- 7b19390: Phase F1 de l'intégration « agent » : contrats et squelettes. `esm-agent-protocol` publie les types de référence de `egen-agent.v1` (runs, étapes, actions, cibles, observations, journal, capacités, scripts, tutoriels), l'enveloppe des messages, les 20 messages du canal, les 34 codes d'erreur de l'annexe E et les validateurs d'exécution. `esm-agent-testing` fournit le simulateur de canal (faux serveur WebSocket scripté, ordres signés, pannes simulées), un faux navigateur et de faux connecteurs. `esm-agent-channel`, `-interaction`, `-overlay`, `-runs` et `-guide` sont des squelettes (README : responsabilité, limites, API prévue), construits dans les phases suivantes. Les paquets restent en `0.x` tant que les contrats ne sont pas stabilisés.
