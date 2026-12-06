# 08 — EGEN Developer SDK : expérience développeur, manifeste, CLI et testing

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md). Tout est `[PROPOSÉ]` sauf mention `[CODE]` (état vérifié, voir `04`).

## 1. État actuel de l'expérience développeur `[CODE]`

| Besoin | Existant | Lacune constatée |
|---|---|---|
| Créer une app | `scaffold-app.py` (Core, `tools/`) dépendant d'apps modèles (E7) ; apps natives par `egen`/Rspack | pas de `egen create`, pas de gabarit embarqué par framework |
| Valider une intégration embarquée | `egen-embed-check` (manifeste, vues, capacités retirées) | non intégré à `egen` ; ne couvre pas le natif (G4 : « pas de `egen check-app` ») |
| Simuler le Shell | `egen-embed-sim` + `createTestHost` | page du simulateur **non exécutée en navigateur réel** (P4/P7.1) |
| Tester | `createTestHost`, suite de conformité | pas de tests de types ; pas de fixtures Playwright |
| Documentation | `docs/integration-apps/00…18` | **périmée sur plusieurs points** (E-2, E-3) ; pas de référence d'API générée |
| Déboguer | logs console `[egen]` ; `egen debug` pour le natif | pas de journal RPC activable côté app embarquée |
| Versions | `frameworkRange` (natif), `protocols`/versions de capacité (embarqué) | `SDK_VERSION='0.0.0'` (E-1) |

## 2. Le manifeste officiel d'application ESM

### 2.1 Existant (`manifestVersion: 1`, `esm-embed-protocol/src/types.ts:118-133`) `[CODE]`

`name`, `version`, `title`, `url`, `route`, `technology`, `navigation {mode, basePath?, sensitiveParams?}`, `placement? {rail?, group?, icon?}`, `capabilities`, `extensions?`, `iframe?`, `config?`.
Contraintes déjà validées : `config` ≤ 8 Kio ; `extensions` ≤ 20 ; `iframe.sandbox/allow` sur liste blanche ; clés inconnues refusées.

### 2.2 Cible `manifestVersion: 2` — **additive** (un manifeste v1 reste valide)

Chaque champ nouveau est **justifié** ; rien n'est ajouté « par symétrie ».

| Champ | Type | Obligatoire | Justification (problème résolu) |
|---|---|---|---|
| `manifestVersion` | `2` | oui | permet au Shell de refuser un manifeste plus récent que lui |
| `description` | texte ≤ 300 | non | écran de revue opérateur et catalogue ; absent aujourd'hui |
| `publisher` | `{ name, contact?, homepage? }` | recommandé | savoir **qui contacter** lors d'une révocation (gouvernance `09 §7`) |
| `integration` | `'embedded' \| 'native' \| 'webcomponent'` | oui | le manifeste actuel est implicitement « embarqué » ; un manifeste unique doit nommer le mode |
| `entry` | `{ kind, url, element? , exposes? }` | oui | `kind` ∈ `iframe` \| `module-federation` \| `esm` \| `webcomponent` ; `element` = nom de balise ; `exposes` = `./start` (G7). **Remplace** `url` quand `integration ≠ embedded`; `url` conservé pour v1 |
| `sdk` | `{ range: string }` (semver) | oui | version de SDK exigée (équivalent de `frameworkRange`, `availability.ts:44`) → refus propre si incompatible |
| `capabilities` | inchangé | oui | **déjà** le mécanisme de demande |
| `provides` | `Array<{ intent, path, query? }>` (forme implémentée ; la forme d'origine `{ intents?: [{ slug, path }] }` était une proposition) | non | déclarer les intents servis (`06 §2.2`) : `path` interne avec `:nom`, `query` = paramètres de requête acceptés (liste fermée, jamais sensibles) ; sans cela les intents n'ont pas de point d'entrée |
| `configSchema` | JSON Schema | non | refuser une configuration opérateur incohérente avant déploiement (`06 §9`) |
| `locales` | `string[]` (BCP 47) | non | permettre au Shell d'avertir en cas de langue active non prise en charge ; alimente `fallbackChain` |
| `navigation`, `placement`, `extensions`, `iframe`, `config`, `route`, `title`, `name`, `version`, `technology` | inchangés | — | — |

`technology` conserve l'énumération actuelle (`nextjs`, `react`, `vue`, `angular`, `static`, `other`) `[CODE]` ; **`svelte`** est à ajouter (D-03). **Champs volontairement absents** : `trust` (appartient à l'**opérateur**, dans `external-apps.json`, pas à l'app qui s'auto-déclarerait) ; « ressources » du cahier : **non retenu** — aucune ressource à déclarer au-delà de `url`/`entry` (l'app sert ses propres fichiers).

### 2.3 Fichiers et responsabilités

| Fichier | Auteur | Contenu | Autorité |
|---|---|---|---|
| `egen-config.json` (à la racine de l'URL de l'app) | **l'app** | manifeste (demandes) | **non autoritaire** : ne vaut que comme demande |
| `external-apps.json` | **l'opérateur** | `manifest` (URL), `grants`, `limits`, `config`, `trust`, `intents` | **autoritaire** |
| `external-apps.lock.json` | outil `external:sync` | SHA-256 du manifeste approuvé | détecte la dérive |
| `routes.json` | l'app native | pages/extensions/modales (`EgenAppRoutes`) | contrat natif existant, **non remplacé** |

## 3. CLI `egen` (EGEN SDK CLI)

`egen` existe avec `assemble`, `build`, `debug`, `develop`, `start` `[CODE]`. **Extensions proposées** (le CLI **réutilise** `egen-embed-check`/`egen-embed-sim`, il ne les réécrit pas) :

| Commande | Rôle | Réalise (cahier §10.1) |
|---|---|---|
| `egen create <nom> [--framework react\|vue\|angular\|svelte\|vanilla] [--integration embedded\|native\|webcomponent\|standalone]` | génère un projet depuis un gabarit versionné, installe le SDK, produit `egen-config.json` | création, génération, sélection du framework, installation du SDK, configuration |
| `egen manifest init \| validate \| diff <a> <b>` | assistant de manifeste ; validation par `validateManifest` ; diff lisible pour revue | génération du manifeste ; validation |
| `egen check-app [chemin\|URL]` | vérifications **natives** (`name`, conteneur `var`, `./start`, `routes.json` ↔ exports — liste de G4) **et embarquées** (`egen-embed-check`) ; contrôles de sécurité SEC-10 | vérification de compatibilité, validation, diagnostic |
| `egen sim [--port]` | lance le simulateur de Shell sur l'app | simulateur du Shell |
| `egen doctor` | versions Node/SDK/Shell, matrice de compatibilité, ports, en-têtes `frame-ancestors`/CSP, mode détecté | diagnostic |
| `egen release-check` | refuse si manifeste ≠ verrou, `sdkVersion` sous le plancher, tests de conformité rouges | préparation à la publication |
| `egen docs` | génère la référence d'API **depuis `CAPABILITIES`** (anti-dérive E-2/E-3) | documentation |

`@egen-civitas/create-app` (optionnel) n'est qu'un **lanceur** : `npm create @egen-civitas/app` → `egen create`. Mode d'intégration par défaut : **embarqué** pour une app externe (frontière de sécurité réelle, `09 §1`).

## 4. Gabarits (templates)

Un gabarit par couple (framework × mode d'intégration pertinent) :

| Gabarit | Contenu minimal |
|---|---|
| `react-embedded` | Vite ; `EgenProvider`/`useEgen` de `@egen-civitas/sdk/react` ; `egen-config.json` ; test de conformité |
| `vue-embedded` | Vite ; plugin Vue de `@egen-civitas/sdk/vue` |
| `angular-embedded` | CLI Angular ; `provideEgen()` de `@egen-civitas/sdk-angular` |
| `svelte-embedded` | Vite/Svelte ; stores de `@egen-civitas/sdk/svelte` |
| `vanilla-embedded` | HTML + `connect()` via import map |
| `webcomponent-native` | élément personnalisé + `egen` propriété ; `routes.json` |
| `react-native` / `vue-native` / `angular-native` | Rspack + Module Federation ; équivalents des apps existantes (`esm-react-utils`, `esm-vue-utils`, `esm-angular-utils`) |
| `standalone` | l'application sans Shell ; mêmes imports SDK |

**Source des gabarits** : générés à partir des **apps de référence testées dans la CI** (pas de gabarits écrits à la main qui divergent) — corrige E7 (`scaffold-app.py` dépend d'apps modèles fragiles).

## 5. Environnement de développement et débogage

| Fonction | Conception |
|---|---|
| Simulateur de Shell | `egen sim` : hôte réel (`esm-embed-host`) + providers de démonstration ; panneau listant capacités accordées/refusées, journal RPC, boutons *revoke*, *change locale*, *change tenant*, *host down* |
| Rechargement à chaud | assuré par le serveur de dev de l'app (Vite/Rspack/Angular) ; le simulateur **ne recharge pas** le port : `connect()` se reconnecte (`CLOSED` → reconnexion) |
| Journal RPC | `EGEN_DEBUG=1` (ou `localStorage['egen:debug']`) active des logs `[egen:rpc]` (capacité, méthode, durée, code d'erreur) — **jamais les payloads** |
| Diagnostic embarqué | `app.diagnose()` (`06 §12`) |
| Exemples | `examples/` par gabarit, **exécutés en CI** |
| Documentation | générée depuis le catalogue + exemples extraits des tests (pas de copier-coller) |
| Compatibilité | table `sdk ↔ shell ↔ protocole` publiée à chaque version, vérifiée par `doctor` |

## 6. Testing SDK (cahier §10.4) — extension de `@egen-civitas/esm-embed-testing`

Existant `[CODE]` : `createTestHost` (hôte en mémoire, vrai `HostConnection`, journal, `emit.*`), suite de **conformité**, `egen-embed-check`, `egen-embed-sim` ; **37 tests exécutés `[TEST]`**.

```ts
// PROPOSÉ
export interface TestShell {
  app: EgenApp;                                    // l'app sous test (mode choisi)
  calls: ReadonlyArray<{ capability: string; method: string; args: unknown[]; at: number }>;
  provide(p: Partial<HostProviders>): void;        // simule le Shell
  grant(g: Record<string, unknown>): void;         // droits approuvés
  revoke(id: CapabilityId, reason?: string): void; // simulation de révocation
  emit: { locale(tag: string): void; tenant(id: string | null): void; flag(name: string, v: boolean): void; event(topic: string, payload?: unknown): void; visibility(v: boolean): void };
  hostDown(): void;                                // coupe le port (CLOSED)
  advance(ms: number): Promise<void>;              // horloge simulée (timeouts, ping)
  openOverlays(): ReadonlyArray<{ id: string; mode: string; path: string }>;
}
export function createTestShell(opts: { mode?: EgenMode; manifest: EmbedManifest; grants?: unknown }): Promise<TestShell>;
export function runConformance(factory: () => Promise<TestShell>, opts?: { capabilities?: CapabilityId[] }): void;  // réutilisable pour chaque mode
```

| Domaine de test (cahier §10.4) | Mécanisme |
|---|---|
| Simulation du Shell / des API / des capacités / des événements | `createTestShell`, `provide`, `grant`, `emit.*` |
| Tests de lifecycle | `hostDown`, `revoke`, `emit.visibility`, états `LifecycleState` |
| Tests de navigation | `calls` + `provide({navigation})` ; cas d'URL malveillantes (`09 §4`) |
| Tests de communication | flood (>100 req/s), message > 256 Kio, timeouts via `advance` |
| Tests de sécurité | mauvais nonce/origine, `__proto__`, capacité non accordée, quotas des nouvelles capacités |
| Tests d'intégration | simulateur + Playwright (fixture `egenShell`) — **à créer** (E-8) |
| Multi-framework | `runConformance` exécuté sur une app de référence par adaptateur |
| Types | tests de types sur l'API publique (évite L8) |

Intégrations de runners : Vitest (déjà utilisé dans le dépôt `[CODE]`) en premier ; Jest et Playwright via adaptateurs fins.

## 7. Critères « DX » d'acceptation (repris en `SPEC §25`)

1. Un développeur crée une app React embarquée et la voit s'afficher dans le simulateur en **moins de 10 minutes** (mesuré sur machine propre ; critère proposé).
2. `egen check-app` couvre au minimum les contrôles listés en G4 (`name`, `browser`, conteneur `var`, `./start`, correspondance `routes.json` ↔ exports…).
3. La documentation d'API est **générée** ; une divergence code/doc fait échouer la CI.
4. Chaque gabarit passe `runConformance`.
