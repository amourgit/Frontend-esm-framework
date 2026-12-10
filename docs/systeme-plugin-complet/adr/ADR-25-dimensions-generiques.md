# ADR-25 — Dimensions génériques : conséquences sur le système de plugins

- **Statut** : Accepté d'office (délégation de l'équipe du 7 décembre 2026 : recommandations adoptées avec leur pour et contre)
- **Date** : 2026-12-10
- **Amende** : ADR-03 (axes de périmètre), l'errata ADR-21 (chaîne « instance → espace → site »), le contrat du manifeste (`scopes`) et le modèle d'autorisation (XIV.5)
- **Références** : framework `cd734e7` (paquet `esm-dimensions`, pipeline de visibilité), `docs/dimensions/ARCHITECTURE.md` et `SUIVI.md` (font foi pour le moteur)

## Contexte

L'équipe a remplacé le modèle « Espace / Site » par un **système de dimensions générique** : `Espaces`, `Sites`, `Pays`… ne sont plus des notions du code mais des **templates** créés par l'organisation (versionnés, hiérarchiques, un seul parent par version). Un **contexte actif** choisit une instance par template. Une contribution déclare `meta.dimensions` (identifiants d'**instances**, portée `self` ou `subtree`) ; une **affectation** (`{ contribution: 'module/nom', dimensions: [...], scope }`) remplace cette déclaration. Un **pipeline de visibilité neutre** (`registerVisibilityPolicy`, évaluation en ET, masquage en cas d'erreur) s'applique aux extensions, pages et modals. La visibilité **n'est pas une sécurité** : les droits réels sont côté serveur.

Ce modèle réalise FW-05 et la partie « axes » de l'ADR-03, et rend caducs CO-02 et CO-03 tels qu'écrits.

## D1 — Comment s'exprime la portée d'activation d'un plugin ?

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Une liste d'identifiants d'instances de dimensions, avec portée `self` ou `subtree`, ou « global »** | Même vocabulaire que le moteur : aucune traduction ; fonctionne pour n'importe quelle organisation (pays, régions, bâtiments…) ; le manifeste ne cite aucun nom d'axe. | Les identifiants d'instances sont des données d'administration : une instance supprimée laisse une portée orpheline (à tolérer et à signaler). |
| B. Conserver les niveaux fixes `space` et `site` dans le manifeste | Simple à lire. | Réintroduit des notions de code que la réforme vient de retirer ; ne convient qu'aux organisations qui ont exactement ces axes. |
| C. Les deux (niveaux fixes et instances) | Compatibilité avec l'étude. | Deux modèles à maintenir ; l'étude n'a pas encore été implémentée : aucune compatibilité à préserver. |

**Décision : A.** Le manifeste ne déclare que `scopes: [global, dimensions]` (le plugin peut être affecté à l'instance entière ou à des instances de dimensions). L'API du Plugin Manager porte `scope: { "global": true }` **ou** `{ "dimensions": [<idInstance>…], "reach": "subtree" | "self" }`. Une portée qui référence une instance inconnue ou désactivée **masque** la contribution (comme le moteur) et apparaît dans l'état du plugin comme « portée orpheline ».

## D2 — Comment le Plugin Manager alimente-t-il le moteur de dimensions ?

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Le Registre place `meta.dimensions` dans les routes des contributions du plugin** | C'est le mécanisme déjà prévu par l'équipe (`routes.json` : `meta.dimensions`) ; aucun code côté client ; le Registre reste la seule source du tableau de routes. | La portée est figée dans la route servie ; une affectation du moteur (couche `admin`) peut la remplacer. |
| B. Le Registre fournit une couche `assignments` consommée par `createDimensionSystem({ sources })` | Sépare clairement route et placement ; recalcul possible sans recharger les routes. | Un second canal à synchroniser ; plus de code côté Core. |
| C. Le Plugin Manager devient l'adaptateur de persistance du moteur (port `persistence`) | Une seule source pour toutes les affectations. | Couple le moteur au Plugin Manager ; l'équipe prévoit un adaptateur serveur propre au Core. |

**Décision : A** pour la phase 4. L'activation (enablement) reste décidée **uniquement** par le Plugin Manager : un plugin désactivé n'est pas dans le Registre. Le placement affiné par l'administration des dimensions ne peut jamais l'activer. Pour éviter deux écrivains sur le même placement, le port `access` du moteur (branché par le Core) **refuse** l'affectation des contributions gérées par un plugin et renvoie vers le Plugin Manager. Option B réexaminée si le recalcul sans rechargement devient nécessaire.

*« Tout le plugin »* : le moteur n'accepte que des clés `module/nom`. Le Registre **développe** une affectation de plugin en une entrée par contribution.

## D3 — Le Registre dépend-il du contexte actif ?

L'étude prévoyait `GET /registry?space&site`. Or l'utilisateur change de contexte **sans recharger** (`select('sites','lyon')` démonte et monte les contributions).

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Registre indépendant du contexte : filtré par utilisateur et droits, chaque contribution porte `meta.dimensions`** | Aucun rechargement ni nouvel appel au changement de contexte ; réponse cachable par utilisateur ; le moteur de dimensions fait le tri côté client. | Le client reçoit des contributions masquées dans le contexte courant (déjà autorisées par ses droits ; la visibilité n'est pas une sécurité) ; charge utile un peu plus grande. |
| B. Registre filtré par contexte (`?dimensions=…`) | Charge utile minimale. | Rechargement du Registre et de l'import map à chaque changement ; double filtrage (serveur et client) ; clé de cache par contexte. |

**Décision : A.** `GET /registry` ne prend aucun paramètre de contexte. Les droits (OpenFGA) filtrent côté serveur ; les dimensions filtrent côté client.

## D4 — Que devient le modèle OpenFGA ?

| Option | Pour | Contre |
| --- | --- | --- |
| A. Un type générique `dimension` avec relation `parent` (tuple par instance) | Permet des droits « par instance de dimension ». | Il faut synchroniser les tuples avec les instances (créées par l'administration) : un second système de vérité ; complexité sans besoin exprimé. |
| B. Un type par template | Fidèle aux noms. | Impossible : les templates sont des données. |
| **C. Aucune dimension dans OpenFGA en phase 4** | Le placement est de la **visibilité**, pas de la sécurité (principe de l'équipe) ; le modèle reste petit : utilisateurs, groupes, plugins, droits d'installation et d'administration. | Si l'organisation veut un jour « seuls les éditeurs de Paris peuvent utiliser le plugin X à Paris », il faudra A (ajout non destructif). |

**Décision : C.** Le modèle XIV.5 est simplifié : plus de `space` ni de `site`. Les tests A1 à A8 sont réécrits sans dimensions. L'option A reste ouverte et non destructive.

## Conséquences sur le plan

| Ticket | Effet |
| --- | --- |
| FW-05 | **Livré par l'équipe** (`registerVisibilityPolicy`, `invalidateVisibility`, `explainVisibility`) ; les noms diffèrent de l'étude (`name`, `priority`, `isVisible`), acceptés. |
| CO-02, CO-03 | **Remplacés** par l'adoption du moteur de dimensions (étapes C1 à C6 de `docs/dimensions/SUIVI.md`) : une seule politique `egen-dimensions`, plus de filtrage local. |
| CO-04, PM-09 | `GET /registry` sans paramètre de contexte, filtré par droits, `meta.dimensions` par contribution. |
| CO-05 | L'affectation d'un plugin se fait dans l'administration du plugin (portée globale ou instances), pas dans une app « espaces et sites ». |
| Manifeste (XIV.2) | `scopes` : `global` et `dimensions` ; plus de `space` ni `site`. |
| PM-02, PM-10, XIV.5 | Portée stockée comme `{ global } ou { dimensions[], reach }` ; modèle d'autorisation sans dimensions. |
| IN-05 | Modèle OpenFGA sans type `space` ni `site`. |

## Questions ouvertes

1. Portée orpheline (instance supprimée) : le Plugin Manager doit-il être notifié du cycle de vie des instances ou se contenter de les signaler à la lecture ? Recommandation : signaler à la lecture en phase 4, notifier ensuite si le besoin apparaît.

## Signature

- [x] Validé par : l'équipe EGEN (délégation orale)  Date : 2026-12-10
