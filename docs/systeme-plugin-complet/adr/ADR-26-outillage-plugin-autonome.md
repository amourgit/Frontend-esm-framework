# ADR-26 — L'outillage des auteurs de plugins est un binaire Go autonome

- **Statut** : Accepté d'office (délégation de l'équipe du 7 décembre 2026 : recommandations adoptées avec leur pour et contre)
- **Date** : 2026-12-10
- **Révise** : ADR-23, décision D2 (« `egen plugin` hybride ») ; précise ADR-15, ADR-22
- **Références** : Core `ee1ebfa0` (« Shell et egen privés ; seul ui-kit est publié ») ; tickets CL-01 à CL-08

## Contexte

La décision D2 de l'ADR-23 répartissait la CLI entre `egen` (TypeScript, Core : `new`, `dev`, `validate`, `generate`) et un binaire Go (`build`, `pack`, `publish`, `verify`). Depuis, le Core a rendu **`egen` et le shell privés** : le dernier `@egen-civitas/egen` publié (3.4.0) date de l'ère framework, et seul `@egen/ui-kit` est publié (sous `@egen-civitas/ui-kit`). Un auteur de plugin **extérieur au dépôt du Core** ne peut donc plus installer `egen` ; l'hypothèse de D2 (« `egen` est le point d'entrée unique de tous les développeurs ») ne tient plus.

## Décision : où vivent les commandes de plugin ?

| Option | Pour | Contre |
| --- | --- | --- |
| A. Garder le découpage hybride (D2) | Réutilise `check-app`, le manifeste et `routes.json` d'`egen`. | `new`, `dev`, `validate` et `generate` deviennent **inaccessibles** à un auteur externe, car `egen` est privé ; deux outils pour le même développeur. |
| **B. Un binaire Go public `egen-plugin`, autonome, qui porte tout (`new`, `dev`, `validate`, `generate`, `build`, `pack`, `publish`, `verify`, `conformance`)** | Un seul outil public ; binaire statique : un auteur de backend en Go ou en Python n'a pas besoin de Node pour valider et publier ; cohérent avec ADR-15 et ADR-16 (OCI, cosign, OPA natifs) ; aucune dépendance au dépôt privé. | Duplique la lecture de `routes.json` et la validation d'`egen check-app` (risque de divergence). |
| C. Extraire de `egen` un paquet TypeScript public `@egen-civitas/egen-plugin` | Réutilisation directe du code TypeScript. | Republie une partie de ce que l'équipe vient de rendre privé ; OCI et signature moins mûrs en TypeScript ; deux langages à maintenir. |

**Décision : B.** Le risque de divergence du contre est traité par construction :
- le **schéma JSON du manifeste** et celui de `routes.json` sont la seule source de vérité (publiés dans `egen-plugin-tooling/schemas/`), utilisés par `egen-plugin` **et** par l'outil interne du Core ;
- un **test de contrat** (`conformance/`) fait valider les mêmes jeux de manifestes valides et invalides par `egen-plugin` et par `egen check-app`, et échoue en cas de désaccord ;
- `egen-plugin dev` n'embarque pas le Core : il se branche sur une **instance de développement** (API du Registre) et sert le bundle du plugin en cours ; `egen-plugin build` appelle la construction du plugin lui-même, avec `@egen-civitas/rspack-config` (public).

## Conséquences

- CL-01 à CL-08 sont **tous** dans `egen-plugin-tooling` (Go). Plus aucune sous-commande `egen plugin` dans le Core.
- Le Core garde `egen` pour ses propres applications ; il n'a pas à publier d'outil de plugin.
- La décision D2 de l'ADR-23 est remplacée par celle-ci ; le reste de l'ADR-23 est inchangé.
- Risque résiduel : si le Core republie `egen` un jour, il faudra vérifier que le test de contrat couvre toujours les deux outils.

## Signature

- [x] Validé par : l'équipe EGEN (délégation orale)  Date : 2026-12-10
