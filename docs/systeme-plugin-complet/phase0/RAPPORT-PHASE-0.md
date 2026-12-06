# Rapport de phase 0 — Assainir et décider

*6 décembre 2026 · Base : `main` des deux dépôts (ADR-20) · Statut : **porte non franchie** (voir « Porte de sortie »).*

## 1. Dépôts et commits de départ

| Dépôt | Commit analysé par le document | Commit de départ de ce travail | Écart |
| --- | --- | --- | --- |
| Frontend-esm-framework | `b03b07a` | `86eee5c` (main distant) | +11 commits (thème, publications, correctif du test `skeleton`) |
| Frontend-esm-core | `34a6d19` | `55755b11` (main distant) | +7 commits (intégration IA « F2.x », thème, dépendances) |

## 2. Constats F-01 à F-15

Relus et **confirmés exacts** sur le code actuel : **F-01** (`installedModules`), **F-07** (rôle « System Developer »), **F-09** (`getCoreExtensions`), **F-15** (`initializedApps`). Aucune des nouvelles API du document n'existe encore (`registerVisibilityPolicy`, `unregisterApp`, `RegistrySource`, `esm-runtime-config`).
**Non encore relus** : F-02 à F-06, F-08, F-10 à F-14. Ils seront vérifiés ticket par ticket (Annexe A §4, étape 1), avant toute modification.

## 3. CO-10a — Chaîne `verify`

| Dépôt | Résultat | Détail |
| --- | --- | --- |
| Framework | **Vert** | `build` 43/43, `verify` 119 tâches. Un test d'`esm-theme` dépassait 5 s sous charge ; passe seul (118/118) et déjà corrigé en amont (`b256307`). `check-naming` vert. |
| Core | **Vert** | `turbo run lint test typescript` **91/91**. `deps:egen:check`, `verify:naming`, `verify:nav`, `verify:no-carbon`, `verify:framework-peer` verts. Tests d'outils : **112/112**. |

**Écarts avec le document** : `deps:egen:check` est déjà vert (document : rouge) ; les tests d'outils sont 112 (document : 78) ; le lint du Core est vert. La dette de la phase 0 est donc plus faible que prévu : aucune remise au vert n'était nécessaire.

**Pièges d'environnement** : `corepack` bloqué (réseau) → Yarn 4.10.3 via npm ; `yarn build` requis avant `verify` ; un délai d'exécution qui coupe turbo produit des échecs au code 129 (signal) qui ne sont **pas** de vraies erreurs : relancer, le cache conserve l'avancement.

## 4. Inventaire (XIV.7) et instantané de référence

Outils ajoutés au Core : `tools/inventory.mjs`, `tools/registry-snapshot.mjs` (+ tests), référence `docs/systeme-plugin-complet/baseline/registry-snapshot.json`.

| Mesure | Document | Mesuré | Remarque |
| --- | --- | --- | --- |
| Apps / pages / extensions / modals / slots | 29 / 18 / 86 / 3 / 19 | **29 / 18 / 86 / 3 / 19** | Identique |
| Fichiers important la façade | 231 | **232** | +1 |
| Fichiers de contrats de navigation (`TOPBAR_NAV_SLOT`…) | 1 | **4** (tous dans `esm-navigation-app`) | Impact FW-06 sous-estimé, reste limité à une app |
| `restBaseUrl` | 6 fichiers, 4 apps | **8 fichiers, 6 apps** | S'ajoutent `esm-language-app`, `esm-primary-navigation-app` (FW-11) |
| `userHasAccess` / `isSuperUser` / « System Developer » | 1 fichier | 2 fichiers (dont 1 mock) | — |

Les comptes sont approximatifs (expressions régulières) ; les migrations passeront par codemod.

## 5. Essais jetables

| Essai | État | Résultat |
| --- | --- | --- |
| (a) retrait à chaud | **Exécuté** | **Concluant** (single-spa 6.0.3) : `unmount` et `unload` appelés, nom libéré, nom inconnu → erreur #25 (donc `unregisterApp` doit l'ignorer), réenregistrement possible. **Limite** : ne mesure pas les fuites DOM, CSS et écouteurs du framework (test de fuites de la phase 2). |
| (b) confinement d'un échec de chargement | **Script prêt, à exécuter chez vous** | En attente. Un « NON CONFINÉ » ajoute un confinement à FW-17. |
| (c) bundle OCI poussé puis relu (ORAS) | **Script prêt, à exécuter chez vous** | En attente. À noter : support des *referrers*. |
| (d) cosign | **Script prêt, à exécuter chez vous** | En attente. |

Les scripts (b), (c) et (d) n'ont **pas été exécutés** (pas de navigateur, Docker, ORAS ni cosign dans l'environnement de l'agent) ; seule leur syntaxe est validée. Voir `essais/README.md`.

## 6. ADR

`adr/` : ADR-01 à ADR-14 (validés), ADR-15 **Go**, ADR-16 **OPA (Rego)**, ADR-20 base `main` (décisions de l'équipe) ; **ADR-17** clés (OpenBao transit), **ADR-18** assets (volume / SeaweedFS / Ceph derrière `AssetStore`), **ADR-19** tableau de bord (Prometheus + Perses) : **proposés, à signer**. Les cases de signature sont à cocher par l'équipe.

## 7. Nouveaux dépôts

Structure proposée dans `STRUCTURE-NOUVEAUX-DEPOTS.md`. **Non créés** : en attente d'accord (organisation, noms, visibilité, droits du token).

## 8. Porte de sortie 0 → 1

| Critère (XIII.4 / XV) | État |
| --- | --- |
| Chaîne `verify` verte dans les deux dépôts | **Atteint** |
| Instantané de référence commité | **Atteint** |
| Spécifications XIII.3 points 1, 2, 7 livrées | **Atteint** (spécifications du document ; inventaire produit) |
| Essais consignés, sans résultat bloquant | **Partiel** : (a) fait ; (b), (c), (d) à exécuter |
| ADR signés | **Non atteint** : signatures en attente |
| Dépôts créés avec CI | **Non atteint** : proposition à valider |

**Recommandation** : ne pas démarrer la phase 1 avant la signature des ADR et le retour des essais (b), (c), (d). Aucun code de production n'a été écrit.

## 9. Questions ouvertes

1. Noms et organisation GitHub des trois dépôts (`egen-plugin-manager`, `egen-plugin-tooling`, `egen-plugin-infra`), visibilité (public/privé) ?
2. Le token actuel a-t-il le droit de créer des dépôts ? (Il devrait être révoqué et remplacé par un token limité.)
3. ADR-17, 18, 19 : validez-vous les propositions ?
