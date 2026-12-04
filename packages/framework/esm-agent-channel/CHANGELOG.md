# @egen-civitas/esm-agent-channel

## 0.2.0

### Minor Changes

- d44916f: Première implémentation du canal de l'intégration « agent » : `AgentChannel`, le client WebSocket de `egen-agent.v1`. Machine à états (`idle`, `connecting`, `open`, `closing`, `closed`), reconnexion automatique avec recul exponentiel et jitter (anti-boucle : le compteur de tentatives ne revient à zéro qu'après une connexion stable ; aucune reconnexion après le code 1008), battement `ping`/`pong` qui détecte une connexion morte, taille maximale de message mesurée en octets et refusée en entrée comme en sortie, enveloppes valides seulement remises aux abonnés, aucune file d'attente cachée à l'envoi. Constructeur WebSocket et hasard injectables.

## 0.1.0

### Minor Changes

- 7b19390: Phase F1 de l'intégration « agent » : contrats et squelettes. `esm-agent-protocol` publie les types de référence de `egen-agent.v1` (runs, étapes, actions, cibles, observations, journal, capacités, scripts, tutoriels), l'enveloppe des messages, les 20 messages du canal, les 34 codes d'erreur de l'annexe E et les validateurs d'exécution. `esm-agent-testing` fournit le simulateur de canal (faux serveur WebSocket scripté, ordres signés, pannes simulées), un faux navigateur et de faux connecteurs. `esm-agent-channel`, `-interaction`, `-overlay`, `-runs` et `-guide` sont des squelettes (README : responsabilité, limites, API prévue), construits dans les phases suivantes. Les paquets restent en `0.x` tant que les contrats ne sont pas stabilisés.
