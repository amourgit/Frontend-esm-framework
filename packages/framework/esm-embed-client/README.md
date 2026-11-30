# @egen-civitas/esm-embed-client

SDK côté **application embarquée** (iframe) : connexion au Shell EGEN (protocole v2) et façades typées des capacités.
Spécification : `docs/integration-apps/17-sdk-embed-protocole-v2.md` du dépôt Core.

```ts
import { connectToEgen } from '@egen-civitas/esm-embed-client';

const egen = await connectToEgen({
  moduleName: '@civitas/esm-studio-app',          // = name de egen-config.json
  hostOrigins: ['https://egen.exemple.org'],       // origines explicites du Shell, jamais *
  capabilities: ['locale', 'events', 'notifications', 'extensions'],
});

if (egen.connected) {
  const locale = await egen.locale.get();          // langue de l'interface du Core
  await egen.events.publish('app.studio.saved', { id: 42 });
  await egen.notifications.show({ kind: 'success', title: 'Enregistré' });
  const nav = await egen.extensions.list('topbar-nav-slot'); // extensions disponibles (métadonnées)
}
```

**Ce que le SDK ne transporte PAS (règle d'or, doc 17 §2)** : identité/session, droits, thème, appels API. Le Core n'en est pas la source ;
l'app les obtient directement : jeton auprès de **Keycloak** (OIDC), droits via son jeton et son backend, thème via le service de thèmes.

- **Mode autonome** : hors du Core (ou hôte sans protocole v2, ou délai dépassé), `connected === false` ; les appels sont rejetés (`DENIED`), jamais d'exception synchrone. Testez `egen.has('theme')` pour dégrader proprement.
- **Toasts sans doublon** : le Core affiche les notifications de l'app, en temps réel, attribuées à elle. N'affichez pas les vôtres : un seul point d'entrée,

  ```ts
  await egen.notify({ kind: 'success', title: 'Enregistré', id: 'theme.saved' }, (t) => sonner.success(t.title)); // 2e argument : affichage local de repli
  {!egen.coreDisplaysNotifications && <Toaster />}   // ne rendre son toaster que si le Core ne s'en charge pas
  ```

  Core affiche seul (défaut) → envoyé au Core, `local` non appelé. Capacité non accordée ou client autonome → `local`. Politique `exclusive: false` de l'opérateur → les deux. Trop de toasts (`rate`) → abandonnés. React : `useEgenNotify(local)` → `{ notify, coreDisplays }`.
- **Moindre privilège** : un appel sur une capacité non accordée est rejeté localement. Les refus de négociation sont dans `egen.denied`.
- **Extensions** : `egen.extensions.list(slot)` / `onChange` (slots à approuver : grant `extensions.discover`). Pour *contribuer* un composant à un slot du Core, déclarer `extensions[]` dans `egen-config.json` (doc 17 §5 bis).
- **Navigation partagée, dans les deux sens** : `egen.navigation.bind(adaptateur)` fait tout, une seule fois pour toutes les apps. L'app décrit ses pages (`current`, `go`, `watch`, et au besoin `initial`, `isKnown`, `resolve`, `title`) ; le SDK annonce chaque page au Core (actualisation, retour/avance, lien partageable), applique ses `goto` sans écho, délègue au Core les pages inconnues (sa 404) et corrige l'URL du Core quand une page ne s'ouvre pas par lien. Retourne la fonction d'arrêt. Exemple Next.js, React, hash : voir les apps du Core (tweakcn, Character Factory, Penpot).
- **Apps routées par l'API History (la page est dans la query-string)** : `await egen.navigation.bindHistory()` suffit, sans aucun code d'adaptation. La page est le chemin **et** la query-string (ex. Penpot : toujours à la racine, `/?screen=workspace&file-id=…`). `pushState`/`replaceState` ne déclenchent aucun événement : le SDK les observe (comportement de l'app intact) plus `popstate`, et ouvre une page demandée par le Core en remplaçant l'entrée courante puis en déclenchant `popstate`. `ignoreParams` / `pageParams` écartent les paramètres qui ne définissent pas la page (zoom, panneau…) : les modifier n'est pas une navigation, et ils sont conservés quand le Core demande une page.
- **Page introuvable** : `await egen.navigation.notFound(path?)` signale au Core que l'app ne connaît pas `path` (omis = la page courante). Le Core affiche **sa** page 404, jamais celle de l'app : appelez-le au lieu de rendre votre propre 404 quand l'app est embarquée (`egen.connected`), et gardez votre 404 pour l'usage autonome.
- **Droits d'iframe** (`sandbox`, `allow`) : rien à appeler dans le SDK. L'app les **demande** dans son `egen-config.json` (`iframe: { sandbox: [...], allow: [...] }`), l'opérateur les approuve, le Core les applique à l'iframe ; ils sont invisibles pour l'app une fois accordés (doc 17 §7 bis).

## React

```tsx
import { EgenProvider, useEgenLocale, useEgenExtensions, useEgenEvent } from '@egen-civitas/esm-embed-client/react';

<EgenProvider options={{ moduleName, hostOrigins }} loading={<Spinner />}>
  <App />
</EgenProvider>
```

Développer sans le Core : voir `@egen-civitas/esm-embed-testing` (phase P4).
