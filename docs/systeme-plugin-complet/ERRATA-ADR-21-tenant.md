# Errata du document d'architecture — retrait du tenant (ADR-21)

**Statut : ACCEPTÉ par l'équipe (6 décembre 2026).** Cet errata fait foi ; le document d'architecture n'est pas réécrit. Les trois points soumis à confirmation sont **confirmés** : (1) l'errata tient lieu de révision du document, (2) hiérarchie d'autorisation **instance → espace → site**, (3) événements : sujets **`egen.<pluginId>.<nom>`** et isolation par **compte NATS par plugin**.

> **Mise à jour du 10 décembre 2026 (ADR-25).** La chaîne « instance → espace → site » ci-dessous est **dépassée** : l'équipe a remplacé les niveaux fixes par un système de **dimensions génériques** (templates définis par l'organisation). Lire « espace et site » comme « instances de dimensions », et le § 6 (OpenFGA) avec la décision D4 de l'ADR-25 : **aucune dimension dans OpenFGA** en phase 4. Le reste de l'errata (suppression du tenant) reste valable.

Le système tenant est **supprimé du framework** (commits `59b3f83` et `cfaa0d4`, `.changeset/retrait-tenant.md`) : **une instance EGEN est dédiée à une organisation**. La chaîne de périmètre est **instance → espace → site**. Le document « EGEN — Système de plugins, étude technique et architecture cible » n'a pas été réécrit : **cet errata fait foi** pour tous les passages ci-dessous (numéros de ligne du fichier à la date du 6 décembre 2026).

Règle de lecture : partout où le document dit « tenant », lire **« instance »** (le plus haut niveau, jamais une valeur à résoudre ou à transmettre), sauf mention contraire ci-dessous.

## 1. Constats sur le framework (partie IX et X)

| Lignes | Passage | Correction |
| --- | --- | --- |
| 516, 534 | `esm-tenant` dans la liste des paquets ; « tenant résolu côté client, `X-Tenant-ID` injecté par `egenFetch` » | Paquet et en-tête **supprimés**. Constat obsolète. |
| 551, 553 | « plugins privés ou par tenant » ; politique du Core « activation, espace, site, tenant » | Lire « activation, espace, site ». |
| **555 (F-04)** | « Le tenant n'est pas un axe d'activation… le cahier demande une activation par tenant » | **Constat caduc** : plus de tenant. L'activation est globale à l'instance, restreinte par espace et par site. |
| 569 | « résolution du tenant » parmi les sujets de `getCoreExtensions` | Retirer. |

## 2. Décisions et ADR (parties XI à XIII)

| Lignes | Correction |
| --- | --- |
| 590 (R4), 732 (ADR-04) | L'autorité d'activation n'est plus « par tenant » : **globale à l'instance**, puis espace / site. |
| 591 (R5), 686, 731 (ADR-03), 2106 | Axes de périmètre : **espace et site** (affichage). L'instance est implicite. Plus d'« axe serveur tenant ». |
| 626, 673, 745, 1461, 2011 | Test `no-business-code` : « tenant hors `esm-tenant` » devient « **tenant interdit partout** » (le paquet n'existe plus). Les rares mentions historiques (refus d'un champ hérité) sont couvertes par la baseline. |
| 634, 729, 927 | Retirer « tenant » des listes d'axes. |

## 3. Contrats et API du framework (XIV.1 à XIV.3 bis)

| Lignes | Passage | Correction |
| --- | --- | --- |
| 616, 943 | `configureApi({ …, tenantHeader, … })` ; `tenantHeader: 'X-Tenant-ID'` | Clé **supprimée**. |
| 618, 1002 | `createShell({ …, tenantResolver, … })` ; « remplace la résolution de `esm-tenant` » | Option **supprimée**. |
| 972 | « passe par `egenFetch` (jeton, tenant, 401) » | Lire « (jeton, 401) ». |
| 1303 | « Variables globales `window` : **20** (`egenTenantMode`, …) » | **7 globales `egenTenant*` supprimées.** Mesure indicative sur le code actuel : **11 globales lues directement** (hors famille `egenCtx*`). **FW-22 doit recompter** avant d'annoncer son critère. |
| 1305 | Clé de stockage `egen:tenant:active` | **Supprimée** (≈ 13 familles restantes, à recompter). |
| 1307 | En-têtes `X-Tenant-ID`, `Disable-WWW-Authenticate` | Seul `Disable-WWW-Authenticate` subsiste. |
| 1344, **1352–1356** | `FrameworkConfig.http.tenantHeader` et section `tenant: { mode, resolutionOrder, staticId, rootDomain, pathPrefix, jwtClaim, persist }` | **Sections supprimées** (déjà absentes de `esm-runtime-config`, FW-20). |
| 1419, 1448, 1726, 1849 | Service `tenant` (`TenantResolver`) ; « services `session`, `authorization`, `http.transport`, `tenant` » | **FW-24 : trois services** (`session`, `authorization`, `http.transport`). |
| 1444, 1727 | `esm-tenant` dans les paquets à rendre configurables / dans FW-25 | Retirer. |

## 4. Manifeste, Registre et API du Plugin Manager (XIV.2 à XIV.4)

| Lignes | Passage | Correction |
| --- | --- | --- |
| 237, 1126, 1167 | `scopes` : `global`, `tenant`, `space`, `site` | `scopes` : **`global`** (instance), **`space`**, **`site`**. |
| 1115 | `secrets: [ { …, scope: tenant } ]` | `scope: global`. |
| 248, 264, 380, 637 | Contexte plugin : « jeton, tenant, espace, site » | **Jeton, espace, site.** |
| 1230, 1258 | `X-Tenant-ID` ; `Vary: Authorization, X-Tenant-ID` | **Retirer** l'en-tête ; `Vary: Authorization`. |
| 1236, 635 | `GET <spa>/registry` « pour ce tenant » ; `GET /registry?tenant&space&site` | `GET /registry?space&site` : instantané **pour cet utilisateur** (instance implicite). |
| 1257, 1259 | Filtrage « non activés pour le tenant » ; code `403 tenant refusé` | « non activés pour l'instance » ; `403` droit refusé. |
| 1260 | Clé IndexedDB « tenant + utilisateur » | **Utilisateur** seul. |
| 1266 | Droit `plugin_admin` « sur le tenant » | « sur l'instance ». |
| 1286, 1289 | `scope: { "tenant": true, "space": …, "site": … }` ; « au plus un niveau parmi `tenant: true`, `space`, `site` » | `scope: { "global": true }` **ou** `space` **ou** `site` (au plus un niveau). |

## 5. Backend de plugin, événements, isolation (XIV.4.7 et suivants)

| Lignes | Passage | Correction |
| --- | --- | --- |
| 275, 405 | « un seul backend est déployé… multi-tenant » ; « un seul backend multi-tenant » | Un seul backend par plugin **pour l'instance** ; l'isolation entre **espaces et sites** reste à la charge du code du plugin et de la vérification serveur. |
| 1488 | Jeton : revendications `sub`, `tenant_id`, `aud`, … | **Retirer `tenant_id`.** |
| 1490 | En-tête `X-Egen-Tenant-Id` obligatoire | **Supprimé.** |
| **1500** | Règle « Isoler par tenant : toute donnée est qualifiée par `tenant_id` » | **Supprimée** (une instance = une organisation). Remplacée par : isoler par **espace / site** quand le plugin déclare un périmètre. |
| 1527 | CloudEvents : extension `tenantid` obligatoire | **Retirée.** |
| 1528, 134, 354, **IN-06 (1804)**, **PM-15 (1796)** | Sujets `egen.<tenantId>.<pluginId>.<nom>` ; comptes NATS par tenant | Sujets **`egen.<pluginId>.<nom>`** ; isolation par **compte NATS par plugin** (**confirmé**). Le test d'IN-06 devient « isolation entre plugins ». |

## 6. Modèle d'autorisation OpenFGA (XIV.5)

Lignes 7, 172, 352, 762, 1538 à 1622. Le modèle est à **réécrire sans le type `tenant`** avant la phase 4 (ADR-21, décision 4). La hiérarchie **instance → espace → site** est **confirmée** :

- Hiérarchie : **instance → espace → site** (`space:<S>`, `site:<X>` ; objet `instance:<I>` ou `platform:default`).
- `installed_in: [instance]` ; `plugin_enabled` / `plugin_blocked` héritent de l'instance (et non plus d'un `tenant`).
- Rôles `admin`, `editor`, `viewer` portés par l'instance et hérités vers espace et site.
- Conventions d'objets : plus de `space:<T>:<S>` ni `site:<T>:<X>` ; identifiants `space:<S>`, `site:<X>`.
- Tuples des lignes 1596, 1597, 1608 : « pour T » → « pour l'instance ».
- Tests **A1 à A8** (1617, 1622…) : réécrire avec `instance` à la place de `tenant:T`.

## 7. Plan, tickets et phases

| Ticket / phase | Impact |
| --- | --- |
| FW-11, FW-13 | Plus de `tenantHeader` ni de `tenantResolver`. |
| FW-20 | **Sans effet** : aucune clé `tenant.*` n'a été créée. |
| FW-22 | Recompter les globales (11 mesurées, indicatif) ; retirer les 7 `egenTenant*`. |
| FW-24 | Trois services, pas quatre. |
| CO-02, CO-03, CO-04, CO-06 | Axes **espace et site** uniquement ; projection du Registre sans tenant. |
| PM-08, PM-09, PM-15, IN-05, IN-06 | Registre filtré par **utilisateur, espace, site** ; sujets NATS et comptes sans tenant. |
| Lignes 56, 296, 425, 1884, 1987 | « Affecter à un tenant, un espace ou un site » → « à l'instance, un espace ou un site ». |
| Ligne 2234 | « Registre du Core : instantané filtré par tenant et droits » → « par droits, espace et site ». |

## 8. Hors périmètre de cet errata

- **Contrats backend laissés par l'équipe** (commit `59b3f83`) : la visibilité de script `tenant` d'`esm-agent-protocol` est devenue `instance` (commit `cfaa0d4`) ; le champ `tenantId` du thème est écarté à la lecture. Ces deux points relèvent de leurs propriétaires.
- Mentions techniques sans rapport (« multi-tenant » à propos d'OpenBao, NATS ou OpenFGA comme *fonctionnalités* de ces produits, lignes 125, 129, 134) : informatives, à lire comme des atouts devenus inutiles ici, sans impact sur le choix des produits.
