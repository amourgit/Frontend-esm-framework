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
| B9 | Télémétrie (`error`, `trace`, `health`) | À faire | |
| B10 | Adaptateurs React / Vue | À faire | |
| B11 | CLI | À faire | |
| B12 | `createTestShell` | À faire | |
| A1, A4–A6 | Reste du lot A | À faire | |

## Règles de livraison
Travail directement sur `main` ; `pull` avant chaque `push` ; build, lint, tests, typescript, nommage, publint et attw verts avant push.

## Écarts assumés par rapport à la spécification
- **B6 — `subscribe`** reste l'API historique (charge utile seule) pour ne casser aucune app ; l'abonnement enveloppe (`EgenEvent`) s'appelle `events.on`. Les sujets sont **exacts** (pas de `RegExp`) : le filtrage a lieu côté Shell par grants à motifs.
- **B6 — `request`** : la réponse est publiée sur `topic.reply` ; en cas d'erreur du répondeur, la charge utile `{ egenError: { code, message } }` fait rejeter le demandeur avec une `EgenError`.
- **B6 — `to`** : le sujet reste gouverné par le grant `publish` ; `to` est validé (nom de module ou `shell`) et appliqué à la livraison par l'hôte.

- **B7 — `closed`** n'est jamais pendante : le Core la fournit (`NotificationShown.closed`) ; sinon l'hôte estime la fermeture à `timeoutMs` (6 s par défaut) ; sans événement du Shell (hôte ancien) le client fait de même ; connexion perdue ⇒ `api`. `dialogs.alert` n'est servie que si le Core la fournit (jamais simulée par un `confirm`).
- **B7 — `show`** renvoie maintenant une poignée `{ id, displayed, closed, dismiss }` : l'ancien `{ displayed }` reste lisible, mais une égalité stricte sur l'objet complet ne l'est plus.

- **B8 — `locale.set`** est une demande : refusée (`DENIED`) sans `write: true` dans le grant **approuvé par l'opérateur** (une app ne peut pas se l'attribuer), non servie (`UNKNOWN_METHOD`) si le Core ne sait pas changer la langue. `format.*` utilise la langue du Shell mise en cache à la connexion (préchargement automatique de `locale.get` + `change`).
- **B8 — `config.environment`** : clés fermées `{ name, appBaseUrl }` (D-09) ; toute autre clé du fournisseur est supprimée, une valeur invalide donne `INTERNAL`. `getValue` est calculé côté client sur `config.get()` ; les chemins `__proto__`/`constructor`/`prototype` et les propriétés héritées sont refusés. La **versionnée** (`configVersion`) de la spec §10 n'est pas faite : elle dépend du manifeste v2 côté Shell.

## Dette connue (hors périmètre des lots)
- `lint` : règles jest-dom non respectées dans `esm-embed-client/src/react.test.tsx` et `esm-embed-host/src/host.test.ts` (corrections automatiques refusées : elles changent la sémantique des tests).
- Les capacités du Core (providers `routeExists`, `intents`) restent à brancher côté `Frontend-esm-core`.
