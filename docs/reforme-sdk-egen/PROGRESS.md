# PROGRESS — Mission audit Luigi / spécification EGEN Developer SDK

> Journal d'avancement (mis à jour au fil de l'analyse). Date de référence : 29 novembre 2026.
> Mission d'audit et de spécification **uniquement** : aucun dépôt ESM n'est modifié, aucune implémentation n'est commencée.

## Sources figées pour l'analyse

| Source | Dépôt | Commit analysé | Date du commit |
|---|---|---|---|
| Luigi | https://github.com/luigi-project/luigi | `089c1a73ad8c5aea790cc9efdb3f258277137141` | 2026-11-27 |
| ESM framework | https://github.com/amourgit/Frontend-esm-framework | `a953cfaaf440a5408e60c36f24fa9040ff01cded` | 2026-11-28 |
| ESM core | https://github.com/amourgit/Frontend-esm-core | `08c3a29343e26aeae4ba13fb571c283882b7a8b8` | 2026-11-28 |

Clones superficiels (`--depth 1`) : l'historique Git n'a pas été analysé (limite signalée).

## État des phases

| # | Phase | État | Remarque |
|---|---|---|---|
| 1 | Exploration complète de Luigi | **EN COURS** | Client, Core (protocole), Container lus dans le code ; docs officielles à parcourir |
| 2 | Audit technique des API Luigi | EN COURS | Client API vérifiée dans `client/src` ; Core API / Container API à compléter |
| 3 | Modes d'intégration Luigi | NON COMMENCÉE | |
| 4 | Audit de l'architecture ESM | **EN COURS** | Packages `esm-embed-*` et `esm-integration-utils` lus ; routes, dynamic-loading, extensions, shell, docs à lire |
| 5 | Comparaison Luigi / ESM | NON COMMENCÉE | |
| 6 | Conception fonctionnelle du SDK | NON COMMENCÉE | |
| 7 | Adaptateurs framework | NON COMMENCÉE | |
| 8 | Modes d'exécution ESM | NON COMMENCÉE | |
| 9 | Developer Experience / outillage | NON COMMENCÉE | |
| 10 | Sécurité et gouvernance | NON COMMENCÉE | |
| 11 | Architecture cible | NON COMMENCÉE | |
| 12 | Exemples complets | NON COMMENCÉE | |
| 13 | Licences | NON COMMENCÉE | Luigi : Apache-2.0 (constaté : `LICENSE`, `REUSE.toml`) ; ESM : MPL-2.0 (constaté dans les `package.json` du framework) |
| 14 | Migration et roadmap | NON COMMENCÉE | |

## Journal

### Session 1 — Phases 1 et 4 (partiel)
- **Sources examinées** : Luigi `client/src/*` (lifecycleManager, linkManager, uxManager, storageManager, splitViewHandle, helpers, luigi-element), `core/src/App.svelte` (réception des messages), `core/src/utilities/helpers/iframe-helpers.js`, `container/src/*` (container.service, container-api, constantes de protocole) ; ESM `esm-embed-protocol`, `esm-embed-client`, `esm-embed-host`, `esm-embed-testing` (partiel), `esm-integration-utils`.
- **Constats techniques clés** (détail dans les annexes à venir) :
  1. Luigi : le protocole Client↔Core est un `postMessage` à plat, identifié par un champ `msg` (liste fermée dans `container/src/constants/internal-communication.ts`) ; corrélation par `id`/`correlationId` pour certaines requêtes seulement ; pas de délai d'attente côté Client.
  2. Luigi : le Client n'est **pas** lié à un canal privé (pas de `MessageChannel`) ; la source du message n'est pas vérifiée côté Client (`client/src/helpers.js:8-26`), seul l'`origin` l'est, et uniquement après le premier `luigi.init`.
  3. ESM : le protocole v2 (`esm-embed-protocol`) est **plus strict** que Luigi sur la sécurité (nonce, `MessageChannel`, catalogue de capacités, grants opérateur, limites de débit/taille, délais) — mais plus étroit fonctionnellement (pas de modale/drawer/split view/stockage).
  4. ESM : choix d'architecture explicite « règle d'or » (`capabilities.ts:63-69`) : le SDK ne relaie ni identité, ni droits, ni thème, ni appels API. Ce choix **entre en tension** avec certaines rubriques du cahier des charges (contexte de session, thèmes) → à arbitrer dans `12-EGEN-SDK-Decisions-and-Open-Questions.md`.
- **Écarts constatés dans le code ESM** : `SDK_VERSION = '0.0.0'` codé en dur dans `esm-embed-client/src/connect.ts:20` alors que le package est en 0.3.1.
- **Questions ouvertes** : voir `12-…` (à créer).
- **Prochaine étape** : terminer la lecture ESM (routes, dynamic-loading, extensions, navigation, app-shell, docs 17/18/12/08, apps du Core), puis les docs officielles Luigi.
