---
'@egen-civitas/esm-embed-host': patch
---

Correctif — la connexion d'une app embarquée lourde (Penpot) n'est plus abattue par l'événement `load` de l'iframe. Jusqu'ici chaque `load` rappelait `hello()`, qui ferme la connexion en cours : une app dont le script d'embarquement avait déjà terminé la poignée de main (cas de toute app lourde, `load` n'arrivant que plusieurs secondes après) se croyait connectée alors que l'hôte l'avait fermée ; ses rapports de navigation (`navigation.report`) étaient rejetés en silence, l'URL du Core ne suivait plus l'app, et chaque navigation du Core rechargeait l'iframe au lieu d'envoyer un `goto`.

`HostConnection` gagne `frameLoaded()` (utilisé par `createEmbedHost` à la place de `hello()` sur `load`) : `load` n'abat jamais une connexion vivante et ne change jamais le nonce d'une poignée de main en cours (le client ne retient que le premier `hello`). Un nouveau document de l'iframe est détecté par sa propre sonde : un `probe` reçu alors que la connexion est établie ferme l'ancienne connexion et rouvre une poignée de main. `hello()` reste la poignée de main explicite (ferme et rouvre). Aucun changement de protocole ni de client : les SDK déjà embarqués (0.5 à 0.8) en profitent sans être republiés.
