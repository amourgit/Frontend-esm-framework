# @egen-civitas/esm-agent-interaction

## 0.6.0

### Minor Changes

- e74a25a: Agent F3.5 : garde locale. `createLocalGuard` refuse la saisie d’un mot de passe, les zones interdites, la navigation hors application ou `javascript:`, un fichier hors stockage et un débit excessif ; règles d’application additives. `GuardRequest` gagne `submit` et `sameGesture` ; l’option d’une liste construite et le champ de fichier désigné sont désormais jugés eux aussi.

## 0.5.0

### Minor Changes

- ede9896: Agent F3.4 : observateur. `createObserver` attend la stabilité de l’écran (changements de l’arbre y compris dans les arbres d’ombre, `aria-busy`, `data-agent-busy`, animations finies, sondes de l’application) avec une borne, et détecte la reprise en main de l’utilisateur (événements de confiance) pendant une action, qu’il coupe par un `AbortSignal` ; voile de verrouillage en option. L’affichage du moteur (`data-agent-overlay`) est ignoré de la perception, des cibles et du recouvrement.

## 0.4.0

### Minor Changes

- 703a48f: Agent F3.3 : actionneurs. `createActuators` joue les gestes de l’agent comme un humain (clic, survol, focus, saisie, choix dans une liste, case, touche, défilement, glisser-déposer, fichier, attente d’une observation) sur des cibles obtenues par le résolveur, après accord de la garde locale ; événements marqués (`isEngineEvent`), résultats vérifiés. Le résolveur accepte un périmètre imposé et sait dire si un texte est présent ; la perception sait si une fenêtre est ouverte.

## 0.3.0

### Minor Changes

- 02a2418: Agent F3.2 : résolution des cibles. `createTargetResolver` transforme un descripteur `Target` en un élément unique (`declaredId`, `ref`, `role`+`name`, `label`, `text`, `within`, `nth`, `appId`, `frameId`, `route`) ou en erreur explicite (`AMBIGUOUS_TARGET` avec candidats, `TARGET_NOT_FOUND`, `NOT_INTERACTABLE` avec raison, `STALE_REF`). La perception expose `inspect`, `lastSnapshotId` et `refFor`.

## 0.2.0

### Minor Changes

- dd724bf: Agent F3.1 : perception `ui.describe`. Le protocole publie les types de l’instantané (`UiSnapshot`, `UiElement`…) ; le moteur d’interaction lit la page (éléments interactifs et repères, nom accessible ARIA, valeurs sensibles masquées, plafonds) et retrouve un élément par `ref` ou répond `STALE_REF`.

### Patch Changes

- Updated dependencies [dd724bf]
  - @egen-civitas/esm-agent-protocol@1.2.0

## 0.1.0

### Minor Changes

- 7b19390: Phase F1 de l'intégration « agent » : contrats et squelettes. `esm-agent-protocol` publie les types de référence de `egen-agent.v1` (runs, étapes, actions, cibles, observations, journal, capacités, scripts, tutoriels), l'enveloppe des messages, les 20 messages du canal, les 34 codes d'erreur de l'annexe E et les validateurs d'exécution. `esm-agent-testing` fournit le simulateur de canal (faux serveur WebSocket scripté, ordres signés, pannes simulées), un faux navigateur et de faux connecteurs. `esm-agent-channel`, `-interaction`, `-overlay`, `-runs` et `-guide` sont des squelettes (README : responsabilité, limites, API prévue), construits dans les phases suivantes. Les paquets restent en `0.x` tant que les contrats ne sont pas stabilisés.
