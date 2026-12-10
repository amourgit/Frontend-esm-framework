# ADR-24 — Registre de services remplaçables (FW-24)

- **Statut** : Accepté d'office (délégation de l'équipe du 7 décembre 2026 : recommandations adoptées avec leur pour et contre)
- **Date** : 2026-12-07
- **Précise** : ADR-12 (voie unique de configuration : clés, services, rendus), règle C2
- **Références** : étude technique XIV.3 bis.4 ; errata ADR-21 (trois services, plus de `tenant`) ; ADR-22 (les rendus d'interface sont au Core)

## D1 — Une implémentation de service est toujours un objet

`overrideService(token, impl | (previous) => impl)` est ambigu si le service est lui-même une fonction : faut-il l'appeler (enveloppe) ou le remplacer ?

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Un service est un objet ; une fonction passée à `overrideService` est une enveloppe** | Aucune ambiguïté, vérifiable à l'exécution ; un service peut grandir (ajouter une méthode) sans casser ses surcharges. | Un transport ne peut pas être « juste une fonction » : il faut `{ fetch }`. |
| B. Distinguer par un marqueur (`wrap(fn)`) | Autorise les services-fonctions. | API plus lourde, marqueur oublié = remplacement silencieux. |
| C. Deux fonctions (`replaceService`, `wrapService`) | Explicite. | S'écarte du contrat de l'étude (`overrideService` unique). |

**Décision : A.** Le registre refuse une implémentation qui n'est pas un objet non nul.

## D2 — Nom des droits et du fournisseur de jeton

Le code possède déjà un `AuthorizationProvider` : il fournit l'**en-tête `Authorization`** (jeton, rafraîchissement), posé par les cibles natives. L'étude, elle, appelle `authorization` le service des **droits et du super-utilisateur** (constat F-07 : rôle « System Developer »). Deux concepts, un nom.

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Service `authorization` = droits, type `AccessPolicy` ; le fournisseur de jeton garde son nom et son API** | Respecte l'étude ; aucune rupture pour les cibles natives ; le type ne collisionne pas. | Un identifiant de service (`authorization`) et un type existant (`AuthorizationProvider`) restent proches : à documenter. |
| B. Renommer le fournisseur de jeton | Lève toute confusion. | Rupture d'API publique, hors du périmètre du ticket. |
| C. Nommer le service de droits autrement (`access`) | Zéro ambiguïté. | S'écarte de l'étude, et de la liste de services déjà annoncée au Core. |

**Décision : A**, avec une note dans la documentation des deux types.

## D3 — Le fournisseur de jeton rejoint-il le registre ?

| Option | Pour | Contre |
| --- | --- | --- |
| A. Le laisser tel quel (`setAuthorizationProvider`) | Aucun risque pour le natif ; hors des trois services du ticket. | Deux mécanismes de surcharge coexistent. |
| **B. Le laisser maintenant, le fédérer dans un ticket dédié** | Garde FW-24 petit et vérifiable ; le natif est déjà couvert par des tests propres. | La dette est connue, à solder. |
| C. Le fédérer tout de suite (`http.credentials`) | Un seul mécanisme. | Élargit un ticket déjà de taille L, touche le chemin d'authentification natif. |

**Décision : B.** Ticket de suite : service `http.credentials`, `setAuthorizationProvider` devenant du sucre syntaxique.

## D4 — Les services sont lus à chaque appel

`getService(token)` est appelé à chaque usage, jamais conservé. **Pour** : une surcharge tardive (après connexion, après le démarrage) s'applique tout de suite ; les tests qui remplacent `window.fetch` restent valides (le transport par défaut résout `window.fetch` à l'appel). **Contre** : un accès à une table par appel, négligeable (résultat mis en cache jusqu'à la prochaine surcharge).

## D5 — Surcharger après le verrouillage ?

La règle C4 verrouille les **clés** statiques. Pour les services :

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Toujours permis, tracé par `listServices()`** | Le Core peut brancher un fournisseur dépendant de la session (jeton, droits) après la connexion. | Une surcharge tardive peut surprendre ; `by` et `listServices()` la rendent visible. |
| B. Verrouillé au démarrage | Comportement prévisible. | Empêche des usages légitimes (reprise après connexion) ; l'étude ne l'exige pas. |

**Décision : A.**

## D6 — Surcharge qui échoue

À la pose, une enveloppe qui lève ou ne retourne pas un objet est **refusée** (l'appelant le sait, l'état est inchangé). Lors d'une **reconstruction** après une annulation, une couche devenue invalide est **ignorée et journalisée** : un service ne doit jamais devenir indisponible à cause d'une autre surcharge.

## Périmètre de FW-24 et écarts avec l'étude

- Trois services : `session`, `authorization` (droits), `http.transport`. `tenant` n'existe plus (ADR-21).
- `overrideRenderer` n'est pas livré : les rendus d'interface sont au Core (ADR-22).
- « `configureApi` devient un alias de `configureFramework` » : `configureApi` n'existe pas encore (FW-11) ; l'alias suivra avec FW-11.
- La règle de garde `override-each-service` est couverte par `esm-api/src/services.test.ts` (remplacement, enveloppe, annulation, défaut identique, pour chaque service).

## Signature

- [x] Validé par : l'équipe EGEN (délégation orale)  Date : 2026-12-07
