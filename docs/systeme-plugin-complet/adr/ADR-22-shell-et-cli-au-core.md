# ADR-22 — Le shell, le CLI `egen` et l'UI appartiennent au Core

- **Statut** : Constaté (réforme réalisée par l'équipe) ; **conséquences sur le plan proposées, à valider**
- **Date** : 2026-12-07
- **Amende** : ADR-08 (fichier de démarrage possédé par le Core) ; exécute ADR-13 pour le styleguide ; précise FW-08, FW-13, FW-14, FW-15, FW-23, FW-26, FW-28, FW-29, FW-31, CO-01, CO-08, CL-01 à CL-06
- **Références** : commits framework `186ac9e` (retrait d'`esm-app-shell`), `35322c0` (retrait d'`egen`) et `ec863f4` (retrait d'`esm-styleguide`, version majeure 8) ; commits Core `42b388fb` (shell vendorisé) et `6d41bab0` (CLI `egen` dans le Core)

## Contexte

Le framework ne développe plus le shell applicatif ni le CLI `egen` : « chaque client possède le sien » (shell npm `esm-app-shell@^5` par défaut, ou fork maison comme le Core). `egen`, qui pilote le cycle de vie des apps **et** du shell, déménage dans `Frontend-esm-core` (`packages/tooling/egen`), qui continue de le publier sous le nom `@egen-civitas/egen`. Le shell est vendorisé dans le Core (`packages/shell/esm-app-shell`). Le design system et les composants UI (`esm-styleguide`, Storybook) quittent aussi le framework : « l'UI appartient au Core » ; la façade `esm-framework` n'exporte plus aucune UI.

## Constats

1. Le shell **définit** les globales `window` (`spaBase`, `egenBase`, `spaEnv`, `offlineEnabled`, `serviceWorkerEnabled`…) avant de lancer l'application. Les paquets du framework les **lisent**. Le pont d'environnement d'`esm-runtime-config` (FW-22a) reste donc la bonne frontière : il lit ce que n'importe quel shell pose, sans lui imposer de changement.
2. Un shell npm `^5` ne peut pas recevoir de nouvelles API de composition depuis ce dépôt : toute évolution du shell se fait côté consommateur.
3. Depuis `ee1ebfa0` (Core), **le shell et `egen` sont privés** : seul `@egen/ui-kit` est publié (sous `@egen-civitas/ui-kit`). Le dernier shell public reste `@egen-civitas/esm-app-shell@5.0.1`.
4. Le framework conserve : `esm-runtime-config`, `esm-routes`, `esm-extensions`, `esm-api`, `esm-theme`, `rspack-config`, `webpack-config`, `sdk`, le plugin ESLint interne et les paquets d'exécution partagés.

## Décision proposée (à valider)

Le framework fournit des **contrats et des briques** ; l'**assemblage** (shell, CLI, démarrage) est du ressort du consommateur.

| Ticket | Avant | Proposition |
| --- | --- | --- |
| FW-13 `createShell`, FW-14 `declareSlot` | Dans `esm-app-shell` (framework) | **Réalisés dans le shell du Core** (CO-01 les absorbe). Le framework publie les types de contrat (config, services, rendus) pour qu'un autre shell puisse les implémenter. |
| FW-23 tables de pont | Dérivées pour `rspack-config`, `egen`, shell | Le framework livre `framework-configurables.json` (déjà publié) et un test de couverture ; **la dérivation pour `egen` et le shell se fait dans le Core**. `rspack-config` reste ici. |
| FW-08 contrat de portée partagée | `rspack-config` + `egen` + shell | Partie `rspack-config` ici ; parties `egen` et shell dans le Core. |
| FW-26, FW-28, FW-29 (parties shell) | Services et rendus dans le shell | Contrats et défauts ici ; implémentation côté shell du Core. |
| CL-01 à CL-06 `egen plugin …` | Étendent le CLI `egen` du framework | À décider : sous-commandes dans `egen` (Core) **ou** binaire Go d'`egen-plugin-tooling` appelé par `egen` (hypothèse du document de structure). |
| FW-15 façade `/kernel` et `/ui` | Scinder la façade pour isoler l'UI | **Réalisé par la réforme** : la façade n'a plus d'UI. L'entrée `/kernel` n'a plus d'objet ; ticket à clore. |
| FW-28 rendus `toasts`, `modals`… | Dans `esm-styleguide` (framework) | **Sort du framework** : ces rendus sont dans l'UI du Core. Le Core les remplace directement. |
| FW-31 déprécier les composants métier | Déprécier dans le framework | **Réalisé** : retrait complet du styleguide. |
| FW-22 | Lectures dans les paquets **et** le shell | Seules les lectures des paquets du framework sont migrées ; celles du shell relèvent du Core. |

## Conséquences

- Les tests d'intégration qui exercent le shell (e2e natif, `ensure-shell-rebuild`) sont portés dans le Core (déjà fait).
- Le plan de phases doit être relu : les tickets « shell » deviennent des tickets du **Core** (hors du dépôt framework) ; l'ordre des dépendances (FW-13 avant CO-01) devient une dépendance **entre dépôts**.
- Risque : un shell npm `^5` ne bénéficiera d'aucune API de composition ; seul le pont d'environnement (globales) et les API des paquets du framework lui restent applicables.

## Questions ouvertes

1. FW-13 et FW-14 restent-ils des livrables du système de plugins (côté Core), ou sortent-ils de son périmètre ?
2. CL-01 à CL-06 : sous-commandes d'`egen` dans le Core, ou binaire Go séparé ?

## Signature

- [ ] Validé par : ______________________  Date : ____________
