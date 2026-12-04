---
'@egen-civitas/esm-agent-channel': minor
---

Première implémentation du canal de l'intégration « agent » : `AgentChannel`, le client WebSocket de `egen-agent.v1`. Machine à états (`idle`, `connecting`, `open`, `closing`, `closed`), reconnexion automatique avec recul exponentiel et jitter (anti-boucle : le compteur de tentatives ne revient à zéro qu'après une connexion stable ; aucune reconnexion après le code 1008), battement `ping`/`pong` qui détecte une connexion morte, taille maximale de message mesurée en octets et refusée en entrée comme en sortie, enveloppes valides seulement remises aux abonnés, aucune file d'attente cachée à l'envoi. Constructeur WebSocket et hasard injectables.
