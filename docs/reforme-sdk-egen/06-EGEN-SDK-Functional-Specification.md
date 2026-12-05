# 06 — EGEN Developer SDK : spécification fonctionnelle

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md).
> **⚠ Toutes les signatures ci-dessous sont des SPÉCIFICATIONS `[PROPOSÉ]`, pas des API déjà implémentées**, sauf celles marquées **EXISTANT**, qui sont vérifiées dans le code (`04`). Une API marquée **ÉTENDU** existe en version réduite.
> Faits sources : Luigi (`01`–`03`), ESM (`04`), comparaison (`05`). Les décisions à arbitrer par l'équipe sont repérées `D-xx` et détaillées dans [`12`](12-EGEN-SDK-Decisions-and-Open-Questions.md).

## 0. Principes directeurs (hérités du code ESM et du cahier des charges)

| # | Principe | Origine |
|---|---|---|
| P1 | **Le Shell reste maître.** Le SDK transporte des *demandes* ; le Shell décide, valide et affiche (modèle `HostProviders`, `esm-embed-host`) | cahier §16.4 ; modèle Container de Luigi (`01 §6`) |
| P2 | **Règle d'or** : le SDK ne relaie que ce dont le Core est lui-même la source (état d'interface, services propres). Pas d'identité, de droits, de jeton, d'appel API relayés | `capabilities.ts:63-69`, doc 17 §2 |
| P3 | **Aucun droit implicite** : droits effectifs = demandé ∩ approuvé par l'opérateur ; refus explicite et traçable | `effectiveGrants` (`manifest.ts:96`) |
| P4 | **Un contrat, plusieurs modes d'exécution** : même API en `native`, `embedded`, `webcomponent`, `standalone` ; ce qui n'existe pas dans un mode échoue de façon **typée**, jamais en silence | cahier §9 ; constat Luigi (`03 §12`) |
| P5 | **Additif** : l'existant (`connectToEgen`, `EgenClient.{tenant,locale,navigation,events,notifications,dialogs,flags,config,telemetry,lifecycle,extensions}`) reste valide ; les nouveautés sont des capacités nouvelles ou des méthodes ajoutées | plan de migration (`11`) |
| P6 | **Sécurité backend autoritaire** : aucune capacité du SDK n'est une garantie d'accès aux données métier | cahier §7.3, §7.10 |
| P7 | **Pas un second Shell** : le SDK ne rend aucun composant d'interface partagé ; il ne stocke pas d'état métier | cahier §12 |

## 1. SDK Core (cahier §7.1)

### 1.1 Responsabilités

Contrats TypeScript (types publics), catalogue de capacités et validateurs (déjà dans `esm-embed-protocol`), détection de l'environnement, négociation, gestion des erreurs, gestion des adaptateurs d'exécution, mode autonome. **Indépendant du framework** : aucune dépendance à React/Vue/Angular/Svelte dans le cœur (le protocole embed est déjà à « zéro dépendance », `04 §4.1`).

### 1.2 Point d'entrée `[PROPOSÉ]`

```ts
export type EgenMode = 'native' | 'embedded' | 'webcomponent' | 'standalone';

export interface ConnectOptions {          // ÉTEND ConnectOptions existant (connect.ts:33-45)
  moduleName: string;                      // EXISTANT
  hostOrigins?: string[];                  // EXISTANT (obligatoire aujourd'hui, connect.ts:37) ; deviendrait optionnel hors embedded
  capabilities?: Array<CapabilityId | CapabilityRequest>;   // EXISTANT
  timeoutMs?: number;                      // EXISTANT (poignée de main, défaut 5 000)
  limits?: Partial<Limits>;                // EXISTANT
  mode?: EgenMode | 'auto';                // NOUVEAU — défaut 'auto'
  required?: CapabilityId[];               // NOUVEAU — échec de connect() si refusées
  onDiagnostic?: (e: DiagnosticEvent) => void;   // NOUVEAU
}

export function connect(options: ConnectOptions): Promise<EgenApp>;      // NOUVEAU (facade)
export function connectToEgen(options: ConnectOptions): Promise<EgenClient>; // EXISTANT, conservé (alias déprécié à terme)
```

**Détection `mode: 'auto'`** `[PROPOSÉ]` (ordre) : (1) un *bridge natif* fourni par le Shell (voir `07 §3`) → `native` ; (2) élément hôte Web Component portant `egen` → `webcomponent` ; (3) `window.parent !== window` → tentative `embedded` (comportement actuel de `connectToEgen`) ; (4) sinon → `standalone`. Le mode **embedded sans hôte** reste un client autonome après `timeoutMs` (comportement vérifié `[CODE]`, `connect.ts:83,107`).

### 1.3 L'objet `EgenApp` `[PROPOSÉ]`

```ts
export interface EgenApp {
  readonly mode: EgenMode;
  readonly connected: boolean;                // false en standalone
  readonly sdkVersion: string;                // à corriger : valeur codée en dur '0.0.0' aujourd'hui (E-1)
  readonly protocol?: number;                 // EXISTANT (EgenClient.protocol)
  readonly app: AppInfo;                      // { name, version, route, mode }  (local, sans échange)
  readonly capabilities: CapabilityView;      // granted / denied
  has(id: CapabilityId, method?: string): boolean;   // ÉTENDU : EXISTANT has(id)
  require(id: CapabilityId): void;            // NOUVEAU : lève EgenError('DENIED')
  readonly navigation: NavigationAPI;         // §2
  readonly context: ContextAPI;               // §3
  readonly ux: UxAPI;                         // §4  (notifications, dialogs, overlays, busy)
  readonly events: EventsAPI;                 // §5
  readonly lifecycle: LifecycleAPI;           // §6
  readonly storage: StorageAPI;               // §7
  readonly extensions: ExtensionsAPI;         // §8
  readonly config: ConfigAPI;                 // §9
  readonly locale: LocaleAPI;                 // §11
  readonly flags: FlagsAPI;                   // EXISTANT : flags.isEnabled / onChange
  readonly telemetry: TelemetryAPI;           // §12
  diagnose(): DiagnosticSnapshot;             // NOUVEAU, local
  close(): void;                              // EXISTANT (EgenClient.close)
}
```

Compatibilité : `EgenClient` expose déjà `tenant`, `locale`, `extensions`, `navigation`, `events`, `notifications`, `dialogs`, `flags`, `config`, `telemetry`, `lifecycle` `[CODE]` (`client.ts`, membres lignes 85-133). `EgenApp.context.tenant` / `EgenApp.ux.notifications` / `EgenApp.ux.dialogs` sont des **alias** vers ces membres.

### 1.4 Modèle d'erreur commun `[PROPOSÉ]` (étend `ERROR_CODES`, `constants.ts:35-45`)

```ts
export class EgenError extends Error {
  readonly code: ErrorCode;       // EXISTANT : DENIED, UNKNOWN_CAPABILITY, UNKNOWN_METHOD, INVALID_ARGS, TIMEOUT, RATE_LIMITED, TOO_LARGE, CLOSED, INTERNAL
                                  // NOUVEAU : NOT_FOUND, CANCELLED, QUOTA_EXCEEDED, UNSUPPORTED_IN_MODE
  readonly capability?: CapabilityId;
  readonly method?: string;
  readonly retryable: boolean;
  readonly cause?: unknown;
}
```

- `DENIED` : capacité non accordée **ou** mode `standalone` (comportement actuel).
- `UNSUPPORTED_IN_MODE` : la méthode existe dans le contrat mais pas dans ce mode (ex. `overlays.open` en `standalone`).
- **Risque de compatibilité** : `ERROR_CODES` est une liste **fermée**. Un hôte ancien ne connaît pas les nouveaux codes ; règle : un code inconnu reçu est converti en `INTERNAL` avec le texte d'origine conservé (à valider par test de conformité, `08`).

### 1.5 Gestion des fonctionnalités disponibles

`app.capabilities.granted` / `denied` (EXISTANT : `granted`, `denied` ; raisons de refus **fermées** : `UNKNOWN`, `VERSION`, `NOT_APPROVED`, `UNAVAILABLE`) ; `has(id, method)` s'appuie sur le catalogue négocié ; chaque capacité a une `version` (`CapabilityDescriptor.version`, `capabilities.ts:16`). Règle : **ajout de méthode ⇒ même version** (additif, `UNKNOWN_METHOD` pour un hôte ancien) ; **changement incompatible ⇒ version suivante**, négociée par `negotiate`.

---

## 2. Navigation API (cahier §7.2)

**Capacité** `navigation@1` (défaut accordée, EXISTANT) ; nouvelles méthodes **même version**.

### 2.1 Signatures

```ts
export interface NavigateOptions {                 // NOUVEAU
  replace?: boolean;                               // ≈ Luigi preventHistoryEntry
  target?: 'self' | 'newTab';                      // ≈ Luigi newTab()
  query?: Record<string, string | number | boolean | null>;   // ≈ withParams()
  hash?: string;
  relativeTo?: 'shell' | 'app';                    // 'app' : relatif à manifest.route (≈ fromContext())
}
export interface RouteInfo { path: string; query: Record<string,string>; hash: string; app?: string; title?: string }

export interface NavigationAPI {
  // EXISTANT (capabilities.ts:77-90)
  report(path: string, o?: { replace?: boolean; title?: string }): Promise<void>;  // l'app informe le Shell de sa route interne
  setTitle(title: string): Promise<void>;                                          // ≤ 300
  resize(heightPx: number): Promise<void>;                                         // 0…100 000
  onGoto(handler: (path: string) => void): Unsubscribe;                            // événement 'goto'
  // ÉTENDU (existant : navigate(path))
  navigate(path: string, options?: NavigateOptions): Promise<NavigationResult>;
  // NOUVEAU
  current(): Promise<RouteInfo>;                    // ≈ getCurrentRoute
  exists(path: string): Promise<boolean>;           // ≈ pathExists (sans effet de bord)
  back(result?: unknown): Promise<void>;            // ≈ goBack ; dans un overlay : ferme avec résultat (§4.3)
  canGoBack(): Promise<boolean>;                    // ≈ hasBack
  intent(slug: string, params?: Record<string, unknown>, o?: NavigateOptions): Promise<NavigationResult>; // ≈ navigateToIntent (D-06)
  link(path: string, o?: NavigateOptions): string;  // pur, sans échange : construit un href interne
}
export type NavigationResult =
  | { status: 'done'; path: string }
  | { status: 'blocked'; reason: 'dirty-declined' | 'forbidden-by-shell' };
```

### 2.2 Sémantique et contraintes

1. **Chemins internes uniquement** (`isInternalPath`, déjà imposé pour `report`/`navigate`) ; toute URL absolue est rejetée `INVALID_ARGS`. `target:'newTab'` ouvre toujours une route **du Shell**, jamais une URL arbitraire.
2. **Le Shell décide** : route inconnue → `NOT_FOUND` ; route non autorisée à l'utilisateur → `status:'blocked'` (le contrôle d'accès **réel** reste backend, P6).
3. **Garde de sortie** : avant de quitter une app embarquée, le Shell interroge `lifecycle.canLeave()` (pull). Refus ⇒ `{ status:'blocked', reason:'dirty-declined' }` (≈ `getUnsavedChangesModalPromise` de Luigi, mais sans drapeau poussé).
4. **Débit** : héritent de `requestsPerSecond` (100/s) ; `navigate` répété > limite ⇒ `RATE_LIMITED`.
5. **Paramètres sensibles** : `manifest.navigation.sensitiveParams` (EXISTANT) sont retirés de ce que le Shell journalise.
6. **Intent** (`D-06`) : `slug = <objet>-<action>` (convention de Luigi, `docs/luigi-client-api.md:516`). Table de correspondance **côté Shell/opérateur** (`intents` dans `external-apps.json`), jamais dans l'app appelante ; une app **déclare** les intents qu'elle sert dans son manifeste (`provides`) ; collision ⇒ refus au chargement (modèle `serve-prod`). **Paramètres (implémenté, C4)** : `:nom` du chemin déclaré (`provides[].path`) remplacés par les paramètres de l'appel ; les paramètres de requête (`?onglet=…`) ne passent que s'ils sont listés par l'app fournisseuse dans `provides[].query` (liste fermée, jamais un paramètre sensible) ; tout autre paramètre est écarté (`ignored`). Détail : `IMPLEMENTATION-STATUS.md`, § Intents.

### 2.3 Par mode

| Mode | Implémentation |
|---|---|
| `native` | `navigate` d'`esm-navigation` (`navigate({to, templateParams})`) enrichi ; `current`/`exists` via l'historique et la table de routes (`esm-routes`) |
| `embedded` | RPC `navigation.*` |
| `webcomponent` | idem `native` (même contexte JS que le Shell) |
| `standalone` | `navigate` → `history.pushState` local si `manifest.navigation.mode ∈ {history,hash}` ; sinon `DENIED` |

---

## 3. Context API (cahier §7.3)

**Principe** : le contexte du SDK n'est **pas** une source d'identité ni d'autorisation. Il transporte (a) l'état d'interface du Shell, (b) un **contexte explicite** déclaré et plafonné.

### 3.1 Modèle de contexte ESM

| Niveau (cahier §7.3) | Contenu | Capacité | Statut |
|---|---|---|---|
| Global | `tenant`, `locale` | `tenant@1`, `locale@1` | **EXISTANT** (`get`, événement `change`) |
| Application | `app.{name, version, route, mode}` (local) ; `config` publique | `config@1` | ÉTENDU |
| Navigation | `route` courante (chemin, requête, titre) en lecture seule | `navigation@1` (`current`) | NOUVEAU |
| Session | **non inclus** (P2) : ni identité, ni droits, ni jeton. Les apps les obtiennent de leurs sources (Keycloak, backends) | — | **tension avec cahier §7.3 → D-01** |
| Métier transmis explicitement | canaux de contexte nommés | `context@1` (défaut **non accordée**) | NOUVEAU |

### 3.2 Canaux de contexte métier `[PROPOSÉ]`

```ts
export interface ContextChannel<T = unknown> {
  readonly namespace: string;                          // ex. 'app.dossier.selection'
  get(): Promise<T | undefined>;
  set(value: T): Promise<void>;                        // nécessite grant context.write
  subscribe(handler: (value: T | undefined, meta: ContextMeta) => void): Unsubscribe;
  clear(): Promise<void>;
}
export interface ContextMeta { source: string; ts: number; version: number }
export interface ContextAPI {
  tenant: { get(): Promise<{ id: string | null }>; onChange(h: (v:{id:string|null})=>void): Unsubscribe };  // EXISTANT
  route: { get(): Promise<RouteInfo>; onChange(h: (r: RouteInfo)=>void): Unsubscribe };                     // NOUVEAU
  channel<T = unknown>(namespace: string): ContextChannel<T>;                                               // NOUVEAU
}
```

- **Grants** (même syntaxe de motifs que `events`) : `context: { read: ["core.*","app.dossier.*"], write: ["app.mon-app.*"] }` ; l'espace `core.*` est **réservé au Shell** (lecture seule pour les apps) ; une app ne peut écrire que sous `app.<moduleName>.*`.
- **Plafonds** (analogues aux limites existantes) : valeur JSON ≤ **8 Kio** (comme `config`), ≤ 50 canaux par app, pas de fonctions ni de binaire ; clés validées comme les sujets d'événements (`isTopic`).
- **Durée de vie** : mémoire du Shell uniquement ; effacé à la fermeture de l'app émettrice (`bye`) ou au changement de tenant. Jamais persisté.
- **Isolation** : lecture limitée aux motifs approuvés ; un canal non accordé ⇒ `DENIED`.
- **Écart voulu avec Luigi** : Luigi pousse le contexte *du nœud* à chaque iframe (JSON dupliqué, `01 §5.2`) ; ESM n'envoie que ce qui est **demandé et approuvé**.

---

## 4. UX API (cahier §7.4)

### 4.1 Notifications — `notifications@1` (EXISTANT, défaut non accordée)

```ts
// EXISTANT (client.ts:16-23) :
interface NotificationInput { id?: string; kind: 'info'|'success'|'warning'|'error'; title: string; subtitle?: string; timeoutMs?: number }
notifications.show(input: NotificationInput): Promise<void>;
// ÉTENDU (NOUVEAU, additif) :
notifications.show(input & { action?: { label: string; topic: string } }): Promise<NotificationHandle>;
interface NotificationHandle { id: string; closed: Promise<'user'|'timeout'|'api'|'deduplicated'>; dismiss(): Promise<void> }
```

Contraintes **déjà imposées** : `title ≤ 200`, `subtitle ≤ 500`, `timeoutMs ≤ 60 000`, `id` `[A-Za-z0-9._:-]{1,100}`, dédoublonnage 5 s par app+id (`TOAST_DEDUPE_MS`, `04 §4.6`), politique `notificationPolicy` configurable par l'opérateur. `action` ne **déclenche pas de code** : il publie `topic` sur le bus d'événements (§5) que l'app écoute — le Shell n'exécute rien d'autre.

### 4.2 Dialogues — `dialogs@1` (EXISTANT, défaut non accordée)

`dialogs.confirm({ title ≤200, message ≤2000, danger? }): Promise<boolean>` — EXISTANT. NOUVEAU (additif) : `dialogs.alert({title, message}): Promise<void>`. **Pas de `prompt` libre** (risque d'hameçonnage par une app tierce : le Shell n'affiche pas de champs de saisie pour le compte d'une app).

### 4.3 Overlays (modale, drawer, panneau latéral) — `overlays@1` (NOUVEAU, défaut non accordée)

```ts
export type OverlayMode = 'modal' | 'drawer' | 'side';
export interface OverlayOptions {
  path: string;                          // route INTERNE du Shell (voie native ou embarquée)
  mode: OverlayMode;
  size?: 'fullscreen' | 'l' | 'm' | 's';          // ≈ ModalSettings.size ; drawer : 'l'|'m'|'s'|'xs'
  title?: string;                        // ≤ 200 ; le Shell contrôle le « chrome »
  query?: Record<string, string|number|boolean|null>;
  dismissible?: boolean;                 // défaut true
}
export interface OverlayHandle<R = unknown> {
  readonly id: string;
  readonly result: Promise<OverlayResult<R>>;           // ≈ promesse de openAsModal
  update(o: Partial<Pick<OverlayOptions,'title'|'size'>>): Promise<void>;   // ≈ updateModalSettings
  close(result?: R): Promise<void>;
}
export type OverlayResult<R> = { closedBy: 'self'|'user'|'shell'|'parent-closed'; value?: R };
export interface OverlaysAPI {
  open<R = unknown>(o: OverlayOptions): Promise<OverlayHandle<R>>;
  current(): Promise<{ id: string; mode: OverlayMode } | null>;   // dans l'overlay : suis-je ouvert en overlay ?
  closeCurrent(result?: unknown): Promise<void>;                  // appelé DEPUIS l'overlay
}
```

Règles : (1) le contenu est une **route interne** servie par une app approuvée — jamais une URL libre ; (2) le Shell contrôle titre, bouton de fermeture, focus et rétention ; (3) **un seul overlay de chaque mode par app** à la fois (contrairement à Luigi dont la limitation « une promesse unique » est un défaut, L3) : un second `open` du même mode ⇒ `QUOTA_EXCEEDED` ; (4) la promesse `result` est **toujours** résolue (fermeture par l'utilisateur ou le Shell, ou destruction de l'app ouvrante) — jamais pendante (contraste avec L2) ; (5) `Escape` ferme si `dismissible` ; (6) la valeur retournée passe par les mêmes plafonds de taille (256 Kio message).
Mapping Luigi : `openAsModal`→`mode:'modal'`, `openAsDrawer`→`'drawer'`, `openAsSplitView`→`'side'` (le pilotage fin `collapse/expand/resize` de la split view est **hors périmètre** v1, `D-07`). Natif : s'appuie sur `registerModal`/`registerWorkspace`/`registerToolWindow` (`esm-extensions`).

### 4.4 Indicateur d'occupation — `ux.busy` (NOUVEAU, sur `lifecycle@1`)

`busy(reason?: string): () => void` — retourne une fonction de libération. Le Shell n'affiche l'indicateur que **dans le conteneur de l'app** (≈ Luigi : emplacement `main` seulement), avec **libération automatique après 30 s** (valeur proposée) pour qu'une app défaillante ne bloque pas l'interface.

### 4.5 Thème et apparence (D-02)

`theme` est **retiré** du protocole par décision (doc 17 §2) ; le SDK **ne relaie pas** de variables de thème. Options à arbitrer (`12`, D-02) : (A) rien (statu quo) ; (B) lecture seule du **mode** `light|dark` du Shell comme état d'interface (`context.appearance.mode` + événement) — le Core en est source (`esm-theme` : `getThemeMode`) ; (C) URL de jetons de design **déclarée dans le manifeste** et servie par la source de thème (pas un relais). **Recommandation `[PROPOSÉ]` : B puis C**, jamais un relais de valeurs CSS arbitraires comme `applyCSS` de Luigi.

### 4.6 Navigation clavier

Allowlist de touches transmises au Shell (`F6`, `Escape`) via `lifecycle` (`forwardKey`) — équivalent de `enableF6NavigationForwarding` de Luigi — **À ÉTUDIER** (`D-08`) ; non prioritaire.

### 4.7 Éléments d'interface partagés

Pas de composants partagés dans le SDK (P7) : ils relèvent de `esm-styleguide` (voie native) et des **slots d'extension** (§8).

---

## 5. Events API (cahier §7.5)

**Capacité** `events@1` (EXISTANT, défaut non accordée). Ne **pas** confondre avec l'EventBus **backend** d'EGEN (voir §5.5).

### 5.1 Existant `[CODE]`
`publish(topic, payload?)` (sujet : minuscules, chiffres, `. _ -`, `isTopic`), abonnement via `sub`/`unsub`, grants par **motifs** (`"publish": ["app.penpot.*"]`, `"subscribe": ["core.*"]`), `maxSubscriptions = 100`, `eventsPerSecond = 1 000` ; côté Core, les événements publiés sont dispatchés en `CustomEvent('egen:event')` (`providers.ts`).

### 5.2 Extension `[PROPOSÉ]`

```ts
export interface EgenEvent<T = unknown> {
  topic: string; payload: T;
  meta: { id: string; source: string; ts: number; v?: number; correlationId?: string };   // source = moduleName fixé PAR LE SHELL (non falsifiable)
}
export interface EventsAPI {
  publish<T>(topic: string, payload?: T, o?: { to?: string; correlationId?: string; v?: number }): Promise<void>;  // to : moduleName ou 'shell'
  subscribe<T>(topic: string | RegExp, h: (e: EgenEvent<T>) => void): Unsubscribe;
  once<T>(topic: string, o?: { timeoutMs?: number }): Promise<EgenEvent<T>>;
  request<Req, Res>(topic: string, payload: Req, o?: { timeoutMs?: number; to?: string }): Promise<Res>;   // corrélation requête/réponse
  define<T>(topic: string, spec: { version: number; validate: (p: unknown) => p is T }): TypedTopic<T>;    // typage + validation locale
}
```

- **Corrélation** : `request` publie sur `topic` avec `correlationId` ; la réponse est un événement `topic + '.reply'`. Délai par défaut = `callTimeoutMs` (10 s), erreur `TIMEOUT` — corrige l'absence de timeout de Luigi (L2).
- **Ciblage** : `to` limite la distribution à une app ; le **grant `publish`** doit couvrir `to`.
- **Source non falsifiable** : `meta.source` est posé par l'hôte à partir de `moduleName` approuvé, pas par l'app.
- **Réservation** : `core.*` publié **uniquement** par le Shell ; `app.<moduleName>.*` par l'app propriétaire.
- **Validation** : plafond 256 Kio (existant) ; `define().validate` est un garde **client** (le Shell ne dépend pas de schémas applicatifs).
- **Nettoyage** : les abonnements d'une app sont purgés à sa fermeture (`bye`/`CLOSED`).

### 5.3 Distinction avec l'EventBus backend
Le bus décrit ici est un bus **frontend, en mémoire, éphémère, scoped à l'onglet**, sans garantie de livraison ni d'ordre inter-onglets. Il n'est ni persistant, ni relié à Kafka/au backend. Une action métier qui doit survivre doit passer par le backend. Nom proposé dans la documentation : **« Shell Event Bus »** (jamais « EventBus » seul).

---

## 6. Lifecycle API (cahier §7.6)

**Capacité** `lifecycle@1` (EXISTANT, défaut accordée) : `ready()`, `canLeave()` (hôte→app), événements `visibility`, `focus`.

### 6.1 Modèle d'états commun `[PROPOSÉ]`

```
connecting ──► ready ──► active ◄──► hidden ──► closing ──► closed
     │                                                        ▲
     └────────────► failed (timeout, protocole, refus) ───────┘
standalone : état unique « standalone » (aucune transition pilotée par un hôte)
```

```ts
export type LifecycleState = 'connecting'|'ready'|'active'|'hidden'|'closing'|'closed'|'failed'|'standalone';
export interface LifecycleAPI {
  readonly state: LifecycleState;
  ready(): Promise<void>;                                              // EXISTANT : l'app signale qu'elle est prête
  onBeforeLeave(h: () => boolean | Promise<boolean>): Unsubscribe;    // EXISTANT côté protocole (canLeave) ; enregistrement NOUVEAU
  onVisibilityChange(h: (visible: boolean) => void): Unsubscribe;     // EXISTANT (événement 'visibility')
  onFocusChange(h: (focused: boolean) => void): Unsubscribe;          // EXISTANT (événement 'focus')
  onClosing(h: () => void | Promise<void>): Unsubscribe;              // NOUVEAU : dernière chance de nettoyage (≤ 2 s)
  onError(h: (e: EgenError) => void): Unsubscribe;                    // NOUVEAU
}
```

### 6.2 Correspondance entre modes

| État / événement | `native` (Single-SPA) | `embedded` (protocole v2) | `webcomponent` | `standalone` |
|---|---|---|---|---|
| `connecting` | `bootstrap` | `hello` → `connect` → `port` | `connectedCallback` | — |
| `ready` | fin de `mount` | `lifecycle.ready()` | `egen` posé + `ready()` | — |
| `active`/`hidden` | `mount`/activité de route | `visibility` | attribut/observer de visibilité | `document.visibilitychange` local |
| `onBeforeLeave` | `canLeave` du Shell (à ajouter côté Shell natif) | RPC `lifecycle.canLeave` | idem natif | `beforeunload` local |
| `closing` → `closed` | `unmount` | `bye` ou rupture du port (`CLOSED`) | `disconnectedCallback` | — |
| `failed` | erreur de chargement (`importDynamic`) | `TIMEOUT` poignée de main, version non supportée | erreur d'import | — |

**Constats d'appui `[CODE]`** : (a) Luigi n'a **aucun** hook de destruction (`03 §11`) — ESM a déjà `bye` et le cycle Single-SPA ; (b) `heartbeat` (`ping` 30 s) détecte un hôte/une app morte (`rpc.ts`) ; (c) en `embedded`, `closing` est **au mieux** : une iframe détruite ne laisse pas d'exécution garantie → ne jamais y mettre de logique de persistance critique.

### 6.3 Contrats de responsabilité
Le **Shell** : crée/détruit le conteneur, déclenche `canLeave`, décide du masquage. L'**app** : répond à `canLeave` dans un délai borné (`callTimeoutMs`, 10 s ; dépassement ⇒ le Shell **considère la sortie autorisée** `[PROPOSÉ]` pour ne jamais bloquer la navigation), libère ses ressources, ne bloque pas `closing` > 2 s. Le **SDK** : traduit les signaux propres à chaque mode en ces états.

---

## 7. Storage API (cahier §7.7) — `storage@1` `[PROPOSÉ]`, défaut non accordée (D-05)

**Constat** : Luigi délègue au Core un `localStorage` préfixé par **nom d'hôte** (`storage-helper.js`) ; en ESM embarqué, l'iframe a déjà son **propre stockage d'origine**. Un stockage délégué n'apporte une valeur que pour : (a) un **nettoyage géré par le Shell** (déconnexion, changement de tenant, révocation d'une app), (b) un état **partagé entre voies** (native/embarquée) pour une même app, (c) des navigateurs qui partitionnent le stockage d'iframes tierces.

```ts
export type StorageScope = 'session' | 'local';       // session : onglet ; local : persistant
export interface StorageAPI {
  area(scope: StorageScope): StorageArea;
}
export interface StorageArea {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;          // JSON seulement ; valeurs falsy ACCEPTÉES (≠ Luigi L4)
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}
```

- **Portée** : clé réelle = `egen:<tenantId>:<moduleName>:<scope>:<key>` ; l'app ne peut **ni lire ni énumérer** une autre app ou un autre tenant.
- **Plafonds proposés** : valeur ≤ 256 Kio, quota ≤ 1 Mio par app et par tenant ; dépassement ⇒ `QUOTA_EXCEEDED`.
- **Nettoyage** : à la déconnexion et au changement de tenant (`tenant` change) ; à la révocation de la capacité ; l'opérateur peut purger par app.
- **Interdits** : ne **jamais** y stocker jeton, secret ou donnée à protéger (le stockage navigateur n'est pas une frontière de sécurité) ; avertissement dans la documentation et dans `egen-embed-check`.
- **Natif** : `esm-state` (`createGlobalStore(name, initial, storageType)`) ; adapter pour appliquer la même clé.
- **Non-objectifs** : pas de synchronisation multi-onglets garantie (événement `storage` du navigateur, au mieux) ; pas de chiffrement.

---

## 8. Extensions API (cahier §7.8)

**Existant** `[CODE]` : `extensions@1` expose `list(slot)` ; la découverte est filtrée par la clé de grant `extensions.discover` (liste de slots, `esm-embed-host/src/table.ts:130`) et la contribution est **déclarative** (`manifest.extensions[]`, ≤ 20, `meta` ≤ 4 Kio, `iconUrl` même origine), approuvée par slot (`grants.extensions.contribute`), appliquée par `allowedContributions`. Slots du Core : `TOPBAR_SLOT`, `TOPBAR_NAV_SLOT`, `SHELL_RAIL_{LEFT,RIGHT,BOTTOM}_SLOT`, `STAGGERED_MENU_SLOT`, `TOOL_WINDOW_SLOTS`. Natif : `registerExtension`, `registerExtensionSlot`, `attach`, `detach`, `registerModal`, `registerWorkspace`, `registerToolWindow`, `registerNavBehavior`, `registerStaggeredMenuEntry`.

**Précision vérifiée `[CODE]`** (`EmbedExtensionDecl`, `types.ts:101-116`) : une contribution déclarée possède `name`, `slot`, `view?`, `order?`, `privileges?`, `featureFlag?`, `meta?` (≤ 4 Ko), `height?`. Sans `view` : contribution **déclarative** (seule `meta` est lue par le slot, ex. entrée de navigation) ; **avec `view`** : le Core affiche cette page de l'app **dans une iframe dédiée à l'intérieur du slot**, dont l'app peut changer la hauteur par `navigation.resize`. Les « widgets » et « panneaux » embarqués existent donc **déjà** sous cette forme ; ce qui manque est la **typologie** (ci-dessous), l'enregistrement dynamique et les slots `dashboard`/commandes.

### 8.1 Types de contributions `[PROPOSÉ]`

| Type | Rôle | Slot(s) | Remarque |
|---|---|---|---|
| `page` | route + entrée de navigation | `shell-rail-*`, `topbar-nav-slot` | déjà couvert par `route`/`placement` du manifeste |
| `widget` | vignette d'un tableau de bord | slot `dashboard` (à créer côté Shell) | embarqué : **déjà possible** via `view` + `height` + `resize` ; seul le slot manque |
| `action` / `command` | action nommée déclenchant un **événement** | `staggered-menu-slot`, palette de commandes (à créer) | pas de code exécuté par le Shell : publie `topic` (§5) |
| `panel` | panneau latéral / tool window | `tool-window-*` | ≈ `registerToolWindow` |
| `menu-entry` | entrée de menu contextuelle | slots de menu | `meta` borné |
| `contextual` | contribution liée à un contexte (ex. type d'objet affiché) | slot + `displayExpression` | évalué par `esm-expression-evaluator` côté Shell |

```ts
export interface ExtensionsAPI {
  list(slot: string): Promise<ExtensionInfo[]>;                  // EXISTANT
  register(decl: ExtensionDecl): Promise<ExtensionHandle>;       // NOUVEAU : contribution dynamique
  unregister(name: string): Promise<void>;                       // NOUVEAU
  setEnabled(name: string, enabled: boolean): Promise<void>;     // NOUVEAU
}
```

### 8.2 Règles
1. **Enregistrement** : déclaration validée (`validateExtensionDecls`) puis **croisée avec `grants.extensions.contribute`** ; slot non approuvé ⇒ rejet `DENIED`, conservé dans le journal.
2. **Visibilité** : `privileges` et `displayExpression` (existants côté natif) évalués **par le Shell** ; ce n'est qu'un contrôle UX (P6).
3. **Activation/désactivation** : `featureFlag`, `setEnabled`, retrait automatique à `bye`/révocation.
4. **Retrait** : toute contribution d'une app est retirée à sa fermeture ; une contribution dynamique ne survit pas à l'app.
5. **Plafonds** : ≤ 20 contributions/app (existant), `meta` ≤ 4 Kio.
6. **Le Shell rend** ; le SDK ne rend rien (P7).

---

## 9. Configuration API (cahier §7.9) — `config@1` (EXISTANT, défaut accordée)

| Catégorie (cahier) | Source | Statut |
|---|---|---|
| Publique / propre à l'app | `manifest.config` (≤ 8 Kio, rien de secret, `validateConfig`) | **EXISTANT** |
| Fournie par l'opérateur | `grants.config`/`config` dans `external-apps.json` (surcharge) | EXISTANT côté opérateur ; fusion à expliciter |
| Environnement | clés **fermées** exposées par le Shell (`environment: 'production'|'staging'|'development'`, `appBaseUrl`) | NOUVEAU (liste à valider, D-09) |
| Dynamique | événement `change` | EXISTANT (`config.change`) |
| Versionnée | `manifest.version` + `configVersion` | NOUVEAU |

```ts
export interface ConfigAPI {
  get<T = Record<string, unknown>>(): Promise<T>;                              // EXISTANT
  getValue<T>(path: string, fallback?: T): Promise<T>;                         // NOUVEAU (chemin pointé)
  environment(): Promise<{ name: string; appBaseUrl: string }>;               // NOUVEAU
  onChange(h: (cfg: Record<string, unknown>) => void): Unsubscribe;           // EXISTANT (événement change)
}
```

Priorité de fusion `[PROPOSÉ]` : **manifeste ← surcharge opérateur ← dynamique**. Les valeurs ne sont **jamais** des secrets. Un schéma optionnel (`configSchema`, JSON Schema) dans le manifeste permet à `egen-embed-check` de refuser une configuration incohérente avant publication — justification : éviter les erreurs d'opérateur (écart G3/E4 de la doc 08 sur des garde-fous inactifs).

---

## 10. Permissions et Capabilities API (cahier §7.10)

### 10.1 Cycle existant `[CODE]`
Déclaration (`manifest.capabilities`) → **négociation** (`negotiate`) → **droits effectifs** (`effectiveGrants` = demandé ∩ approuvé) → réponse `granted[]`/`denied[]` avec motifs → **vérification** à chaque appel (table de dispatch **fermée**, `UNKNOWN_CAPABILITY`/`DENIED`). Capacités retirées refusées avec motif (`REMOVED_CAPABILITIES`).

### 10.2 Extension `[PROPOSÉ]`

```ts
export interface CapabilityView {
  granted: ReadonlyArray<{ id: CapabilityId; version: number; config?: GrantConfig }>;   // EXISTANT
  denied:  ReadonlyArray<{ id: CapabilityId; reason: 'UNKNOWN' | 'VERSION' | 'NOT_APPROVED' | 'UNAVAILABLE' }>;   // EXISTANT (types.ts:26-29) : hors catalogue / version hôte insuffisante / pas de grant / hôte sans provider
  has(id: CapabilityId, method?: string): boolean;
  onRevoked(h: (id: CapabilityId, reason: string) => void): Unsubscribe;                  // NOUVEAU
}
```

- **Refus** : jamais silencieux (`DENIED` avec `capability`/`method`). **Pas** de demande de capacité *en cours d'exécution* : tout est fixé à la connexion (l'opérateur contrôle ; évite l'escalade par l'app).
- **Révocation** `[PROPOSÉ]` : l'opérateur retire un grant ⇒ l'hôte émet un événement `capability.revoked` puis coupe les appels concernés (`DENIED`) ; si la capacité est critique, `bye` + rechargement.
- **Traçabilité** `[PROPOSÉ]` : l'hôte appelle un `HostProviders.audit?(event)` optionnel (app, capacité, méthode, issue, durée, **sans payload**) — le Core décide de l'envoyer au journal d'audit.
- **Limites** : plafonds par app (`limits` approuvées) ; `RATE_LIMITED` puis coupure à 2×.
- **Interdit** : traiter un grant comme un droit métier. Les capacités décrivent **ce que l'app peut demander au Shell**, pas ce que l'utilisateur peut faire.
- **Levée de l'ambiguïté de vocabulaire** (E-5) : « *capability* » = capacité du **protocole SDK** ; les capacités de plateforme native (`session`, `camera`, `push`…) sont renommées dans la documentation **« platform features »** (D-04).

---

## 11. Localization API (cahier §7.11) — `locale@1` (EXISTANT : `get` + `change`, défaut accordée)

```ts
export interface LocaleAPI {
  get(): Promise<string>;                                        // EXISTANT (BCP 47)
  onChange(h: (tag: string) => void): Unsubscribe;               // EXISTANT
  set(tag: string): Promise<void>;                               // NOUVEAU — grant locale.write (≈ clientPermissions.changeCurrentLocale de Luigi)
  fallbackChain(): Promise<string[]>;                            // NOUVEAU (ex. ['fr-GA','fr','en'])
  format: {                                                       // pur, local, sans échange
    date(d: Date | number, o?: Intl.DateTimeFormatOptions): string;
    number(n: number, o?: Intl.NumberFormatOptions): string;
    relativeTime(v: number, unit: Intl.RelativeTimeFormatUnit): string;
  };
}
```

- Le **Shell est la source** de la langue active ; l'app qui appelle `set` ne fait qu'une **demande** (acceptée ou `DENIED`).
- Les **traductions de l'app** restent à l'app (i18next, etc.) ; le SDK ne distribue pas de ressources applicatives. Optionnel (P3) : `core(key)` pour quelques libellés communs du Shell (natif : `getCoreTranslation`).
- Formatage : `Intl` natif, avec la langue du Shell. Fuseau horaire : hors périmètre v1.
- Synchronisation : l'événement `change` est la **seule** voie ; l'app doit se ré-abonner après reconnexion.

---

## 12. Telemetry et Diagnostics API (cahier §7.12) — `telemetry@1` (EXISTANT, défaut accordée)

**Existant** `[CODE]` : `log(level, message ≤ 2000, data?)`, `metric(name ≤ 100, value, tags?)`.

```ts
export interface TelemetryAPI {
  log(level: 'debug'|'info'|'warn'|'error', message: string, data?: Record<string, unknown>): Promise<void>;   // EXISTANT
  metric(name: string, value: number, tags?: Record<string, string>): Promise<void>;                          // EXISTANT
  error(err: unknown, ctx?: Record<string, unknown>): Promise<void>;        // NOUVEAU : message + type + pile tronquée (≤ 4 Kio)
  trace<T>(name: string, fn: () => Promise<T>): Promise<T>;                 // NOUVEAU : mesure + corrélation (durée)
  health(status: 'ok'|'degraded'|'failing', detail?: string): Promise<void>;// NOUVEAU : état de fonctionnement
}
export interface DiagnosticSnapshot {                                       // NOUVEAU — LOCAL, aucun échange
  mode: EgenMode; protocol?: number; sdkVersion: string;
  granted: string[]; denied: Array<{id:string; reason:'UNKNOWN'|'VERSION'|'NOT_APPROVED'|'UNAVAILABLE'}>;
  limits: Limits; rttMs?: number; lastErrors: Array<{code:string; ts:number; capability?:string}>;
}
```

- **Confidentialité** : par défaut **aucune donnée personnelle** (message/pile tronqués, `data` limité à 8 Kio de JSON plat) ; l'opérateur règle `telemetry: { levels, sampleRate }` dans les grants ; le Shell peut **masquer** (`redact`) avant envoi.
- **Filtrage / contrôle** : plafonds de débit communs (`RATE_LIMITED`) ; attribution `moduleName` posée par le Shell.
- **Événements de lifecycle** : `onDiagnostic` (options de `connect`) reçoit les transitions d'états (§6) et les erreurs de protocole.
- **Journalisation Shell** : même `HostProviders.audit?` (§10) ; pas de stockage côté SDK.

---

## 13. Autres fonctionnalités retenues après étude

| Fonctionnalité | Origine | Décision |
|---|---|---|
| Intents | Luigi `navigateToIntent` | **Retenu** (§2, D-06), priorité « avancée » |
| Overlays | Luigi modale/drawer/split view | **Retenu** (§4.3) ; pilotage fin de la split view **non retenu** (D-07) |
| Messages corrélés (`request`) | Luigi `pathExists`/`getCurrentRoute` (corrélation) | Retenu dans Events |
| Gardes de sortie | Luigi `setDirtyStatus` | Retenu **en mode pull** (`canLeave`) |
| Anti-abus | absent chez Luigi | Retenu (limites existantes d'ESM) |
| Pré-chargement / view groups | Luigi | **Reporté** (performance ; natif = Single-SPA) |
| Recherche globale | Luigi `globalSearch` | **Non pertinent** pour le SDK (relève d'un slot Shell) |
| Paramètres utilisateur (`userSettings`) | Luigi | **Non pertinent** (préférences = source Shell ; risque de relais d'identité) |
| Cookies tiers | Luigi `_tpcCheck` | **À étudier** (D-10) |
| Accessibilité clavier (F6) | Luigi | **À étudier** (D-08) |
| `egen-embed-check` | ESM | Retenu : doit couvrir toutes les nouveautés |

## 14. Statut de chaque API du SDK

| API | Capacité | Existant | Étendu | Nouveau | Défaut accordée |
|---|---|---|---|---|---|
| Core (`connect`, `EgenApp`, erreurs) | — | `connectToEgen`, `EgenClient`, `ERROR_CODES` | `ConnectOptions` | `connect`, `require`, `diagnose`, nouveaux codes | — |
| Navigation | `navigation@1` | `report`, `navigate(path)`, `setTitle`, `resize`, `goto` | `navigate(options)` | `current`, `exists`, `back`, `canGoBack`, `intent`, `link` | oui |
| Context | `tenant@1`, `locale@1`, `context@1` | `tenant`, `locale` | — | `route`, `channel` | tenant/locale : oui ; context : non |
| UX | `notifications@1`, `dialogs@1`, `overlays@1` | `show`, `confirm` | `show` → handle | `alert`, `overlays`, `busy` | non |
| Events | `events@1` | `publish`, `subscribe` | `publish(options)` | `once`, `request`, `define` | non |
| Lifecycle | `lifecycle@1` | `ready`, `canLeave`, visibilité, focus | — | `onClosing`, `onError`, `state` | oui |
| Storage | `storage@1` | — | — | tout | non |
| Extensions | `extensions@1` | `list` + déclaratif | — | `register`, `unregister`, `setEnabled` | non |
| Configuration | `config@1` | `get`, `change` | — | `getValue`, `environment` | oui |
| Permissions | — | négociation, grants, `denied` | `has(id, method)` | `onRevoked`, audit | — |
| Localisation | `locale@1` | `get`, `change` | — | `set`, `fallbackChain`, `format` | `get` : oui ; `set` : non |
| Télémétrie | `telemetry@1` | `log`, `metric` | — | `error`, `trace`, `health` | oui |

Total des capacités du catalogue cible : **11 existantes + 3 nouvelles (`context@1`, `overlays@1`, `storage@1`) = 14**. Le catalogue actuel est un sous-ensemble strict du catalogue cible ; aucune capacité existante n'est modifiée de façon incompatible.
