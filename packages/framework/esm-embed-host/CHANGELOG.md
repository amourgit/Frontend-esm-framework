# @egen-civitas/esm-embed-host

## 0.15.0

### Minor Changes

- 6e3d6cf: SSO silencieux : l'iframe visible passe une seule fois par l'entrée SSO de l'app (`?egen_return=`). Suppression de la sonde cachée et des trois rechargements (lenteur, clignotement, flux OIDC concurrents).

### Patch Changes

- Updated dependencies [6e3d6cf]
  - @egen-civitas/esm-embed-protocol@0.16.1

## 0.14.2

### Patch Changes

- 3eccd5a: fix(embed-host): la sonde silentSso recharge l'app une fois la chaîne OIDC terminée

  La chaîne peut traverser plusieurs documents (page relais → Keycloak → callback)
  et certaines apps posent la session en JS après le document final. Chaque `load`
  repoussait un reload et faisait clignoter l'iframe en pleine navigation : on attend
  désormais 1 s de silence puis on recharge trois fois, ce qui couvre aussi les sessions
  posées en JS après le document final.

## 0.14.1

### Patch Changes

- 6114392: fix(embed-host): la sonde silentSso recharge l'app jusqu'à la fin réelle de la chaîne OIDC

  La page relais (HTML auto-submit ou POST→redirect) déclenche un `load` avant que la
  session soit posée, et certaines apps la fixent en JS après le document final.
  Chaque `load` de la sonde recharge désormais l'app, puis deux reloads de rattrapage
  espacés une fois la chaîne silencieuse.

## 0.14.0

### Minor Changes

- 4c85656: SSO silencieux des apps embarquées (`auth.silentSso`, manifeste v2). L'app déclare un chemin
  interne qui démarre son propre flux OIDC silencieux (ex. `/oauth/openid/login?prompt=none`) ; le Shell
  le charge dans une iframe cachée au montage via la nouvelle option `silentSso` du host, puis recharge
  l'app une fois : une session Keycloak existante donne une session app sans UI, sinon l'app retombe sur
  sa page de login. Aucun jeton ne transite par le Core — l'identité vient toujours de Keycloak
  (règle d'or inchangée). `auth` est un champ réservé à `manifestVersion: 2` et validé comme chemin
  interne (query admise, jamais d'URL externe).

### Patch Changes

- Updated dependencies [4c85656]
  - @egen-civitas/esm-embed-protocol@0.16.0

## 0.13.1

### Patch Changes

- 3faa6fd: Correctif — la connexion d'une app embarquée lourde (Penpot) n'est plus abattue par l'événement `load` de l'iframe. Jusqu'ici chaque `load` rappelait `hello()`, qui ferme la connexion en cours : une app dont le script d'embarquement avait déjà terminé la poignée de main (cas de toute app lourde, `load` n'arrivant que plusieurs secondes après) se croyait connectée alors que l'hôte l'avait fermée ; ses rapports de navigation (`navigation.report`) étaient rejetés en silence, l'URL du Core ne suivait plus l'app, et chaque navigation du Core rechargeait l'iframe au lieu d'envoyer un `goto`.

  `HostConnection` gagne `frameLoaded()` (utilisé par `createEmbedHost` à la place de `hello()` sur `load`) : `load` n'abat jamais une connexion vivante et ne change jamais le nonce d'une poignée de main en cours (le client ne retient que le premier `hello`). Un nouveau document de l'iframe est détecté par sa propre sonde : un `probe` reçu alors que la connexion est établie ferme l'ancienne connexion et rouvre une poignée de main. `hello()` reste la poignée de main explicite (ferme et rouvre). Aucun changement de protocole ni de client : les SDK déjà embarqués (0.5 à 0.8) en profitent sans être republiés.

## 0.13.0

### Minor Changes

- 59b3f83: Retrait définitif du système tenant (ADR-21) : une instance EGEN est une unité d'exécution autonome. Supprimés : le paquet `esm-tenant`, `getTenantId`/`tenantHeaders`/`isMultiTenant`/`subscribeTenant`, l'en-tête `X-Tenant-ID`, les globales `egenTenant*` et `egenCtxTenantScoped`, les variables `EGEN_TENANT_*` et `EGEN_CTX_TENANT_SCOPED` (et leur préfixe public), la capacité `tenant` du protocole embed (`useEgenTenant`, `client.tenant`, `HostProviders.tenant`, option `tenant` du simulateur).

### Patch Changes

- Updated dependencies [59b3f83]
  - @egen-civitas/esm-embed-protocol@0.15.0

## 0.12.3

### Patch Changes

- b03b07a: Intents — paramètres de requête (D-06b). `provides[].query` : liste fermée (≤ 20 noms) des paramètres de requête que l'app fournisseuse accepte en plus du chemin ; refus à la validation d'un doublon, d'un paramètre sensible (`token`, `code`… et `navigation.sensitiveParams`) ou d'un nom déjà présent dans le chemin. `expandIntentPath(gabarit, params, query)` ne transporte que ces paramètres (valeurs encodées), écarte et liste les autres (`ignored`). `DEFAULT_SENSITIVE_PARAMS` et `isSensitiveParam` deviennent la source unique du protocole (l'hôte les réexporte). `createTestShell` sert `query` et signale les paramètres écartés dans `shell.warnings`.
- Updated dependencies [b03b07a]
  - @egen-civitas/esm-embed-protocol@0.14.0

## 0.12.2

### Patch Changes

- Updated dependencies [772b92a]
  - @egen-civitas/esm-embed-protocol@0.13.0

## 0.12.1

### Patch Changes

- 6e10d7e: Sécurité : le bouton `action` d'une notification est refusé (`DENIED`) si l'app n'a pas le droit `events.publish` sur son sujet. Auparavant seule la forme du sujet était validée : une app pouvait faire publier au Shell un sujet hors de ses droits.
- 1e5122b: Correctif : `navigation.exists` renvoyait toujours `true` lorsque `routeExists` est asynchrone (la promesse était convertie en booléen au lieu d'être attendue). Le résultat est maintenant celui de la promesse.

## 0.12.0

### Minor Changes

- ff2b3de: Audit du Shell (A6) : `HostProviders.audit` reçoit des événements SANS charge utile (`connection.opened|closed`, `call`, `subscribe` : module, capacité, méthode, résultat, durée). Télémétrie étendue (B9) : `telemetry.error`, `trace` (mesure sans gêner le résultat) et `health` ; politique opérateur du grant `telemetry` (`levels`, `sampleRate`, jamais d'échantillonnage des erreurs/health), plafonds de confidentialité (message 2000, pile 4096, détail 500, contexte 8 Kio), masquage `redact` par le Shell, repli sur `log`/`metric` pour un fournisseur plus ancien ; `diagnose()` expose `rttMs` et `recentErrors`.

### Patch Changes

- Updated dependencies [ff2b3de]
  - @egen-civitas/esm-embed-protocol@0.12.0

## 0.11.0

### Minor Changes

- 37a82ef: Locale et configuration étendues (B8), additives : `locale.set` (demande, grant `write` approuvé par l'opérateur), `locale.fallbackChain` (restreinte aux `locales` du manifeste), `locale.format.date/number/relativeTime` (local, dans la langue du Shell) ; `config.getValue(path, fallback)` (chemins protégés) et `config.environment()` (clés fermées `{ name, appBaseUrl }`, fournisseur optionnel `environment`). Helpers `buildFallbackChain` et `isLocaleTag`.

### Patch Changes

- Updated dependencies [37a82ef]
  - @egen-civitas/esm-embed-protocol@0.11.0

## 0.10.0

### Minor Changes

- 259cae8: Événements étendus (B6), additifs : `publish(topic, payload, { to, correlationId, v })`, abonnement enveloppe `events.on` (`EgenEvent` avec `meta.source` posé par le Shell, non falsifiable), `once`, `request`/`respond` (corrélation, délai 10 s, `TIMEOUT`), `define` (sujets typés validés localement). L'hôte applique le ciblage `to` et fournit le bus de référence `createEventBus`. Les fournisseurs et clients plus anciens restent compatibles (`source` vaut `unknown` sans `meta` du fournisseur ; `subscribe` historique inchangé).
- 186ccfa: Notifications et dialogues étendus (B7), additifs : `notifications.show` renvoie une poignée `{ id, displayed, closed, dismiss }` (`closed` : `user | timeout | api | deduplicated`, jamais pendante) ; `notifications.dismiss` ; action de toast `{ label, topic }` (le Shell publie `topic` sur le bus, aucun code exécuté) ; `dialogs.alert` (servie seulement si le Core la fournit, pas de `prompt`). Nouveau contrat fournisseur optionnel `NotificationShown` (`closed`, `dismiss`) et `dialogs.alert`.

### Patch Changes

- Updated dependencies [259cae8]
- Updated dependencies [186ccfa]
  - @egen-civitas/esm-embed-protocol@0.10.0

## 0.9.0

### Minor Changes

- bd63b5d: Cycle de vie (B5), additif : état commun (`connecting`, `ready`, `active`, `hidden`, `closing`, `closed`, `failed`, `standalone`), `lifecycle.onBeforeLeave` (plusieurs gardes, un garde défaillant ne bloque jamais), `onClosing` (≤ 2 s, au mieux en iframe), `onError`, `onStateChange`, alias `onVisibilityChange`/`onFocusChange` ; nouvelle méthode hôte → app `lifecycle.closing` et `host.close()` (fermeture ordonnée) ; `connect({ onDiagnostic })` et `app.state` dans le SDK ; visibilité locale en mode autonome.

### Patch Changes

- Updated dependencies [bd63b5d]
  - @egen-civitas/esm-embed-protocol@0.9.0

## 0.8.0

### Minor Changes

- 177a545: Navigation étendue (B4), additive : `navigate(to, options)` renvoie `{ status: 'done' | 'blocked' }` (replace, newTab, query, hash, relativeTo), nouvelles méthodes `current`, `exists`, `back`, `canGoBack`, `intent`, `link` ; l'hôte sert `current`/`back`/`canGoBack` par défaut et `exists`/`intent` via `routeExists`/`intents` ; garde de sortie (`canLeave`) avant de quitter l'app ; code `NOT_FOUND` sur route ou intent inconnu. Un Shell plus ancien répond `UNKNOWN_METHOD` pour les nouvelles méthodes.

### Patch Changes

- Updated dependencies [177a545]
  - @egen-civitas/esm-embed-protocol@0.8.0

## 0.7.1

### Patch Changes

- Updated dependencies [d74087b]
  - @egen-civitas/esm-embed-protocol@0.7.0

## 0.7.0

### Minor Changes

- b3c354a: Plus d'échec muet de la poignée de main.

  - **hôte** : un message de l'iframe dont le **nom de module** ne correspond pas à celui verrouillé côté Core, ou dont l'**origine** diffère de celle déclarée, est toujours ignoré (aucun changement de sécurité) mais est désormais signalé par un `console.warn` explicite (une fois par cause) qui nomme les deux valeurs et la correction (`yarn external:sync`, URL déclarée). Option `logger`. Les messages d'une autre fenêtre ou hors protocole restent ignorés sans bruit.
  - **client** : au dépassement du délai, `connectToEgen` écrit un avertissement qui liste les causes probables (nom du module, origines du Shell, URL déclarée, hôte v2) avec le nom et les origines utilisés. Option `log`. Aucun avertissement hors iframe ni en cas de connexion réussie.

## 0.6.0

### Minor Changes

- 8cb58ba: Contrat « page introuvable » : une app embarquée ne rend plus sa propre 404, elle la délègue au Shell.

  - **protocole** : méthode `navigation.notFound(path?)` (chemin interne ou aucun argument ; tout autre argument est rejeté) dans la capacité `navigation` existante (aucune nouvelle capacité, rétrocompatible).
  - **hôte** : option `onNotFound({ path })` de `createEmbedHost` ; le chemin est normalisé et débarrassé des paramètres sensibles, l'appel est limité en débit comme `report`. Sans callback : accepté, sans effet.
  - **client** : `egen.navigation.notFound(path?)`.
  - **testing** : le simulateur journalise `notFound` dans `calls`.

### Patch Changes

- Updated dependencies [8cb58ba]
  - @egen-civitas/esm-embed-protocol@0.6.0

## 0.5.0

### Minor Changes

- 721c7f8: Droits d'iframe négociés et voie unique SDK.

  - **protocole** : bloc `iframe` (`sandbox[]`, `allow[]`) dans la déclaration `egen-config.json` (demande) et dans le plafond approuvé ; listes blanches strictes (`IFRAME_SANDBOX_TOKENS`, `IFRAME_ALLOW_TOKENS`, jamais de `allow-top-navigation*`) ; `validateIframeRights`, `effectiveIframe` (demande ∩ plafond), `sanitizeIframeRights` ; `config` publique validée (≤ 8 Ko) ; `ApprovedGrants` accepte `iframe`. **Breaking** : `SUPPORTED_PROTOCOLS` ne contient plus que `2` (le protocole 1 / pont 1.1 est retiré) ; `negotiateProtocol(1)` → `null`.
  - **hôte** : option `iframe` (droits effectifs) qui étend le socle et pose les attributs `sandbox` et `allow`, avec revalidation par liste blanche. **Breaking** : l'option `sandbox` est remplacée par `iframe` ; l'option `legacy` et le pont 1.1 (`handleLegacy`, `legacySend`) sont retirés ; la poignée de main ne propose plus que le protocole 2.
  - **testing** : `createTestHost` accepte `manifestIframe` et expose `iframe` (droits effectifs) ; `egen-embed-check` valide la forme `iframe`, rappelle l'approbation requise et signale les permissions sensibles ; le simulateur applique les droits d'iframe.
  - **client** : documentation (les droits se demandent dans `egen-config.json`), le manifeste s'appelle désormais `egen-config.json`.

### Patch Changes

- 721c7f8: Retrait du paquet `@egen-civitas/esm-nextjs-utils` (pont 1.1 et script `egen-bridge.js`) : le SDK `esm-embed-client` est l'unique voie d'intégration d'une app embarquée. Les versions déjà publiées de `esm-nextjs-utils` doivent être marquées dépréciées sur npm (`npm deprecate`).
- Updated dependencies [721c7f8]
  - @egen-civitas/esm-embed-protocol@0.5.0

## 0.4.0

### Minor Changes

- 3300bac: Toasts partagés : le Core est l'afficheur, l'app notifie en temps réel sans doublon. Politique d'opérateur dans le grant `notifications` (`exclusive`, défaut vrai ; `rate`, défaut 10 par 10 s), `id` de dédoublonnage, réponse `{ displayed }`, anti-spam `RATE_LIMITED`. Client : `egen.notify(toast, local?)` (point d'entrée unique, repli local si le Core n'affiche pas), `egen.coreDisplaysNotifications`, hook `useEgenNotify`. Hôte : le fournisseur peut répondre `false` (doublon). Testing : hôte de test, conformité et vérificateur couvrent le modèle.
- b2d283e: Retrait radical de l'ancienne couche d'assistance par agent. Elle était trop rigide et sera reconstruite sur une base saine, selon la nouvelle architecture documentée dans le dépôt Core (dossier de documentation de l'intégration de l'agent).

  - **Packages supprimés** : les sept packages de l'ancienne couche (configuration, canal, contexte, événements, extensions, outils, façade). Le tag `pre-retrait-assistance-2026-11-25` conserve l'état précédent.
  - `esm-framework` : ne ré-exporte plus la façade de l'ancienne couche. **Rupture** pour tout consommateur qui l'importait via `esm-framework`.
  - `esm-styleguide` : le dossier `assistant/` est supprimé (orbe, robot 3D, scène Spline, saisie de prompt, fond d'érosion, modale « verre d'eau », audio), ainsi que les jetons CSS `--ui-*` dédiés à cette couche et les dépendances `three`, `@react-three/fiber`, `@splinetool/*`.
  - `esm-app-shell` : le pont des variables d'environnement de l'ancienne couche vers `window` est supprimé (configuration, gabarit `index.ejs`, bootstrap natif). Le garde-fou des ponts ne porte plus que sur `EGEN_TENANT_*`.
  - `rspack-config` : le préfixe de variable publique de l'ancienne couche est retiré de `PUBLIC_ENV_PREFIXES`.
  - `esm-embed-*` : la capacité d'outils pilotés par un agent est retirée du catalogue du SDK embed (protocole, hôte, client, simulateur et vérificateur de test).

### Patch Changes

- Updated dependencies [3300bac]
- Updated dependencies [b2d283e]
  - @egen-civitas/esm-embed-protocol@0.4.0

## 0.3.0

### Minor Changes

- 36eb684: **Changement incompatible : le SDK est recentré sur ce dont le Core est lui-même la source.** Retrait des capacités `session`, `permissions`, `theme` et `api` (identité, droits, thème et appels API viennent de Keycloak, des backends et du service de thèmes ; le Core ne les relaie pas, ce qui supprime une classe entière de failles). Retrait de `pickFields`, des chemins d'API, de `createFetchApiProvider`, des hooks `useEgenSession`/`useEgenTheme`, et de la session dans le pont 1.1. Une demande de capacité retirée est rejetée avec la raison et la voie à suivre (`REMOVED_CAPABILITIES`).

  Ajout de la capacité `extensions` (découverte des extensions d'un slot, grants `discover`/`contribute` par slot) et des contributions déclaratives `extensions[]` du manifeste (composants d'une app embarquée injectés dans les slots du Core), avec validation (`iconUrl` même origine, 4 Ko de meta) et `allowedContributions`. Hooks React `useEgenLocale`, `useEgenTenant`, `useEgenExtensions`.

### Patch Changes

- Updated dependencies [36eb684]
  - @egen-civitas/esm-embed-protocol@0.3.0

## 0.2.0

### Minor Changes

- 18cec62: Sécurité : `api.fetch` avec `path` est désormais **deny-by-default** (liste `paths` obligatoire dans le grant, normalisation anti-contournement : `..`, `%2e`, `//`…) pour qu'une app embarquée ne puisse pas appeler tout l'API du Core avec la session de l'utilisateur ; `negotiateCapabilities` ignore les entrées malformées ; tests de fuzz déterministes. Outillage : `egen-embed-check` (manifeste, capacités, `frame-ancestors`).

### Patch Changes

- Updated dependencies [18cec62]
  - @egen-civitas/esm-embed-protocol@0.2.0

## 0.1.0

### Minor Changes

- 744cd20: Nouveau paquet `esm-embed-host` (iframe sécurisée, poignée de main v2, grants appliqués, fournisseurs, `createFetchApiProvider`, navigation partagée, compatibilité du pont 1.1). Protocole : `pickFields`, refus `UNAVAILABLE`, réponse trop volumineuse signalée à l'appelant.

### Patch Changes

- Updated dependencies [10f0584]
- Updated dependencies [744cd20]
- Updated dependencies [cf9d90d]
  - @egen-civitas/esm-embed-protocol@0.1.0
