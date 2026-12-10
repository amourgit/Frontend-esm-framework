# ADR-23 — Décisions ouvertes après les réformes (shell, CLI, configuration)

- **Statut** : Accepté d'office (délégation de l'équipe du 7 décembre 2026 : les recommandations sont adoptées dès lors que le pour et le contre sont consignés)
- **Date** : 2026-12-07
- **Précise** : ADR-22 (questions ouvertes), ADR-10, ADR-14 ; tickets FW-13, FW-14, FW-22, CL-01 à CL-06
- **Références** : `PLAN-REVISE-POST-REFORME.md` § 5, `ETAT-DES-LIEUX-POST-REFORME.md`

Chaque décision liste les options, leurs avantages (**Pour**) et leurs coûts (**Contre**), puis la décision retenue.

---

## D1 — Qui porte `createShell` et `declareSlot` (FW-13, FW-14) ?

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Le Core** (via CO-01) | Le shell est dans le Core : on modifie le code là où il vit, sans publier de version du framework pour chaque ajustement. Évite d'écrire dans un dépôt une API dont le seul consommateur réel est dans l'autre. | Un autre client du framework n'a pas ces API ; il doit réimplémenter l'assemblage. |
| B. Le framework, comme bibliothèque publiée (`shell-kit`) | Réutilisable par tout consommateur, un seul endroit pour la logique de composition. | Contredit la réforme (« chaque client possède son shell ») ; ressuscite un paquet de shell qu'on vient de retirer ; couple de nouveau les cycles de publication. |
| C. A + types de contrat publiés par le framework | Un autre shell peut implémenter le contrat sans copier le code ; coût faible. | Les types peuvent diverger de l'implémentation si personne ne les teste côté Core. |

**Décision : C.** `createShell` et `declareSlot` sont réalisés dans le shell du Core (CO-01). Le framework ne publie que les **types de contrat** (config, services, rendus ; FW-24 à FW-27), et le Core les vérifie par un test de conformité de type. Un shell npm `^5` reste supporté pour les API existantes seulement.

## D2 — Où vit la CLI `egen plugin` (CL-01 à CL-06) ?

| Option | Pour | Contre |
| --- | --- | --- |
| A. Tout en TypeScript dans `egen` (Core) | Un seul outil pour les développeurs ; réutilise `routes.json`, le manifeste, `check-app`. | Signature (cosign) et OCI (ORAS) y sont moins mûrs qu'en Go ; surface de chaîne d'approvisionnement plus grande ; poids dans le Core. |
| B. Tout en Go (`egen-plugin-tooling`) | Bibliothèques OCI et cosign natives, binaire statique, cohérent avec ADR-15. | Deux CLI pour le développeur ; la validation de `routes.json` serait réécrite et peut diverger de celle d'`egen`. |
| **C. Hybride** | Chaque moitié dans le langage où elle est la plus solide ; `egen` reste le point d'entrée unique. | Deux composants à versionner ensemble ; il faut un contrat clair entre eux. |

> **Révisée par l'[ADR-26](./ADR-26-outillage-plugin-autonome.md)** : le Core a rendu `egen` privé ; l'outillage des auteurs de plugins devient un binaire Go autonome.

**Décision : C.** `egen plugin new | dev | validate | generate` en TypeScript dans `egen` (Core). `egen plugin build | pack | publish | verify` délèguent au binaire Go `egen-plugin` d'`egen-plugin-tooling`. Le **schéma JSON du manifeste** (indépendant du langage) est la seule source de vérité de la validation, utilisée par les deux. Un test de contrat vérifie que `egen` et le binaire Go acceptent et refusent les mêmes manifestes.

## D3 — Que devient chaque globale restante (FW-22b) ?

Faits relevés dans le code : `spaBase` est lue à **un seul** endroit du framework (`dynamic-loading.ts`), qui concatène `spaBase + '/x'` ; le test pose `'/egen-civitas/spa'` **sans** `/` final. `getEgenSpaBase()` est une **fonction** fournie par le shell, appelée à cinq endroits et surchargée par huit fichiers de tests. `egenBase` est lu deux fois (`egen-fetch.ts`, `interpolate-string.ts`) et un `egenBase` absent lève une erreur explicite. `egenTarget` n'est lu qu'à un seul endroit (`getEgenTarget`). `egenHostBridge` est un objet de fonctions natives.

| Globale | Option retenue | Pour | Contre |
| --- | --- | --- | --- |
| `spaBase` | **Clé `paths.spaBase`**, valeur brute, défaut `/` | Un seul site à migrer ; le Core pourra la surcharger. | Ne remplace pas `getEgenSpaBase()`. |
| `getEgenSpaBase()` | **Reste une API du shell**, hors configuration | C'est une fonction, avec une valeur dérivée (un `/` final) et des usages qui la rognent (`trimTrailingSlash`). La fusionner avec `spaBase` introduirait un double slash (changement de comportement avéré par le test de `dynamic-loading`) et obligerait à réécrire huit fichiers de tests. | Reste une dépendance non découvrable par configuration ; à formaliser dans le contrat de shell (D1). |
| `egenBase` | **Clé `paths.apiBase`**, `null` par défaut | Préserve l'erreur explicite quand elle est absente (`!apiBase`). | S'écarte du document, qui donnait `/api` par défaut. |
| `egenTarget` | **Clé `platform.target`**, `web` par défaut | Reproduit exactement `getEgenTarget()` (« absente ou invalide ⇒ web »). | Aucun. |
| `egenHostBridge` | **Accesseur de capacité** `getHostBridge()` dans `esm-runtime-config`, **hors du magasin** | Le magasin gèle les valeurs en profondeur (`deepFreeze`) : y mettre l'objet du pont natif gèlerait ses fonctions et casserait le handshake. L'accesseur garde un seul module qui connaît les globales. | `esm-runtime-config` gagne une notion qui n'est pas de la configuration. |
| `installedModules` | **Hors configuration** | C'est le registre des apps : FW-01 et FW-02. | — |
| `egenCtx*` | **Hors framework** | Lus par le Core uniquement. | — |

*Sur `egenBase`* : une clé `apiBase` à `/api` par défaut masquerait une erreur de configuration que le framework signale aujourd'hui. **Décision** : `null` par défaut ; l'erreur est conservée.

*Critère d'acceptation reformulé* : aucune lecture directe d'une globale **de valeur** (`spaBase`, `egenBase`, `egenTarget`, `offlineEnabled`, `serviceWorkerEnabled`, `egenDevNoAuth`, `spaEnv`, `egenHostBridge`) hors d'`esm-runtime-config`. Les fonctions fournies par le shell (`getEgenSpaBase`) relèvent du contrat de shell.

## D4 — Version d'`esm-runtime-config` et dépendances de pair

| Option | Pour | Contre |
| --- | --- | --- |
| **A. Rester en 0.x, pair `>=0.2.0 <1.0.0`** | Aucun bump majeur forcé chez les consommateurs ; le contrat est encore partiel (8 clés, bientôt 11) et mérite de rester ajustable. | Une pair dépendance large n'empêche pas une version 0.x incompatible ; elle repose sur la discipline « additif seulement » (ADR-10). |
| B. Passer en 1.0.0 maintenant | Engagement de stabilité clair, plage `^1` naturelle. | Engage un contrat encore incomplet ; une erreur de conception coûterait une version majeure et son effet en cascade. |
| C. Dépendance ordinaire (non pair) | Pas de souci de plage. | Risque de **plusieurs copies** du magasin dans une même application : le Core configurerait une copie que les autres paquets ne verraient pas. |

**Décision : A**, avec passage en **1.0.0 à la sortie de FW-32** (export par la façade et `getFrameworkFeatures()`), quand la liste de clés de la phase 1 est complète. Option C écartée définitivement : l'unicité de l'instance est une exigence fonctionnelle.

## Conséquences

- FW-13 et FW-14 sortent du périmètre du dépôt framework ; CO-01 les absorbe.
- CL-01 à CL-06 sont répartis entre `egen` (Core) et `egen-plugin-tooling` ; un ADR de contrat entre les deux sera écrit avant CL-01.
- FW-22b ajoute trois clés (`paths.spaBase`, `paths.apiBase`, `platform.target`) et l'accesseur `getHostBridge()`.

## Signature

- [x] Validé par : l'équipe EGEN (délégation orale)  Date : 2026-12-07
