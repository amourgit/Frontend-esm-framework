# 12 — Décisions à arbitrer, hypothèses et questions ouvertes

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Ce document consigne **sans les masquer** (cahier §17) : (1) les décisions de conception qui appartiennent à l'équipe, (2) les hypothèses retenues, (3) ce qui n'a **pas** pu être vérifié, (4) les anomalies relevées.

## 1. Décisions à arbitrer

Format : contexte → options → **recommandation** → impact → quand trancher. Aucune de ces décisions n'a été prise « à la place » de l'équipe ; la recommandation est une proposition.

| ID | Sujet | Contexte | Options | Recommandation | Impact si non tranché | Avant |
|---|---|---|---|---|---|---|
| **D-01** | **Contexte de session** (cahier §7.3) vs « règle d'or » | Le cahier demande un « contexte de session selon les autorisations » ; le code (`capabilities.ts:63-69`) a **retiré** `session`/`permissions` et la doc 17 §2 en fait un principe | A) conserver la règle (rien de session) ; B) ajouter une `session` **non identitaire** (ex. durée restante, état de verrouillage) ; C) rétablir un relais d'identité | **A**, avec B à étudier plus tard si un besoin concret apparaît ; **jamais C** (Luigi L7 montre le risque) | le cahier et le code se contredisent ; implémenteurs bloqués | Lot B |
| **D-02** | **Thème / apparence** (cahier §7.4) | `theme` retiré du protocole ; Luigi pousse des variables CSS (`applyCSS`) | A) rien ; B) lecture seule du **mode** `light/dark` ; C) URL de jetons de design déclarée dans le manifeste | **B puis C** ; jamais un relais de valeurs CSS arbitraires | apps embarquées visuellement incohérentes | Lot B/C |
| **D-03** | `technology` du manifeste | l'énumération est `nextjs, react, vue, angular, static, other` (`types.ts:93`) | ajouter `svelte`, `webcomponent`, `vanilla` | ajouter `svelte` et `vanilla` ; `webcomponent` relève de `integration` (`08 §2.2`) | gabarits/CLI sans valeur correspondante | B3 |
| **D-04** | **Vocabulaire « capability »** | deux sens (plateforme native vs protocole SDK, E-5) | renommer l'un des deux | appeler les capacités de plateforme native **« platform features »** (docs et types alias) ; garder « capability » pour le SDK | confusion des développeurs | A5 |
| **D-05** | **Capacité `storage`** | l'iframe a déjà son stockage d'origine ; valeur = nettoyage par le Shell, état partagé entre voies | A) ne pas faire ; B) faire (`06 §7`) ; C) reporter | **C** : reporter après `overlays` et `context` ; ne faire que si un cas d'usage concret (nettoyage à la déconnexion) l'exige | scope en excès, risque de stockage de secrets | Lot C |
| **D-06** | **Intents** | gros gain de découplage (Luigi) ; exige un registre sémantique opérateur | A) non ; B) oui via `provides` + `external-apps.json` | **B**, lot C ; slug `objet-action` | navigations couplées par chemins | Lot C |
| **D-06b** | **Paramètres de requête d'un intent** (décidé lors du lot C4) | une URL fuit (historique, journaux, liens) ; l'app fournisseuse doit rester maîtresse de ce qu'elle reçoit | A) ignorer ; B) tout passer ; C) liste déclarée par le fournisseur (`provides[].query`) ; D) refuser | **C** : liste fermée ≤ 20 noms, sans doublon, jamais sensible (liste du protocole + `navigation.sensitiveParams`), jamais un nom déjà dans le chemin ; autres paramètres écartés et signalés | fuite de données par l'adresse d'une autre app | Lot C4 |
| **D-07** | Pilotage fin de la split view | Luigi : `collapse/expand/resize/close` | non retenu v1 | **ne pas faire** (surface élevée, usage rare) ; `mode:'side'` suffit | — | — |
| **D-08** | Transmission de touches (F6) | accessibilité des iframes | liste blanche `F6`, `Escape` | à étudier avec l'équipe UX/accessibilité | accessibilité clavier dégradée | Lot D |
| **D-09** | Clés de `config.environment()` | `environment`, `appBaseUrl` proposés | autres clés ? | rester **fermé et minimal** | fuite d'info d'infrastructure | B8 |
| **D-10** | Cookies tiers (`_tpcCheck` de Luigi) | apps embarquées qui dépendent de cookies | ignorer / détecter / documenter | **documenter** d'abord (CHIPS/partitionnement) | échec silencieux d'apps dépendant de cookies | Lot E |
| **D-11** | Adaptateur **Angular** : sous-chemin ou paquet séparé | Angular Package Format ; `esm-angular-utils` est déjà séparé | sous-chemin / paquet `sdk-angular` | **paquet séparé** (à valider par un essai de build `ng-packagr`) | adaptateur non consommable | C7 |
| **D-12** | Articulation **SDK ↔ `esm-react/vue/angular-utils`** (natifs) | recouvrements ; collision de noms : `provideEgen` existe déjà dans `esm-angular-utils` | A) fusion ; B) coexistence documentée ; C) SDK sur-couche | **B** : natifs = riches et liés aux services du Shell ; SDK = **portable** ; noms distincts (`provideEgenApp`) ; convergence réévaluée plus tard | doublons, confusion | B10 |
| **D-13** | Nom du paquet de test | `esm-embed-testing` | renommer en `sdk-testing` | **ne pas renommer** (pas de renommage gratuit) ; alias éventuel | — | — |
| **D-14** | **Manifeste unique** pour natif et embarqué ? | natif = `routes.json` ; embarqué = `egen-config.json` | A) deux contrats ; B) un manifeste v2 qui référence/génère `routes.json` | **B** par génération (le `routes.json` natif **n'est pas remplacé**) | deux sources de vérité | B3 |
| **D-15** | Nom et rôle de la façade | `@egen-civitas/sdk` vs faire évoluer `esm-embed-client` | nouvelle façade / renommer | **nouvelle façade** qui dépend de `esm-embed-client` (aucune rupture) | rupture de compatibilité | A5 |
| **D-16** | `trust` (première/tierce partie) | décide du mode autorisé (`09 §1`) | champ opérateur dans `external-apps.json` / dans le manifeste | **opérateur uniquement** (une app ne s'auto-déclare pas de confiance) | contournement | Lot C |
| **D-17** | Politique de dépréciation | valeurs proposées : ≥ 2 mineures et ≥ 6 mois | à ajuster | adopter, ajuster selon le nombre d'apps externes | retrait prématuré | B1 |
| **D-18** | Erreurs additionnelles et liste fermée | `ERROR_CODES` est fermée (`constants.ts:35-45`) | étendre avec repli `INTERNAL` côté ancien hôte | adopter (B2) ; test croisé obligatoire | incompatibilités subtiles | B2 |

## 2. Hypothèses retenues

| # | Hypothèse | Pourquoi elle est nécessaire |
|---|---|---|
| H1 | L'état du code analysé (`a953cfa`, `08c3a29`, 2026-11-28) est représentatif de la branche de référence | clones superficiels, branche par défaut |
| H2 | Les paquets publiés sur npm correspondent aux sources (testé pour protocole 0.5.0, hôte 0.5.0, client 0.3.1 : installation et tests OK) | on a exécuté les tests des sources avec les paquets publiés comme dépendances |
| H3 | Le développement futur est mené par peu de personnes ; l'effort est donc exprimé en tailles relatives | `11` |
| H4 | Les navigateurs ciblés sont des navigateurs modernes à jour (MessageChannel, `crypto.getRandomValues`, ESM) | le protocole v2 en dépend |
| H5 | Luigi `v2.33.0` (CHANGELOG) correspond au commit `089c1a7` | le dépôt n'a pas de tag consultable en clone superficiel |

## 3. Ce qui n'a PAS pu être vérifié (limites déclarées)

| # | Limite | Conséquence |
|---|---|---|
| V1 | **Historique Git** non analysé (clones `--depth 1`) | pas d'analyse de l'évolution ni des auteurs |
| V2 | **Tests Luigi non exécutés** (122 fichiers de tests ; Cypress/e2e requis) | aucune affirmation sur leur état |
| V3 | **`core-modular`** (nouveau Core TypeScript) non audité | écarts de comportement avec `core` inconnus |
| V4 | Documentation Luigi **non relue intégralement ligne à ligne** : inventaire des sections de 10 pages d'API + lecture ciblée | `[DOC]` seulement pour une partie des comportements |
| V5 | `core/src/services/routing.js`, `Modal.svelte`, `split-view.js`, `Alerts.svelte`, `auth-layer.js`, `plugins/auth` non lus | workflows 1, 13, 14 partiels |
| V6 | `webcomponents.service.ts` du Container et **Compound Container** non lus | analyse limitée à leur existence et à la doc |
| V7 | `esm-embed-client/src/react.test.tsx` **non exécuté** (échec de dépendances dans notre environnement) | client : 17/22 tests exécutés |
| V8 | **Aucun test navigateur réel** (ni côté Luigi, ni côté ESM) | comportements d'iframe/CSP non validés |
| V9 | Rendu des notifications/dialogues du Core (risque XSS) **non audité** | SEC-09 à vérifier |
| V10 | Apps de production du Core (`packages/apps/*`) non toutes examinées ; migration P6 non vérifiée | l'état réel de l'embarqué en production est inconnu |
| V11 | `esm-app-shell` (démarrage, import maps) lu **partiellement** (points d'entrée et appels clés) | description native au niveau des mécanismes |
| V12 | Exemples du dossier `10` **non exécutés** (API non implémentée) | à valider dès B1 |
| V13 | Aucune analyse de licences des **dépendances transitives** (hors Luigi `core/client/container` sans dépendances runtime déclarées) | `SPEC §22` limité en conséquence |
| V14 | Pas d'avis juridique : la section licences est une **analyse technique**, non un conseil juridique | validation par un juriste avant toute reprise de code |

## 4. Anomalies relevées (rappel consolidé)

**Luigi** : L1 code mort/erroné `waitForSyncResult` ; L2 pas de timeout ; L3 modale unique en vol ; L4 valeurs *falsy* refusées par le stockage ; L5 sandbox permissif ; L6 pas de contrôle de `event.source` côté Client ; L7 jeton relayé à toutes les iframes ; L8 typage ≠ implémentation de `navigate` (détails `01 §8`).
**ESM** : E-1 `SDK_VERSION='0.0.0'` ; E-2 doc 17 vs code ; E-3 doc 13 (`esm-nextjs-utils`) ; E-4 reliquat « session » ; E-5 double sens de « capability » ; E-6 fuite mineure de `subscribe` ; E-7 `navigate` natif minimal ; E-8 phases P6/P7/… non réalisées ; E-9 historique d’une ancienne capacité d’outils d’agent ; fichiers `*.tmp.mjs` à la racine du Core (`04 §9`) ; écarts G2, G5, G6, G8, E3, E5, E6, E7 déclarés par la doc 08 (`04 §8`).

## 5. Questions ouvertes pour l'équipe

1. **Quelles apps externes** sont réellement attendues à court terme (tierces ? de première partie ?) — détermine la priorité entre embarqué (sécurité) et natif (performance, intégration visuelle).
2. L'embarqué est-il **la voie cible unique** (le `$comment` de `external-apps.json` dit « Voie unique : SDK embed ») ? Si oui, les modes `native`/`webcomponent` du SDK restent-ils nécessaires hors apps internes ?
3. Quel **niveau d'intégration visuelle** attend-on des apps embarquées (thème, densité, navigation) ? (D-02)
4. Le Shell doit-il fournir une **palette de commandes** et un slot `dashboard` (`06 §8`) ?
5. Quelle **politique de support** (versions de SDK acceptées par le Shell) ?
6. Le SDK doit-il viser les cibles `android`/`ios` d'`esm-globals` ?
7. Qui **opère** le registre (`external-apps.json`) et selon quel processus de revue ?

## Journal des décisions tranchées

| ID | Décision | Date | Mise en œuvre |
|---|---|---|---|
| **D-04** | **Option recommandée retenue** : une capacité de **plateforme native** s'appelle « *platform feature* » ; le mot « *capability* » est réservé au protocole du SDK. **Aucun renommage cassant** : les noms historiques restent valides. | 2026-12-02 | `esm-globals` : `hasPlatformFeature`, `setPlatformFeatureResolver`, `PlatformFeatureName`, `EgenPlatformFeatureExtensions` (alias, même comportement, test d'identité). Le champ de manifeste `requiredCapabilities` n'est **pas** renommé (contrat d'app publié) : il le sera, s'il l'est, par un nouveau champ additif dans un lot dédié. Documentation : employer « platform feature » pour le natif, « capability » pour le SDK. |
| **D-15** | **Option recommandée retenue** : une **nouvelle façade** `@egen-civitas/sdk` qui dépend de `esm-embed-client` ; `esm-embed-client` n'est ni renommé ni déprécié (`connectToEgen` et `EgenClient` restent exportés par la façade). | 2026-12-02 | Livré avec B1 ; conformité vérifiée par `defineRuntimeConformance` (A4). |
