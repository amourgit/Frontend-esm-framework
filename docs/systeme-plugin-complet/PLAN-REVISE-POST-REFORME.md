# Plan révisé après les réformes (tenant, shell et CLI au Core, UI au Core)

*Statut : **proposition** à valider. Elle reprend les tickets de l'étude technique (partie XIV) et indique pour chacun ce qui change. Les faits sur lesquels elle s'appuie sont dans `ETAT-DES-LIEUX-POST-REFORME.md`. Les points qui demandent ta décision sont regroupés au § 5.*

## 1. Principe

Le framework fournit des **contrats et des briques d'exécution**. L'**assemblage** (shell, démarrage, mise en page, CLI, interface) est du ressort du Core, ou de tout autre consommateur. Conséquence : un ticket qui modifie le shell, le CLI ou l'UI sort du dépôt framework ; la dépendance entre « contrat dans le framework » et « mise en œuvre dans le Core » devient une dépendance **entre dépôts**.

## 2. Tickets du framework (FW)

| Ticket | Statut après réforme | Dépôt | Remarque |
| --- | --- | --- | --- |
| FW-01 `RegistrySource` | Inchangé | Framework | La source par défaut reproduit la lecture actuelle, qui se trouve dans le shell (`run.ts`, Core). |
| FW-02 `registerAppDynamic`, `unregisterApp` | Inchangé | Framework | Constat F-01 confirmé. |
| FW-03, FW-04 | Inchangé | Framework | Toujours à faire. La clé stable `<module>/<nom>` d'FW-04 est celle des affectations du moteur de dimensions. |
| **FW-05** pipeline de visibilité | **Livré par l'équipe** (`cd734e7`) | Framework | `registerVisibilityPolicy`, `invalidateVisibility`, `explainVisibility`, appliqué aux extensions, pages et modals. Noms différents de l'étude (`name`, `priority`, `isVisible`), acceptés (ADR-25). |
| FW-06 contrats de navigation hors du framework | Inchangé | Framework | `TOPBAR_NAV_SLOT` est toujours dans `esm-extensions` (F-08). |
| FW-07 `annotations` | Inchangé | Framework | |
| FW-08 contrat de portée partagée | **À scinder** | Framework + Core | Partie `rspack-config` ici ; parties `egen` et shell dans le Core. |
| FW-09, FW-10 | Inchangé | Framework | |
| FW-11 `configureApi` | Modifié | Framework | Sans `tenantHeader` (ADR-21). |
| FW-12 `createPluginApi` | Inchangé | Framework | Contexte actif : espace et site. |
| FW-13 `createShell` | **Sort du framework** | Core | Absorbé par CO-01. Le framework ne publie que les types de contrat. Sans `tenantResolver`. |
| FW-14 `layout` déclaré par le Core | **Sort du framework** | Core | Le shell est dans le Core. |
| FW-15 scission de la façade | **Réalisé** | — | La façade n'a plus d'UI (`ec863f4`). À clore. |
| FW-16 `shutdownApp`, FW-17, FW-18, FW-19 | Inchangé | Framework | FW-18 notifie le service worker, qui est dans le shell : prévoir un contrat. FW-19 corrige F-15. |
| **FW-20** `esm-runtime-config` | **Livré** (0.2.0) | Framework | |
| **FW-21** liste publiée, règle de lint | **Livré** | Framework | |
| **FW-22** globales | **Livré dans le framework** (22a publié en 0.3.0, 22b) | Framework | Sept clés et l'accesseur du pont natif (ADR-23, D3), règle de lint `no-direct-globals`. `getEgenSpaBase()` reste une API du shell. Lectures du shell : Core. |
| FW-23 tables de pont dérivées | **À scinder** | Framework + Core | `rspack-config` ici ; `egen` et shell : le Core consomme `framework-configurables.json`, déjà publié. |
| **FW-24** services | **Livré** (ADR-24) | Framework | `session`, `authorization` (droits) et `http.transport`, comportement par défaut inchangé. Pas de `tenant`. Reste à faire : alias `configureApi` (avec FW-11) et fédération du fournisseur de jeton (`http.credentials`). |
| FW-25 service `storage` | Inchangé | Framework | Retirer `esm-tenant` de la liste des usages. |
| FW-26 services `theme`, `i18n.loader`, `config.store` | Inchangé | Framework | Parties shell : Core. |
| FW-27 services `errors`, `telemetry`, `navigation` | Inchangé | Framework | |
| FW-28 rendus `toasts`, `modals`… | **Sort du framework** | Core | L'UI est dans le Core. |
| FW-29 service `layout`, conteneurs | **Sort du framework** | Core | Shell et UI sont dans le Core. |
| FW-30 `esm-data-api` hors de la façade | **À faire** | Framework | La façade l'exporte encore. |
| FW-31 déprécier les composants métier | **Réalisé** | — | Retrait complet du styleguide. À clore. |
| FW-32 `getFrameworkFeatures()` et export de `esm-runtime-config` | Inchangé | Framework | Le paquet n'est pas encore dans la façade ; le Core peut l'importer directement. |
| FW-33 `no-business-code` | **Livré** (avec FW-21) | Framework | Baseline 282 occurrences, à faire baisser. |

## 3. Tickets du Core (CO), de l'outillage (CL), du Plugin Manager (PM) et de l'infrastructure (IN)

| Ticket | Changement |
| --- | --- |
| CO-01 fichier de démarrage Core | **Absorbe FW-13 et FW-14** : il est désormais le seul porteur du shell et de la mise en page. |
| CO-02, CO-03 | **Réalisés côté Core** par l'adoption du moteur de dimensions (`16d87edc` : app `@egen/esm-dimensions-app`, navigation sur le contexte, retrait de `esm-spaces-sites-app` et du pont `EGEN_CTX_*`). L'affectation « tout le plugin » est développée par le Registre en une entrée par contribution (ADR-25, D2). |
| CO-04 Registre du Core | S'appuie sur `packages/tooling/egen` (`assemble`, `check-app`, `importmap`) et `serve-prod.mjs`. `GET /registry` **sans paramètre de contexte** : filtré par droits, `meta.dimensions` par contribution (ADR-25, D3). |
| CO-06, CO-07 | Contexte plugin : utilisateur, espace, site. |
| CO-08 `ui-kit` singleton | **Réalisé** (`923837f2`) ; à vérifier au regard des critères du plan. |
| CO-11 `framework.config.ts` | Dépend de FW-20/FW-24. Les clés des globales du shell (FW-22) peuvent être posées par le Core. |
| CO-12 composants dans le `ui-kit` | Rattaché à la fusion du styleguide dans `@egen/ui-kit`. |
| CO-14 codemods | `facade-split` **caduc** (la façade n'a plus d'UI) ; `rest-base-url` et `nav-contracts` restent. |
| CL-01 à CL-08 | Tous dans `egen-plugin-tooling` (Go), binaire public autonome : `egen` est privé dans le Core (ADR-26, qui révise ADR-23 D2). Schémas JSON partagés et test de contrat avec `egen check-app`. |
| PM-02, PM-09, PM-10, PM-15 | Sans tenant et sans niveaux fixes : portée `{ global }` ou `{ dimensions[], reach }` ; registre filtré par utilisateur et droits ; sujets d'événements `egen.<pluginId>.<nom>` (errata ADR-21, ADR-25). |
| IN-05, IN-06 | OpenFGA sans type `tenant` ; comptes NATS par plugin. |
| PM-01, PM-03 à PM-08, PM-11 à PM-14, PM-16, PM-17, IN-01 à IN-04, IN-07 | Inchangés. |

## 4. Ordre révisé des phases

1. **Phase 1, framework** : FW-22 et FW-24 livrés, FW-25 à FW-27, FW-30, FW-32. En parallèle côté Core : CO-11 sur les clés déjà livrées.
2. **Phase 2, framework** : FW-01 à FW-05, FW-07, FW-10, FW-16 à FW-19 (registre dynamique et visibilité), avec FW-08 (partie `rspack-config`).
3. **Phase 3, Core** : CO-01 (démarrage, shell, mise en page), CO-02, CO-03, CO-04, puis CO-06 et CO-14. Dépendance entre dépôts : FW-05 et FW-24 avant CO-02 et CO-01.
4. **Phases 4 à 7** : Plugin Manager, infrastructure, outillage, inchangées dans leur ordre. Les dépendances sur `egen` visent maintenant le Core.

## 5. Décisions prises

Les quatre décisions ouvertes (propriétaire de `createShell` et `declareSlot`, rattachement de `egen plugin`, sort des dernières globales, version d'`esm-runtime-config`) sont **tranchées dans l'ADR-23**, avec le pour et le contre de chaque option. En résumé : FW-13 et FW-14 sont réalisés dans le shell du Core avec des types de contrat publiés par le framework ; `egen plugin` devient un **binaire Go autonome** (ADR-26 : `egen` est privé dans le Core ; l'hybride initial est abandonné) ; `spaBase`, `egenBase` et `egenTarget` deviennent des clés, `egenHostBridge` un accesseur de capacité hors du magasin, `getEgenSpaBase()` reste une API du shell ; le paquet reste en 0.x avec une pair large jusqu'à FW-32, puis passe en 1.0.0.
