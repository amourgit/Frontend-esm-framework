# Architecture — système de matching (`@egen-civitas/esm-matching`)

## 1. Ce que fait le système

Une application fournit des **configurations** (les « matchers »). On leur présente **une donnée**. Le moteur vérifie la
donnée contre toutes les configurations, publie sa **progression en temps réel**, rend un **résultat détaillé**, puis
exécute les **actions** prévues.

Le moteur ne contient aucun vocabulaire métier et n'affiche rien : l'interface appartient à l'application.

## 2. Vocabulaire

| Mot | Définition |
| --- | --- |
| Donnée (`input`) | La valeur à vérifier : texte, nombre, objet, liste… |
| Règle (`rule`) | Un test sur un champ : champ + type de donnée + opérateur + paramètres. |
| Groupe (`group`) | Des règles ou d'autres groupes, combinés par un mode : `all` (ET), `any` (OU), `none` (aucun), `atLeast`, `exactly`. |
| Matcher | Une configuration complète : un identifiant, une catégorie, une priorité, un arbre de règles, des actions. |
| Catégorie | Un ensemble de matchers, avec sa stratégie : `all` (tous) ou `first-match` (le premier qui réussit). |
| Résultat (`outcome`) | `matched` (correspond), `mismatched` (ne correspond pas), `error` (impossible à dire), `skipped` (non évalué). |
| Action | Ce qu'on fait selon le résultat : `store`, `navigate`, `toast`, `notify`, `emit`, ou une action de l'application. |
| Port | La fonction qui réalise réellement un effet (naviguer, afficher un toast). L'application peut la remplacer. |
| Run | Une exécution : elle a un état observable, un résultat, et peut être annulée. |

## 3. Qui fait quoi, dans quel ordre

```
Application                    Moteur                                          Ports
-----------                    ------                                          -----
createMatchingEngine() ──────► enregistre types, opérateurs, actions, limites
register(matchers) ──────────► 1. COMPILE : valide tout, copie, gèle (erreur immédiate si invalide)
run(donnée) ─────────────────► 2. COPIE et gèle la donnée
        ◄── run (abonnement)   3. ÉVALUE : catégories → matchers → groupes → règles
        ◄── événements         4. CALCULE les résultats (règle → groupe → matcher → catégorie → run)
                               5. AGIT : actions, dans l'ordre du plan ─────────► store / navigate / toast…
        ◄── result (promesse)  6. TERMINE
```

Règle (`rule`), étapes exactes : porte `when` → lecture du champ → valeur absente ? (`onMissing`) → type (`onInvalid`) →
normalisation → références `$ref` / `$context` → opérateur → inversion `negate`.

## 4. Ordre d'exécution

- Catégories : `priority` décroissante, puis ordre de déclaration.
- Matchers d'une catégorie, et enfants d'un groupe : même règle.
- `execution: 'sequential'` (défaut) ou `'parallel'`. `first-match` est toujours séquentiel.
- `shortCircuit` (défaut : vrai) : un groupe s'arrête dès que son résultat est certain ; le reste est `skipped`.
- Actions : `actionTiming: 'after-run'` (défaut) les exécute après toute l'évaluation, dans l'ordre : enfants avant parent,
  puis catégorie, puis run. `'immediate'` les exécute dès que le nœud est résolu.

## 5. Logique avec erreurs (« fail-closed » : dans le doute, jamais de correspondance)

| Mode | `matched` | `mismatched` | sinon |
| --- | --- | --- | --- |
| `all` | tous réussissent | au moins un échoue | `error` |
| `any` | au moins un réussit | tous échouent | `error` |
| `none` | tous échouent | au moins un réussit | `error` |
| `atLeast n` | n réussites ou plus | n devient impossible | `error` |
| `exactly n` | exactement n, sans erreur | plus de n, ou n impossible | `error` |

- `negate` n'inverse jamais un `error`, ni la décision prise pour une valeur absente ou de mauvais type.
- Valeur absente et mauvais type donnent `error` par défaut (réglable : `onMissing`, `onInvalid`).
- Un enfant `skipped` est ignoré ; un groupe dont tous les enfants sont ignorés est `skipped`.
- `first-match` : une erreur arrête la catégorie (réglable : `onError: 'continue'`).
- Run annulé ou hors délai : résultat `error`, aucune action différée n'est exécutée.

## 6. Sécurité

| Risque | Protection |
| --- | --- |
| Code injecté par une configuration venue d'un serveur | Configuration = données pures ; aucun `eval` ; le code (opérateurs, actions) est enregistré par l'application |
| Faute de frappe silencieuse (`onMissmatch`) | Toute clé inconnue est refusée à l'enregistrement |
| Pollution de prototype | `__proto__`, `prototype`, `constructor` interdits ; seules les propriétés propres sont lues |
| Donnée modifiée pendant le run | Copie gelée |
| Regex qui bloque le navigateur (ReDoS) | Longueur du motif et du texte bornée, constructions dangereuses refusées (heuristique, pas une preuve) |
| Redirection vers un site tiers | Chemins internes seulement, sauf origines listées dans `allowedOrigins` |
| Écrasement d'un store de la plateforme | L'action `store` écrit uniquement dans `egen-matching:<nom>` |
| Action non voulue | `allowedActions`, fonction `authorize`, mode `dryRun` |
| Fuite de la donnée | Les événements et l'état de progression ne contiennent jamais la donnée |
| Exécution sans fin | Délais par règle et par run, limites de profondeur, de nœuds et de matchers |

**Limite importante** : ce moteur s'exécute dans le navigateur. Il sert au comportement de l'interface ; il ne remplace
jamais un contrôle d'accès côté serveur.

## Mode immédiat : `engine.test(donnée)`

Pour filtrer une liste pendant un rendu. Même décision que `run` (module `evaluate` partagé), mais : réponse directe,
aucune action, aucun événement, aucun délai, donnée non copiée. Un opérateur asynchrone provoque une erreur.

| Besoin | Méthode |
| --- | --- |
| Filtrer, afficher ou masquer tout de suite | `test` |
| Suivre la progression, attendre un serveur, déclencher des actions | `run` / `match` |

## 7. Modules

`types` (contrats) · `input` (copie, chemins) · `data-types` · `operators` · `regex` · `compile` (validation) ·
`actions` (+ politique) · `evaluate` (décision partagée) · `run` (exécution) · `test-sync` (mode immédiat) · `engine` (registre) · `builders` (aide à l'écriture) · `ports`
(branchement au framework) · `hooks` (React).

## 8. Exemple de bout en bout

Voir `packages/framework/esm-matching/README.md`.
