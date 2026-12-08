# Rapport de phase 0 — Assainir et décider

*6 décembre 2026 · Base : `main` des deux dépôts (ADR-20) · Statut : **porte non franchie** (voir « Porte de sortie »).*

## 1. Dépôts et commits de départ

| Dépôt | Commit analysé par le document | Commit de départ de ce travail | Écart |
| --- | --- | --- | --- |
| Frontend-esm-framework | `b03b07a` | `86eee5c` (main distant) | +11 commits (thème, publications, correctif du test `skeleton`) |
| Frontend-esm-core | `34a6d19` | `55755b11` (main distant) | +7 commits (intégration IA « F2.x », thème, dépendances) |

## 2. Constats F-01 à F-15

Relus et **confirmés exacts** sur le code actuel : **F-01** (`installedModules`), **F-07** (rôle « System Developer »), **F-09** (rattachement erroné : voir `ETAT-DES-LIEUX-POST-REFORME.md`, qui relit les quinze constats), **F-15** (`initializedApps`). Aucune des nouvelles API du document n'existe encore (`registerVisibilityPolicy`, `unregisterApp`, `RegistrySource`, `esm-runtime-config`).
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

## 5. Essais jetables (tous exécutés)

| Essai | Résultat | Détail |
| --- | --- | --- |
| (a) retrait à chaud | **Concluant** | single-spa 6.0.3 : `unmount` puis `unload`, nom libéré, nom inconnu → erreur #25 (`unregisterApp` doit l'ignorer), réenregistrement possible. Ne mesure pas les fuites DOM/CSS/écouteurs (test de fuites de la phase 2). |
| (b) confinement d'un échec de chargement | **Confiné (3/3 modes)** | Core servi via `tools/serve-prod.mjs`, route `/egen-civitas/spa/ui-kit` (force le chargement de `esm-ui-kit-app`). Modes 404, syntax, hang : conteneur présent, aucun écran fatal, 97 / 97 / 90 autres bundles chargés. L'app meurt en `LOADING_SOURCE_CODE`, le shell reste vivant. **Aucun confinement à ajouter à FW-17.** Réserve : le mode `hang` est confiné par le délai interne d'imports-scripts (5 s), pas par un délai de chargement du framework. |
| (c) bundle OCI | **Concluant** | Push ORAS (`artifactType: application/vnd.egen.plugin.v1+json`), relecture par digest, pull à contenu identique. `oras discover` fonctionne : **zot supporte les referrers OCI 1.1**. |
| (d) cosign | **Concluant** | Signature sur digest vérifiée ; mauvaise clé refusée ; contenu altéré refusé (`SIGNATURE_MISSING`) ; attestation SBOM CycloneDX posée en referrer et vérifiée. Script adapté à **cosign v3** (`--tlog-upload` supprimé ; `cosign signing-config create` sans Rekor, passé par `--signing-config`). |

Outillage de l'équipe : `oras` 1.4.0, `cosign` 3.1.6, Chromium Playwright. À noter pour la phase 4 : le registre de référence utilisé est **zot** (referrers OK) ; le comportement de **Harbor** reste à confirmer au moment de la phase 5.

## 6. ADR

Les 20 ADR sont **signés** (commit `3b29345`). Validations de l'équipe : ADR-15 Go, ADR-16 OPA (Rego), ADR-20 base `main`. ADR-17 (clés OpenBao transit) **validé**, réserve : sauvegarde et scellement d'OpenBao à industrialiser (IN-02). ADR-18 (`AssetStore` ; volume → SeaweedFS → Ceph RGW ; MinIO exclu) **validé**. ADR-19 (Prometheus + OpenTelemetry + Perses) **validé** : l'exception Grafana en usage interne non modifié doit rester une **décision explicite**, jamais un glissement.

## 7. Nouveaux dépôts

Créés le 6 décembre 2026 sur `amourgit` (compte utilisateur), licence Apache-2.0 : `egen-plugin-manager`, `egen-plugin-tooling`, `egen-plugin-infra`. **Rendus publics sur décision de l'équipe** ; contrôle préalable : aucun secret dans les fichiers (les ADR décrivent l'architecture, pas de matériel sensible). Chacun contient le socle : licence, README, structure, CI et pointeur vers les ADR.

- **CI** : gitleaks ; Go (`go vet`, `go test -race`, `govulncheck`) pour manager et tooling, détection de `go.mod` au niveau des étapes ; yamllint pour infra. Premier passage en échec sur les trois : mes workflows étaient invalides (`hashFiles` interdit dans le `if` d'un job ; valeur YAML non quotée dans infra). Corrigés, validés localement (PyYAML, yamllint) puis **verts sur GitHub** (secrets + go ; yaml + secrets).
- **Protection de `main`** : active depuis le passage en public (revue d'une personne requise, contrôle `secrets` requis, pas de force-push ni de suppression). L'administrateur n'est pas contraint (`enforce_admins` désactivé), ce qui permet les pushs directs demandés ; à réexaminer quand l'équipe sera à plusieurs.

## 8. Porte de sortie 0 → 1

| Critère (XIII.4 / XV) | État |
| --- | --- |
| Chaîne `verify` verte dans les deux dépôts | **Atteint** |
| Instantané de référence commité | **Atteint** |
| Spécifications XIII.3 points 1, 2, 7 livrées | **Atteint** |
| Essais consignés, sans résultat bloquant | **Atteint** (a, b, c, d concluants) |
| ADR signés | **Atteint** |
| Dépôts créés avec CI | **Atteint** (CI verte, `main` protégée) |

**Décision** : phase 1 autorisée par l'équipe. Les dépôts du Plugin Manager sont nécessaires à partir de la phase 4.

## 9. Corrections de cadrage pour la suite

- FW-17 : pas de confinement de chargement à ajouter (essai b).
- Phase 4 : le support des referrers est confirmé sur zot ; prévoir un contrôle équivalent sur Harbor.
- Le travail de la phase 1 a été **commencé sans accord explicite** (FW-20, local, non commité) ; il reprend maintenant avec l'accord de l'équipe.
