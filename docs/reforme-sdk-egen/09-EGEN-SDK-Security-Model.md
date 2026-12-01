# 09 — EGEN Developer SDK : modèle de sécurité, isolation et gouvernance

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Légende `[CODE]/[TEST]/[OBS]/[PROPOSÉ]` : voir [`01`](01-Luigi-Architecture-Audit.md).
> **Règle de lecture** : on distingue en permanence une **frontière de sécurité réelle** (imposée par le navigateur ou par un contrôle côté Shell non contournable par l'app) d'une **convention de programmation** (qui protège contre l'erreur, pas contre l'attaquant). **La sécurité backend reste autoritaire pour toute opération métier.**

## 1. Niveaux de confiance et frontières réelles

| Mode d'intégration | Même contexte JS que le Shell ? | Frontière réelle | Ce qui n'est PAS une frontière |
|---|---|---|---|
| **Native** (Module Federation + Single-SPA) | **Oui** | aucune entre l'app et le Shell | grants de capacités, `esm-state` isolé par nom, conventions de nommage |
| **Web Component** (chargé par le Shell) | **Oui** | aucune | Shadow DOM (`open` ou `closed` n'empêche pas l'accès par script), préfixes CSS |
| **Embedded (iframe cross-origin)** | Non | **politique de même origine** du navigateur + attribut `sandbox` ; **table de dispatch fermée** côté hôte | l'app reste libre d'appeler **directement** ses propres backends |
| **Embedded (iframe de même origine que le Shell)** | Accès possible via `parent` | **aucune** (`allow-scripts allow-same-origin` annule le bac à sable ; l'hôte l'**avertit** : `esm-embed-host/src/host.ts:70-71`) | le sandbox |
| **Standalone** | Sans objet | Sans objet | — |

**Conséquence de conception** `[PROPOSÉ]` : **seules les apps de première partie, auditées, peuvent être intégrées en voie native/WC.** Toute app tierce ou de confiance limitée passe par `embedded` **cross-origin**. C'est une règle de gouvernance (§7), pas un contrôle technique.

## 2. Mesures existantes dans le code ESM (vérifiées)

| # | Mesure | Preuve `[CODE]` |
|---|---|---|
| S1 | **Canal privé** `MessageChannel` transféré après poignée de main ; plus de `postMessage` à plat après connexion | `esm-embed-protocol`, `esm-embed-host/src/connection.ts` |
| S2 | **Nonce** de poignée de main + vérification `source === iframe.contentWindow` + **origine** attendue | `04 §4.2` ; tests `connection.test.ts` (40 tests exécutés `[TEST]`) |
| S3 | `targetOrigin` **jamais `'*'`** pour les messages sensibles (ciblé sur l'origine de l'app) | `04 §4.2` |
| S4 | **Table de dispatch fermée** (`constructor`, `__proto__` testés) ; capacité absente ⇒ non servie | `table.ts:66-123`, `fuzz.test.ts` (66 tests `[TEST]`) |
| S5 | **Droits effectifs = demandé ∩ approuvé** ; capacités par défaut explicites (`defaultGrant`) ; refus motivé | `manifest.ts:96`, `capabilities.ts` |
| S6 | **Validation d'arguments** par méthode (types, longueurs, chemin interne) | `capabilities.ts:73-183` |
| S7 | **Limites** : 256 Kio/message, 100 req/s, 10 s, 100 abonnements, 1 000 évt/s ; **coupure à 2×** | `constants.ts:25-33`, `rpc.ts` |
| S8 | **Battement** (`ping` 30 s) pour détecter une partie morte | `rpc.ts` |
| S9 | **Listes blanches** de jetons `sandbox`/`allow` ; clés inconnues refusées ; `referrerpolicy="strict-origin-when-cross-origin"` | `iframe.ts:27-101`, `host.ts:46-79` |
| S10 | Navigation **interne uniquement** (`isInternalPath`) | `capabilities.ts:78-90` |
| S11 | **Pas de relais d'identité/jeton/thème/API** (règle d'or) ; capacités retirées rejetées avec motif | `capabilities.ts:63-69`, `REMOVED_CAPABILITIES` |
| S12 | Extensions : ≤ 20, `meta` ≤ 4 Kio, `iconUrl` **même origine**, slots approuvés | `manifest.ts:140-194` |
| S13 | **Verrou** SHA-256 du manifeste ; détection de dérive ; refus de route/nom déjà pris | `external-apps.lock.json`, `external:check`, `serve-prod` (`04 §4.5`) |
| S14 | **Attribution** des toasts/événements à l'app d'origine (`CallerContext.moduleName`) ; dédoublonnage 5 s | `providers.ts`, `table.ts:48-60` |
| S15 | `sensitiveParams` retirés des journaux de navigation | `EmbedManifest.navigation` |
| S16 | Même-origine iframe + `allow-scripts allow-same-origin` : **avertissement** | `host.ts:70-71` |

**Comparaison Luigi** (`01 §8`) : Luigi n'a ni S1 (canal privé), ni S4–S8, ni S12–S15 ; son bac à sable par défaut est plus permissif (`allow-modals`, `allow-popups-to-escape-sandbox`), son Client n'impose pas `event.source` (L6) et il relaie le jeton (L7). **Aucune de ces faiblesses ne doit être importée.**

## 3. Garanties et limites par mode

| Propriété | Native | WC | Embedded cross-origin | Standalone |
|---|---|---|---|---|
| Isolation JS | ✗ | ✗ | ✓ (navigateur) | n/a |
| Isolation CSS | ✗ (convention) | ~ (Shadow DOM, hors sécurité) | ✓ | n/a |
| Isolation de stockage (`localStorage`, cookies) | ✗ | ✗ | ✓ (origine distincte) | n/a |
| Contrôle des capacités par le Shell | **convention** (le pont vérifie, l'app peut contourner via `window`) | idem | **réel** (table fermée) | n/a |
| Limites de débit/taille | convention | convention | **réel** | n/a |
| Vol de jeton par l'app | possible (même realm) | possible | **impossible via le SDK** ; possible si l'app obtient le sien auprès de Keycloak, ce qui est son rôle | n/a |
| Révocation à chaud | retrait d'enregistrement (rechargement) | idem | **coupure du port** + `bye` | n/a |
| Dépendances partagées (React, etc.) | **surface supply-chain commune** (Module Federation `shared`) | idem | isolées | n/a |

## 4. Modèle de menace (STRIDE condensé) et contrôles

| Menace | Vecteur | Contrôle existant | Contrôle à ajouter `[PROPOSÉ]` |
|---|---|---|---|
| **Usurpation de l'hôte** | page malveillante embarquant l'app et envoyant un faux `hello` | `hostOrigins` + `window.parent` + nonce (côté client, `connect.ts`) | CSP **`frame-ancestors`** servie par l'app (ne l'autorise que sur l'origine du Shell) ; vérifié par `egen-embed-check` |
| **Usurpation de l'app** | autre fenêtre répondant au `connect` | source = `contentWindow`, nonce, origine | — |
| **Injection / forge de messages** | `postMessage` direct après connexion | canal privé (S1) | — |
| **Déni de service** | inondation de requêtes/événements/abonnements | S7, S8 | plafonds aussi pour `overlays` (1 par mode), `context` (50 canaux, 8 Kio), `storage` (1 Mio) |
| **Pollution de prototype** | clés `__proto__`, `constructor` dans les charges | table fermée, fuzz | tests de non-régression par nouvelle capacité |
| **Hameçonnage via UI du Shell** | une app affiche une notification/un dialogue imitant le Shell | attribution + libellés bornés + pas de `prompt` | libellé **« de la part de <app> »** dans toute modale/overlay ; interdire HTML (texte seul) — **le rendu côté Core n'a pas été audité `[OBS]`** : à vérifier que `title`/`subtitle`/`message` sont rendus comme texte |
| **Détournement de navigation** | `navigate` vers URL externe/`javascript:` | `isInternalPath` | tests dédiés (`//evil`, `\\`, `%2f`, schémas) |
| **Exfiltration par événements/contexte** | app publie des données vers une autre app | motifs `publish`/`subscribe` approuvés | `meta.source` non falsifiable ; `context` : lecture/écriture par motifs |
| **Fuite inter-tenants** | stockage/contexte partagés | — | clés `egen:<tenant>:<app>:…` ; purge au changement de tenant ; test automatisé |
| **Élévation de capacités** | l'app demande plus que prévu | S5 | **pas** de demande en cours d'exécution ; audit des refus |
| **Dérive du manifeste** | l'app publie un nouveau manifeste avec plus de droits | S13 (verrou SHA-256) | alerte opérateur + gel du déploiement tant que non ré-approuvé |
| **Chaîne d'approvisionnement** | paquet npm compromis ; `remoteEntry.js` modifié | verrou de manifeste | provenance npm, `npm audit`, SBOM ; **intégrité des artefacts natifs** (hash dans le registre d'import map ; prise en charge de l'attribut `integrity` des import maps **à vérifier selon les navigateurs ciblés**) |
| **XSS dans l'app** | script injecté dans l'app embarquée | iframe isolée cross-origin | CSP de l'app ; documentation de durcissement |
| **XSS dans une app native** | script injecté dans un bundle natif | — | l'impact est **total** (même realm) : justifie la règle « natif = première partie auditée » |
| **Jeton exposé** | relais par le Shell (cf. Luigi L7) | S11 | test de conformité : aucune capacité ne renvoie de jeton |
| **Clickjacking** | app tierce superposée au Shell | — | `Content-Security-Policy: frame-ancestors` côté Shell ; pas d'iframes plein écran transparentes (taille/`resize` bornés à 100 000 px) |

## 5. Application des principes du cahier

- **Applications de confiance vs externes** : §1 ; classification portée par le **registre opérateur** (`trust: 'first-party' | 'third-party'`, champ proposé) qui **détermine** le mode autorisé (le Shell refuse `native` pour `third-party`).
- **Permissions** : le grant décrit **ce que l'app peut demander au Shell**, non ce que l'utilisateur peut faire (`06 §10`).
- **Isolation CSS/JS** : fournie par l'iframe seulement ; le SDK n'invente aucun faux isolement.
- **Journalisation** : `HostProviders.audit?(event)` — champ, capacité, méthode, issue, durée, **jamais le payload** ; le Core choisit la destination.
- **Révocation** : retrait d'un grant ⇒ événement `capability.revoked` puis `DENIED` ; retrait d'une app ⇒ `bye` + démontage ; **à partir du verrou** (`external-apps.lock.json`) pour l'embarqué.
- **Compatibilité** : un hôte plus ancien qu'un SDK refuse proprement (négociation de protocole/versions de capacités) ; pas de repli silencieux vers moins de sécurité.

## 6. Exigences de sécurité du SDK (testables)

| ID | Exigence |
|---|---|
| SEC-01 | Aucun `postMessage` avec `targetOrigin '*'` après le début de la poignée de main. |
| SEC-02 | Aucune capacité ne retourne identité, jeton, droits ou secret. |
| SEC-03 | Toute méthode de capacité valide ses arguments **avant** de traverser le canal et **à nouveau** côté hôte. |
| SEC-04 | Une capacité non accordée n'est pas dans la table de dispatch. |
| SEC-05 | Les nouvelles capacités ont des plafonds explicites (taille, nombre, débit). |
| SEC-06 | `overlays.open` n'accepte qu'une route interne servie par une app **approuvée**. |
| SEC-07 | Toute modale/overlay/notification est **attribuée** à l'app d'origine à l'écran. |
| SEC-08 | `storage` et `context` sont **segmentés par tenant** et purgés au changement de tenant. |
| SEC-09 | Les valeurs `title`/`message` ne sont jamais interprétées comme HTML. |
| SEC-10 | `egen-embed-check` signale `allow-same-origin`+`allow-scripts` sur même origine, absence de `frame-ancestors`, `sensitiveParams` manquants, stockage de jetons. |
| SEC-11 | Les paquets npm du SDK sont publiés avec **provenance** et SBOM. |

## 7. Gouvernance

1. **Approbation** : l'opérateur approuve `grants`/`limits`/`iframe` dans `external-apps.json` ; revue obligatoire de tout diff de manifeste (verrou).
2. **Cycle de vie d'une app externe** : candidature → revue (check + sécurité) → approbation → verrouillage → publication → surveillance (télémétrie, audit) → révocation.
3. **Registre de risque** par app : `trust`, capacités sensibles accordées (`events.publish`, `extensions.contribute`, `overlays`, `storage`), version du SDK utilisée.
4. **Politique de mise à jour** : l'app doit tenir une version de SDK ≥ plancher publié ; le Shell peut refuser les versions sous le plancher (équivalent de `frameworkRange`).

## 8. Limites assumées de ce modèle

1. Le SDK ne protège pas une app contre elle-même ni contre son propre backend.
2. En natif/WC, **aucune** garantie d'isolation n'est possible sans changer de mode d'intégration.
3. Le rendu des textes par le Core (XSS) et la résistance réelle du Core à des tailles/fréquences extrêmes **n'ont pas été testés** dans cette mission.
4. Les protections cross-origin supposent une configuration correcte des **en-têtes** (CSP, `frame-ancestors`) par l'opérateur et par l'app — hors du contrôle du SDK.
5. Aucun test d'intrusion n'a été réalisé ; ce document est une analyse de conception appuyée sur le code lu.
