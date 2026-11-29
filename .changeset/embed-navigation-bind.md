---
'@egen-civitas/esm-embed-client': minor
'@egen-civitas/esm-embed-testing': patch
---

`egen.navigation.bind(adaptateur)` : la navigation partagée Core ↔ app, dans les deux sens, en une seule implémentation pour toutes les apps (au lieu d'une colle à refaire dans chaque app).

- app → Core : annonce de la page d'ouverture puis de chaque changement (dédoublonnée, titre borné à 300) ;
- Core → app : page demandée à l'ouverture (`initial`) puis chaque `goto`, jamais pour un chemin non interne, **sans écho** vers le Core ;
- page introuvable : un chemin que l'app ne connaît pas (`isKnown`) est délégué au Core (`navigation.notFound`) ;
- pages qui ne s'ouvrent pas par lien (`resolve`) : le Core est corrigé par un remplacement de l'entrée d'historique ;
- routeur asynchrone : la page tout juste ouverte est annoncée explicitement, jamais l'ancienne ;
- sans hôte ou sans la capacité `navigation` : ne fait rien. Retourne la fonction d'arrêt.

Testing : test de bout en bout (vrai RPC) avec le simulateur.
