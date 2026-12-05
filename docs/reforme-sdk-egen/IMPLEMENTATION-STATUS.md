# Suivi d'implémentation de la réforme du SDK

> Tenu à jour à chaque lot livré sur `main`. Référence du plan : `11-EGEN-SDK-Migration-and-Roadmap.md`.

| Lot | Contenu | État | Où |
|---|---|---|---|
| A2 | `sdkVersion` dérivé du `package.json` (E-1) | **Livré** | `esm-embed-client/src/version.ts`, `scripts/sync-sdk-version.mjs` |
| A3 | Référence d'API générée depuis le catalogue | **Livré** | `esm-embed-protocol/docs/CAPABILITIES.generated.md` (test anti-dérive) |
| B1 | Façade `@egen-civitas/sdk` (`connect`, `EgenApp`, `EgenError`, modes embarqué/autonome) | **Livré** | `packages/framework/sdk` |
| B2 | Codes d'erreur additionnels (repli `INTERNAL`) | **Livré** | `esm-embed-protocol/src/constants.ts` |
| B3 | Manifeste v2 additif | **Livré** | `esm-embed-protocol/src/manifest.ts` |
| B4 | Navigation étendue : `navigate(options)`, `current`, `exists`, `back`, `canGoBack`, `intent`, `link` | **Livré** | protocole, client, hôte (`performNavigate`), runtime autonome du SDK |
| B5 | Cycle de vie : états, `onBeforeLeave`, `onClosing` (≤ 2 s), `onError`, `onStateChange`, `host.close()`, `onDiagnostic` | **Livré** | client, hôte, SDK ; `closing` au mieux en iframe |
| B6 | Événements étendus : `meta.source` non falsifiable, `to`, `correlationId`, `v`, `on`, `once`, `request`/`respond`, `define`, bus de référence `createEventBus` | **Livré** | protocole, client, hôte, SDK (autonome) ; pont du Core dans `Frontend-esm-core` |
| B7 | Notifications : `NotificationHandle` (`closed`, `dismiss`), `action`, `dialogs.alert` | **Livré** (hôte, client, SDK) | l'affichage de `action`/`alert` et la fourniture de `closed`/`dismiss` restent à brancher dans l'interface du Core |
| B8 | Locale (`set`, `fallbackChain`, `format.*`) ; Config (`getValue`, `environment`) | **Livré** | protocole, client, hôte (`locales`, `defaultLocale`, `providers.environment`, `providers.locale.set`), SDK autonome ; branchement de `set`/`environment` dans le Core à faire |
| B9 | Télémétrie : `error`, `trace`, `health` ; politique opérateur (`levels`, `sampleRate`), plafonds (message 2000, pile 4096, contexte 8 Kio), masquage `redact` ; `diagnose()` enrichi (`rttMs`, `recentErrors`) | **Livré** | protocole (`telemetry.ts`), client, hôte, SDK autonome |
| A6 | Audit du Shell sans charge utile (`HostProviders.audit`) | **Livré** | hôte (`connection.ts`, `table.ts`), type `AuditEvent` |
| B10 | Adaptateurs : `@egen-civitas/sdk/react` (provider, hooks, navigation / état / garde de sortie / format), `@egen-civitas/sdk/vue` (plugin + composables), `@egen-civitas/sdk/browser` (bundle ESM autonome pour import map) | **Livré** | `packages/framework/sdk` ; exemples doc 10 §1, §2 et §4 exécutés dans les tests |
| B11 | CLI : `egen check-app` (natives G4 + embarquée + dépréciations + SEC-10), `egen manifest validate`, `egen create` (react, vue, vanilla — embarquée) | **Livré** | `packages/tooling/egen` (`src/commands/{check-app,manifest,create,cli-actions}.ts`, `templates/`) |
| B12 | `createTestShell` (modes `embedded` et `standalone`, `provide`, `emit.*`, `hostDown`, `advance`, `calls`) ; conformité `defineRuntimeConformance` exécutée sur les deux modes | **Livré** (partie sans navigateur) | `packages/framework/sdk/src/testing.ts` (`@egen-civitas/sdk/testing`), `createTestHost` étendu dans `esm-embed-testing` ; la fixture Playwright dépend d'A1 |
| A4 | Tests de types (`*.test-d.ts`, script `typescript` du SDK) + conformité multi-runtimes `defineRuntimeConformance` | **Livré** | `esm-embed-testing` (embarqué + runtime factice), `sdk` (autonome) |
| A5 | Décisions D-04 (vocabulaire *platform feature*) et D-15 (nouvelle façade) | **Livré** | doc 12 (journal), `esm-globals` (alias) |
| A1 | Clore le plan 18 : Playwright sur le simulateur et le Core, revue de sécurité, migration des apps pilotes | **À faire — hors de portée ici** | exige un navigateur réel (Playwright) et les apps pilotes ; à exécuter dans un environnement avec navigateurs |

## Règles de livraison
Travail directement sur `main` ; `pull` avant chaque `push` ; build, lint, tests, typescript, nommage, publint et attw verts avant push.

## Écarts assumés par rapport à la spécification
- **B6 — `subscribe`** reste l'API historique (charge utile seule) pour ne casser aucune app ; l'abonnement enveloppe (`EgenEvent`) s'appelle `events.on`. Les sujets sont **exacts** (pas de `RegExp`) : le filtrage a lieu côté Shell par grants à motifs.
- **B6 — `request`** : la réponse est publiée sur `topic.reply` ; en cas d'erreur du répondeur, la charge utile `{ egenError: { code, message } }` fait rejeter le demandeur avec une `EgenError`.
- **B6 — `to`** : le sujet reste gouverné par le grant `publish` ; `to` est validé (nom de module ou `shell`) et appliqué à la livraison par l'hôte.

- **B7 — `closed`** n'est jamais pendante : le Core la fournit (`NotificationShown.closed`) ; sinon l'hôte estime la fermeture à `timeoutMs` (6 s par défaut) ; sans événement du Shell (hôte ancien) le client fait de même ; connexion perdue ⇒ `api`. `dialogs.alert` n'est servie que si le Core la fournit (jamais simulée par un `confirm`).
- **B7 — `closed`/`dismiss` côté Core** : livré. `showSnackbar` (styleguide 7.7.0) renvoie un handle `{ closed, close() }` ; l'adaptateur `toNotificationShown` du Core le convertit pour l'hôte (`close` → `dismiss` ; `action` → `user`, `replaced` → `deduplicated`).
- **Intents (lot C4) — livré** : `expandIntentPath(gabarit, params, query?)` (protocole), `createTestHost({ intents })` et `createTestShell` (sert les `provides` du manifeste). Core : table `intents` de l'opérateur dans `external-apps.json` (figée dans le verrou, publiée dans `embed-apps.json`), manifestes v2 acceptés par l'outillage (parité testée avec le protocole), `navigation.intent` servie sur les pages (jamais en vue d'extension) → `/<route><chemin>`. Un intent n'est actif que si l'opérateur l'approuve et que le fournisseur le déclare. Doc : `docs/integration-apps/17` §5 quinquies.
- **Intents — paramètres (D-06b), livré** (protocole 0.14.0, sdk 0.11.0, hôte 0.12.3 ; Core `94725f8f` : outillage opérateur, `embed-apps.json` publie `query`, `resolveIntent` ne transporte que les paramètres déclarés) : `provides[].query` liste fermée des paramètres de requête acceptés. Règles : ≤ 20 noms `^[A-Za-z][A-Za-z0-9_.-]{0,63}$`, sans doublon (casse ignorée), jamais sensible (`DEFAULT_SENSITIVE_PARAMS` du protocole, source unique réutilisée par l'hôte, + `navigation.sensitiveParams` de l'app), jamais un nom déjà utilisé dans le chemin. À l'appel : valeurs texte non vide ou nombre, encodées ; absent/`null` omis ; autre type → `INVALID_ARGS`. Paramètre fourni mais ni dans le chemin ni dans `query` : écarté, listé dans `ignored` (`createTestShell` le signale dans `shell.warnings`). Requête déjà présente dans le gabarit : suite en `&` ; fragment `#…` conservé en fin.
- **B7/B8 — Core branché** : `action`, `dialogs.alert`, `locale.set`, `config.environment`, `navigation.exists`.
- **B7 — `action`** : le sujet doit être couvert par `events.publish` du grant approuvé (sinon `DENIED`) ; le Core publie le sujet en gardant l'app comme source (`meta.source`), jamais `shell`.
- **B7 — `show`** renvoie maintenant une poignée `{ id, displayed, closed, dismiss }` : l'ancien `{ displayed }` reste lisible, mais une égalité stricte sur l'objet complet ne l'est plus.

- **B8 — `locale.set`** est une demande : refusée (`DENIED`) sans `write: true` dans le grant **approuvé par l'opérateur** (une app ne peut pas se l'attribuer), non servie (`UNKNOWN_METHOD`) si le Core ne sait pas changer la langue. `format.*` utilise la langue du Shell mise en cache à la connexion (préchargement automatique de `locale.get` + `change`).
- **B8 — `config.environment`** : clés fermées `{ name, appBaseUrl }` (D-09) ; toute autre clé du fournisseur est supprimée, une valeur invalide donne `INTERNAL`. `getValue` est calculé côté client sur `config.get()` ; les chemins `__proto__`/`constructor`/`prototype` et les propriétés héritées sont refusés. La **versionnée** (`configVersion`) de la spec §10 n'est pas faite : elle dépend du manifeste v2 côté Shell.

- **A6 — audit** : les événements décrivent qui/quoi/résultat/durée (`connection.opened|closed`, `call`, `subscribe`), jamais les arguments, valeurs, sujets d'événements ni identifiants de toast (testé sur un secret injecté). Les appels refusés avant d'atteindre l'hôte (capacité non accordée côté client) ne sont pas visibles du Shell.
- **B9 — `error`/`trace`/`health`** : sans fournisseur dédié, l'hôte les ramène à `log`/`metric` ; les erreurs, avertissements et `health` ne sont jamais échantillonnés. `trace` est « au mieux » : un échec d'envoi ne change jamais le résultat de la fonction mesurée.
- **B9 — `diagnose()`** : la spec cite aussi les `limits` effectives ; la poignée de main ne les transmet pas, elles ne sont donc pas exposées (à traiter avec une évolution du protocole).

- **A4** : le contrat de runtime tolère `UNKNOWN_METHOD`/`DENIED` pour les méthodes **facultatives** (`locale.set`, `config.environment`, `dialogs.alert`…) — un Shell ne les sert que s'il sait les honorer — mais jamais un succès sur un appel invalide. Les tests de types sont des fichiers `*.test-d.ts` compilés par `tsc -p tsconfig.types.json` (sensibles aux régressions : vérifié par mutation).

- **B10 — `useEgenEvent`** (React et Vue) : `handler(payload, event)` — la charge utile en premier, comme `esm-embed-client/react`, l'événement complet (`meta.source`…) en second. L'erreur de `connect()` (ex. `required` refusée) est relancée au rendu en React (*error boundary*) et exposée par `useEgenError()` en Vue. Angular (doc 10 §3) et Web Component (§6) ne font pas partie de B10.

- **B11 — `check-app`** : les contrôles natifs s'appuient sur les conventions réelles du build (`name` → conteneur `var`, `browser`, `peerDependencies`, `main` exposé sous `./start`, `src/routes.json` ↔ exports de l'entrée, analyse syntaxique TypeScript sans exécuter le code ; un `export *` externe rend le verdict « incertain » : avertissement, pas erreur). Codes stables : `N-*` natif, `E-*` embarqué, `D-*` dépréciation, `S-*` sécurité. Sortie `--json`, `--strict` pour la CI.
- **B11 — `create`** : seul le mode `embedded` est disponible (les gabarits natif et Web Component demandent leurs apps de référence) ; les gabarits sont épinglés sur la version du SDK et de la CLI avec lesquelles ils ont été testés. Chaque gabarit est généré puis vérifié en test (`check-app` sans avertissement, JSON, TypeScript/TSX, SFC Vue) ; faute de navigateur et d'installation réseau dans ce test, ils ne sont pas **compilés** (`vite build`) en CI — à ajouter avec A1.

- **B12 — emplacement** : `createTestShell` vit dans `@egen-civitas/sdk/testing` et non dans `esm-embed-testing` (le SDK dépend déjà de ce dernier en test : l'inverse créerait un cycle) ; `esm-embed-testing` est pair facultatif du SDK.
- **B12 — `grant`/`revoke`/`openOverlays`** de la spec §6 ne sont **pas** livrés : le protocole négocie les droits à la poignée de main (aucune révocation à chaud) et n'a pas de notion d'overlay. Pour tester un autre plafond, créer un autre shell (`grants`). `provide` remplace à chaud une capacité déjà servie ; un fournisseur facultatif (`environment`, `locale.set`, `dialogs.alert`) se donne dans `providers` à la création.
- **B12 — `advance`** délègue à `advanceTimers` (ex. `vi.advanceTimersByTimeAsync`) ; sans lui, attente réelle. `calls` reprend `CallRecord` existant (`cap`, sans horodatage). En mode `standalone`, `emit`/`provide`/`hostDown` lèvent `UNSUPPORTED_IN_MODE` (aucun Shell simulé).

## Dette connue (hors périmètre des lots)
- `lint` : règles jest-dom non respectées dans `esm-embed-client/src/react.test.tsx` et `esm-embed-host/src/host.test.ts` (corrections automatiques refusées : elles changent la sémantique des tests).
- Core : `routeExists`, `intents`, notifications (`action`, `closed`/`dismiss`), `dialogs.alert`, `locale.set`, `config.environment` sont branchés (`esm-embed-app`).
