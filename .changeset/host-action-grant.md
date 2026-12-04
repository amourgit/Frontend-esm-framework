---
'@egen-civitas/esm-embed-host': patch
---

Sécurité : le bouton `action` d'une notification est refusé (`DENIED`) si l'app n'a pas le droit `events.publish` sur son sujet. Auparavant seule la forme du sujet était validée : une app pouvait faire publier au Shell un sujet hors de ses droits.
