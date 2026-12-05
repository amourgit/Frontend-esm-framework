# 10 — EGEN Developer SDK : exemples complets d'utilisation

> Annexe de [`EGEN_Developer_SDK_Specification_Complete.md`](EGEN_Developer_SDK_Specification_Complete.md).
> **⚠ Ces exemples illustrent une API SPÉCIFIÉE (`06`), pas une API implémentée.** Dans le code, les commentaires `// EXISTANT` désignent des appels qui existent aujourd'hui dans `esm-embed-client` (vérifiés, `04`), `// NOUVEAU` des appels **proposés**. Les exemples sont cohérents entre eux : même application fictive **`dossier-app`** (consultation de dossiers), mêmes noms de sujets (`app.dossier-app.*`), mêmes grants.
> **Aucun de ces exemples n'a été exécuté** : ils ne sont pas testables tant que le SDK n'existe pas. Seuls les appels `// EXISTANT` reposent sur du code vérifié.

## 0. Base commune

### 0.1 Manifeste de l'application (`egen-config.json`, servi à la racine de l'app)

```json
{
  "manifestVersion": 2,
  "name": "dossier-app",
  "version": "1.4.0",
  "title": "Dossiers",
  "description": "Consultation et suivi des dossiers.",
  "publisher": { "name": "CIVITAS", "contact": "support@example.org" },
  "integration": "embedded",
  "entry": { "kind": "iframe", "url": "https://dossiers.apps.example.org/" },
  "url": "https://dossiers.apps.example.org/",
  "route": "/dossiers",
  "technology": "react",
  "sdk": { "range": "^0.6.0" },
  "navigation": { "mode": "history", "basePath": "/dossiers", "sensitiveParams": ["token", "nir"] },
  "placement": { "rail": "left", "icon": "folder" },
  "capabilities": {
    "tenant": {}, "locale": {}, "navigation": {}, "config": {}, "telemetry": {}, "lifecycle": {},
    "notifications": {}, "dialogs": {},
    "events": { "publish": ["app.dossier-app.*"], "subscribe": ["core.*", "app.dossier-app.*"] },
    "context": { "read": ["core.*", "app.dossier-app.*"], "write": ["app.dossier-app.*"] },
    "overlays": {},
    "extensions": { "contribute": ["topbar-nav-slot"] }
  },
  "provides": [{ "intent": "dossier-open", "path": "/dossiers/:id", "query": ["onglet"] }],
  "locales": ["fr", "en"],
  "extensions": [{ "name": "dossier-quick-search", "slot": "topbar-nav-slot", "view": "/_egen/search", "height": 48, "order": 10, "meta": { "label": "Dossiers" } }],
  "iframe": { "sandbox": ["allow-downloads"], "allow": [] },
  "config": { "pageSize": 25 },
  "configSchema": { "type": "object", "properties": { "pageSize": { "type": "integer", "minimum": 5, "maximum": 100 } } }
}
```

Les champs `manifestVersion: 2`, `description`, `publisher`, `integration`, `entry`, `sdk`, `provides`, `locales`, `configSchema`, `context`, `overlays` sont **proposés** (`08 §2.2`) ; les autres existent (`04 §4.5`).

### 0.2 Approbation par l'opérateur (`external-apps.json`, extrait)

```json
{
  "embed": [{
    "manifest": "https://dossiers.apps.example.org/egen-config.json",
    "trust": "third-party",
    "grants": {
      "notifications": {}, "dialogs": {}, "overlays": {},
      "events":     { "publish": ["app.dossier-app.*"], "subscribe": ["core.*", "app.dossier-app.*"] },
      "context":    { "read": ["core.*", "app.dossier-app.*"], "write": ["app.dossier-app.*"] },
      "extensions": { "contribute": ["topbar-nav-slot"] }
    },
    "limits": { "requestsPerSecond": 50 },
    "config": { "pageSize": 50 }
  }],
  "intents": { "dossier-open": { "provider": "dossier-app" } }
}
```
Structure `embed[].manifest/grants/limits/config` : **EXISTANT** ; `trust`, `intents`, clés `context`/`overlays` : **proposés**. Droits effectifs = **demandé ∩ approuvé** (`effectiveGrants`) : ici `overlays` est demandé **et** approuvé → accordé.

### 0.3 Installation (commune)

```bash
npm install @egen-civitas/sdk            # NOUVEAU — façade
# Adaptateurs selon le framework (peers optionnels) :
#   React   : import { … } from '@egen-civitas/sdk/react'
#   Vue     : import { … } from '@egen-civitas/sdk/vue'
#   Svelte  : import { … } from '@egen-civitas/sdk/svelte'
#   Angular : npm install @egen-civitas/sdk-angular   # sous réserve D-11
# Aujourd'hui (EXISTANT) : npm install @egen-civitas/esm-embed-client @egen-civitas/esm-embed-protocol
```

### 0.4 En-têtes de sécurité recommandés pour une app embarquée (nginx)

```nginx
add_header Content-Security-Policy "frame-ancestors https://shell.example.org" always;   # seule origine autorisée à l'embarquer
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
```

---

## 1. Application React intégrée à ESM

```tsx
// src/main.tsx
import { createRoot } from 'react-dom/client';
import { EgenProvider, useEgen } from '@egen-civitas/sdk/react';        // EXISTANT : EgenProvider, useEgen (embed-client/react)
import { App } from './App';

const options = {
  moduleName: 'dossier-app',                                            // EXISTANT
  hostOrigins: ['https://shell.example.org'],                           // EXISTANT (obligatoire aujourd'hui)
  capabilities: ['tenant', 'locale', 'navigation', 'notifications', 'dialogs', 'events', 'context', 'overlays'], // EXISTANT + NOUVEAU (context, overlays)
  required: ['navigation'],                                             // NOUVEAU : échec explicite si refusée
};
createRoot(document.getElementById('root')!).render(
  <EgenProvider options={options} loading={<p>Connexion au Shell…</p>}>   {/* EXISTANT */}
    <App />
  </EgenProvider>,
);
```
```tsx
// src/App.tsx
import { useEgen, useEgenLocale, useEgenNotify } from '@egen-civitas/sdk/react';   // EXISTANT
export function App() {
  const egen = useEgen();                                   // EXISTANT : EgenClient / NOUVEAU : EgenApp
  const { value: locale } = useEgenLocale();                // EXISTANT
  const { notify } = useEgenNotify();                       // EXISTANT (notification locale si le Core ne l'affiche pas)
  return (
    <main lang={locale}>
      <p>Mode : {egen.mode}</p>                             {/* NOUVEAU : 'embedded' | 'standalone' … */}
      <button onClick={() => notify({ kind: 'success', title: 'Dossier enregistré' })}>Enregistrer</button>
    </main>
  );
}
```
- **Fonctionnement** : `EgenProvider` appelle `connect()`, attend la poignée de main (≤ 5 s), expose le client ; sans hôte → client autonome (`connected:false`, comportement vérifié).
- **Nettoyage** : démontage du provider ⇒ `app.close()` (`EgenClient.close`, EXISTANT) ; abonnements purgés.
- **Erreurs possibles** : `DENIED` (capacité non accordée), `TIMEOUT` (hôte absent/lent), `required` non satisfaite → l'erreur est levée par `connect` et capturée par une *error boundary*.

## 2. Application Vue intégrée à ESM `[NOUVEAU — adaptateur à créer ; Vue embarqué n'existe pas aujourd'hui]`

```ts
// src/main.ts
import { createApp } from 'vue';
import { createEgenPlugin } from '@egen-civitas/sdk/vue';               // NOUVEAU
import App from './App.vue';

createApp(App)
  .use(createEgenPlugin({ moduleName: 'dossier-app', hostOrigins: ['https://shell.example.org'],
                          capabilities: ['tenant', 'locale', 'navigation', 'notifications'] }))
  .mount('#app');
```
```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { useEgen, useEgenLocale, useEgenEvent } from '@egen-civitas/sdk/vue';   // NOUVEAU (composables)
const egen = useEgen();                       // ref réactif ; null jusqu'à la connexion
const locale = useEgenLocale();               // Ref<string>
useEgenEvent('core.session.expired', () => egen.value?.ux.notifications.show({ kind: 'warning', title: 'Session expirée' }));
</script>
<template><main :lang="locale">{{ egen?.mode }}</main></template>
```
Nettoyage : `useEgenEvent` se désabonne dans `onScopeDispose` ; le plugin appelle `close()` à `app.unmount()`. Erreurs : mêmes codes que React.

## 3. Application Angular intégrée à ESM `[NOUVEAU]`

```ts
// src/app/app.config.ts
import { ApplicationConfig } from '@angular/core';
import { provideEgenApp } from '@egen-civitas/sdk-angular';        // NOUVEAU — nom distinct de `provideEgen` (esm-angular-utils, voie native) pour éviter la collision (D-12)
export const appConfig: ApplicationConfig = {
  providers: [provideEgenApp({ moduleName: 'dossier-app', hostOrigins: ['https://shell.example.org'], capabilities: ['tenant','locale','navigation'] })],
};
```
```ts
// src/app/app.component.ts
import { Component, inject } from '@angular/core';
import { EgenService } from '@egen-civitas/sdk-angular';           // NOUVEAU
@Component({ selector: 'app-root', standalone: true, template: `<main [attr.lang]="egen.locale()">{{ egen.mode() }}</main>` })
export class AppComponent { egen = inject(EgenService); }          // signaux : locale(), tenant(), mode(), connected()
```
Nettoyage : `EgenService` s'enregistre sur `DestroyRef` ; `close()` à la destruction de l'injecteur racine. Erreurs : `connect` rejeté ⇒ `APP_INITIALIZER`/`provideAppInitializer` échoue et affiche l'état « non connecté ».

## 4. Application JavaScript native (sans bundler)

```html
<script type="importmap">{ "imports": { "@egen-civitas/sdk": "https://cdn.example.org/egen-sdk/0.6.0/index.js" } }</script>
<script type="module">
  import { connect } from '@egen-civitas/sdk';                      // NOUVEAU (EXISTANT : connectToEgen)
  const app = await connect({ moduleName: 'dossier-app', hostOrigins: ['https://shell.example.org'],
                              capabilities: ['locale', 'notifications'] });
  document.documentElement.lang = await app.locale.get();           // EXISTANT : locale.get
  app.locale.onChange((l) => (document.documentElement.lang = l));  // EXISTANT (événement change)
  window.addEventListener('pagehide', () => app.close());           // EXISTANT : close
</script>
```

## 5. Application iframe (embarquée)

C'est le **mode par défaut** pour une app externe. Elle est servie par son propre hébergeur avec les en-têtes du §0.4 ; elle publie `egen-config.json` (§0.1) ; l'opérateur l'approuve (§0.2). Le Shell crée l'iframe via `createEmbedHost` avec `sandbox="allow-scripts allow-same-origin allow-forms allow-popups"` + jetons approuvés (`allow-downloads`), `referrerpolicy="strict-origin-when-cross-origin"` (`host.ts:46-79` `[CODE]`). Du côté app, l'init est celle des exemples 1 à 4.
**Erreurs possibles** : origine de l'app ≠ origine déclarée ⇒ échec de poignée de main ; app **même origine que le Shell** avec `allow-scripts allow-same-origin` ⇒ avertissement hôte (sandbox sans effet) ; `frame-ancestors` absent ⇒ **un site tiers peut embarquer l'app** (SEC-10).

## 6. Application Web Component `[NOUVEAU — mode à créer]`

```json
{ "integration": "webcomponent", "entry": { "kind": "webcomponent", "url": "https://cdn.example.org/dossier-widget.js", "element": "dossier-widget" } }
```
```ts
// dossier-widget.ts
import type { EgenApp } from '@egen-civitas/sdk';
class DossierWidget extends HTMLElement {
  #app?: EgenApp; #off: Array<() => void> = [];
  set egen(app: EgenApp) {                       // posée par le Shell (comparable à wc.LuigiClient côté Luigi, mais typée)
    this.#app = app;
    this.#off.push(app.locale.onChange((l) => this.render(l)));
    app.lifecycle.ready();
  }
  connectedCallback() { this.attachShadow({ mode: 'open' }); this.render('fr'); }
  disconnectedCallback() { this.#off.forEach((f) => f()); this.#off = []; }   // nettoyage
  private render(locale: string) { this.shadowRoot!.innerHTML = `<p lang="${locale}">Dossiers</p>`; }
}
customElements.define('dossier-widget', DossierWidget);
```
Erreurs : élément déjà défini (`customElements.define` lève) ; `egen` non posée avant `connectedCallback` (le rendu doit tolérer l'absence). **Même realm que le Shell : aucune isolation** (`09 §1`) → réservé aux apps de première partie.

## 7. Application fonctionnant en mode standalone

```tsx
import { connect } from '@egen-civitas/sdk';
const app = await connect({ moduleName: 'dossier-app', hostOrigins: ['https://shell.example.org'], mode: 'auto', timeoutMs: 800 });
// app.mode === 'standalone' si aucun hôte n'a répondu (comportement EXISTANT : client autonome `connected:false`)
if (!app.connected) {
  await app.ux.notifications.show({ kind: 'info', title: 'Mode autonome' }).catch(() => {/* DENIED attendu */});
}
```
Dans ce mode : `navigation.navigate` → `history` local ; `storage` → `localStorage` local ; `notifications`/`dialogs` ⇒ `DENIED` (l'app doit prévoir un repli, comme `useEgenNotify(local)`, EXISTANT) ; `overlays` ⇒ `UNSUPPORTED_IN_MODE`. L'app **doit** donc fonctionner sans capacités « Shell ».

---

## 8. Application utilisant la navigation ESM

```ts
import { connect } from '@egen-civitas/sdk';
const app = await connect({ moduleName: 'dossier-app', hostOrigins: ['https://shell.example.org'], capabilities: ['navigation'] });

// EXISTANT : informer le Shell de la route interne et du titre
await app.navigation.report('/dossiers/42', { title: 'Dossier 42' });

// ÉTENDU : navigation avec options et résultat typé (NOUVEAU)
const r = await app.navigation.navigate('/dossiers/42', { query: { tab: 'documents' }, replace: false });
if (r.status === 'blocked') {
  // 'dirty-declined' : l'app courante a refusé de partir (lifecycle.canLeave) ; 'forbidden-by-shell' : route non autorisée
}

// NOUVEAU : tester une route avant d'y naviguer
if (await app.navigation.exists('/dossiers/42/audit')) { await app.navigation.navigate('/dossiers/42/audit'); }

// NOUVEAU : intent (résolu par le Shell via le registre opérateur) ; équivalent de navigateToIntent de Luigi
// `id` remplit « :id » du chemin ; `onglet` passe car l'app fournisseuse le déclare dans `provides[].query` → /dossiers/42?onglet=historique
// (tout autre paramètre, ex. `token`, est écarté)
await app.navigation.intent('dossier-open', { id: '42', onglet: 'historique' });

// EXISTANT : réagir à une navigation demandée par le Shell
const off = app.navigation.onGoto((path) => router.push(path));
// Nettoyage : off(); app.close();
```
**Erreurs possibles** : `INVALID_ARGS` (URL non interne : `https://…`, `//x`), `NOT_FOUND` (route inconnue), `RATE_LIMITED` (> 100 req/s), `DENIED` (capacité `navigation` non accordée ; par défaut elle l'est).

## 9. Application utilisant le contexte

```ts
// Lecture seule — EXISTANT
const { id: tenantId } = await app.context.tenant.get();
const off1 = app.context.tenant.onChange(({ id }) => resetCache(id));

// Route courante (NOUVEAU)
const route = await app.context.route.get();

// Contexte métier EXPLICITE, plafonné, non persistant (NOUVEAU) — grant context.{read,write} requis
const selection = app.context.channel<{ dossierId: string }>('app.dossier-app.selection');
await selection.set({ dossierId: '42' });                        // écrit sous app.dossier-app.* uniquement
const off2 = app.context.channel<{ id: string }>('core.activeCase')   // espace du Shell : lecture seule
  .subscribe((v, meta) => console.debug('contexte Shell', v, meta.source));
// Nettoyage : off1(); off2(); await selection.clear();
```
**Limites rappelées** : valeur JSON ≤ 8 Kio ; ≤ 50 canaux ; `core.*` en lecture seule ; **aucune identité ni droit** n'y transite (`06 §3`) — l'identité vient de Keycloak, directement, côté app. **Erreurs** : `DENIED` (motif non approuvé), `TOO_LARGE`, `INVALID_ARGS` (clé invalide).

## 10. Application publiant et consommant des événements

```ts
// Typage + validation locale (NOUVEAU)
const Selected = app.events.define<{ dossierId: string }>('app.dossier-app.selected', {
  version: 1, validate: (p): p is { dossierId: string } => typeof (p as any)?.dossierId === 'string',
});

// Publier (EXISTANT : publish(topic, payload) ; grant publish: ["app.dossier-app.*"])
await app.events.publish(Selected.topic, { dossierId: '42' }, { v: 1 });

// S'abonner (EXISTANT : abonnement ; grant subscribe: ["core.*", …])
const off = app.events.subscribe<{ reason: string }>('core.session.expired', (e) => {
  console.warn('source posée par le Shell :', e.meta.source, e.payload);          // meta NOUVEAU
});

// Requête/réponse corrélée avec délai (NOUVEAU)
const out = await app.events.request<{ id: string }, { found: boolean }>('app.dossier-app.lookup', { id: '42' }, { timeoutMs: 3000 });
// Nettoyage : off(). Les abonnements sont purgés à la fermeture (bye).
```
**Erreurs** : `DENIED` (sujet hors grant : ex. publier `core.x`), `TIMEOUT` (pas de réponse sous 3 s), `RATE_LIMITED` (> 1 000 évt/s), `INVALID_ARGS` (sujet non conforme `[a-z0-9._-]`). Ce bus est le **Shell Event Bus** : éphémère, non relié au backend (`06 §5.3`).

## 11. Application affichant une notification

```ts
// EXISTANT
await app.ux.notifications.show({ kind: 'success', id: 'dossier-saved', title: 'Dossier enregistré', timeoutMs: 4000 });

// ÉTENDU (NOUVEAU) : handle de fermeture + action routée par le bus d'événements
const h = await app.ux.notifications.show({
  kind: 'warning', title: 'Dossier verrouillé', subtitle: 'Modifié par un autre utilisateur',
  action: { label: 'Ouvrir', topic: 'app.dossier-app.open-locked' },
});
const reason = await h.closed;                     // 'user' | 'timeout' | 'api' | 'deduplicated'
```
Contraintes **déjà imposées** : `title ≤ 200`, `subtitle ≤ 500`, `timeoutMs ≤ 60 000`, `id` `[A-Za-z0-9._:-]{1,100}`, **dédoublonnage 5 s** par app + `id`. Si le Core ne l'affiche pas (doublon) : `deduplicated`. **Erreurs** : `DENIED` (capacité non accordée) ⇒ prévoir un repli local (`useEgenNotify(local)` EXISTANT), `INVALID_ARGS`, `RATE_LIMITED`.

## 12. Application ouvrant une modale

```ts
// Depuis l'app « dossier-app » (NOUVEAU — capacité overlays)
const handle = await app.ux.overlays.open<{ confirmed: boolean }>({
  path: '/dossiers/42/confirm-archive',    // route INTERNE d'une app approuvée
  mode: 'modal', size: 'm', title: 'Archiver le dossier', dismissible: true,
});
const res = await handle.result;           // TOUJOURS résolue : { closedBy, value? }
if (res.closedBy === 'self' && res.value?.confirmed) await archive('42');
```
```ts
// Depuis la page ouverte DANS l'overlay (même app ou app approuvée) :
const cur = await app.ux.overlays.current();        // { id, mode: 'modal' } ou null
await app.ux.overlays.closeCurrent({ confirmed: true });   // ferme et renvoie la valeur
```
Pour une simple question oui/non sans route dédiée, préférer **`dialogs.confirm`** (EXISTANT) :
```ts
const ok = await app.ux.dialogs.confirm({ title: 'Archiver ?', message: 'Cette action est réversible.', danger: false }); // boolean
```
**Erreurs** : `DENIED` (`overlays` non accordée), `NOT_FOUND`/`INVALID_ARGS` (route non interne), `QUOTA_EXCEEDED` (déjà un overlay de ce mode), `UNSUPPORTED_IN_MODE` (standalone). Le Shell **attribue** l'overlay à l'app (« de la part de dossier-app », SEC-07).

## 13. Application déclarant des extensions

Déclaration **statique** (EXISTANT, dans le manifeste, voir §0.1) : `extensions[]` avec `slot`, `view`, `height`, `meta`. L'opérateur doit approuver le slot (`grants.extensions.contribute: ["topbar-nav-slot"]`) ; sinon la contribution est **écartée** (`allowedContributions`).

```ts
// Vue de l'extension (page /_egen/search de l'app) : l'app règle la hauteur — EXISTANT
await app.navigation.resize(48);

// Découverte des extensions attachées à un slot du Core — EXISTANT (grant extensions.discover)
const items = await app.extensions.list('topbar-nav-slot');

// Contribution dynamique (NOUVEAU) — même contrôle d'approbation
const h = await app.extensions.register({ name: 'dossier-badge', slot: 'topbar-nav-slot', view: '/_egen/badge', height: 32 });
await app.extensions.setEnabled('dossier-badge', false);   // désactiver sans retirer
await app.extensions.unregister('dossier-badge');
```
Retrait automatique de toutes les contributions à la fermeture de l'app. **Erreurs** : `DENIED` (slot non approuvé), `INVALID_ARGS` (`name` hors `[a-z0-9-]`, `meta` > 4 Kio, plus de 20 contributions).

## 14. Application demandant des capacités

```ts
const app = await connect({
  moduleName: 'dossier-app', hostOrigins: ['https://shell.example.org'],
  capabilities: [
    'tenant', 'locale', 'navigation',                                  // accordées par défaut (EXISTANT : defaultGrant)
    { id: 'events', version: 1 },                                      // CapabilityRequest { id, version } (EXISTANT, types.ts:21-24) ; la CONFIGURATION (motifs publish/subscribe) vient du manifeste et de l'approbation, pas de l'appel
    'overlays',                                                         // NOUVEAU : non accordée par défaut
  ],
  required: ['navigation'],                                             // NOUVEAU : connect() rejette si refusée
});

app.capabilities.denied.forEach((d) => console.info('refusée :', d.id, d.reason));   // EXISTANT : denied ; reason ∈ UNKNOWN | VERSION | NOT_APPROVED | UNAVAILABLE
if (!app.has('overlays')) { /* repli : dialogs.confirm ou navigation vers une page complète */ }
const off = app.capabilities.onRevoked((id, reason) => { /* NOUVEAU : l'opérateur a retiré un droit */ });
```
**Rappel** : droits effectifs = demandé ∩ approuvé ; **aucune demande en cours d'exécution** ; un grant **n'est pas** un droit métier (`06 §10`). Capacités retirées (`session`, `permissions`, `theme`, `api`) : refusées avec motif (EXISTANT, `REMOVED_CAPABILITIES`).

## 15. Application gérant ses erreurs et son lifecycle

```ts
import { connect, EgenError } from '@egen-civitas/sdk';

let dirty = false;
const app = await connect({ moduleName: 'dossier-app', hostOrigins: ['https://shell.example.org'],
                            capabilities: ['lifecycle', 'telemetry', 'notifications'],
                            onDiagnostic: (e) => console.debug('[egen]', e) });

await app.lifecycle.ready();                                                     // EXISTANT
const offLeave  = app.lifecycle.onBeforeLeave(async () => !dirty);              // EXISTANT côté protocole (canLeave) ; enregistrement NOUVEAU
const offVis    = app.lifecycle.onVisibilityChange((v) => (v ? resumePolling() : pausePolling()));   // EXISTANT (événement visibility)
const offClose  = app.lifecycle.onClosing(async () => { await flushDraftLocally(); });                // NOUVEAU : ≤ 2 s, au mieux
const offError  = app.lifecycle.onError((e) => app.telemetry.error(e));                              // NOUVEAU

try {
  await app.ux.notifications.show({ kind: 'info', title: 'Prêt' });
} catch (e) {
  if (e instanceof EgenError) {
    switch (e.code) {
      case 'DENIED':       /* repli local */ break;
      case 'TIMEOUT':      /* réessayer si e.retryable */ break;
      case 'RATE_LIMITED': /* ralentir */ break;
      case 'CLOSED':       /* l'hôte a fermé : arrêter proprement */ break;
      default:             await app.telemetry.log('error', e.message, { code: e.code });   // EXISTANT : telemetry.log
    }
  } else throw e;
}

console.table(app.diagnose());   // NOUVEAU : mode, protocole, droits, limites, RTT, dernières erreurs — local uniquement
// Nettoyage : offLeave(); offVis(); offClose(); offError(); app.close();
```
**Comportements à connaître** : si l'app ne répond pas à `canLeave` dans 10 s, le Shell **autorise** la sortie (`06 §6.3`) ; en `embedded`, `onClosing` n'est **pas garanti** (iframe détruite) : ne jamais y placer de persistance critique ; un `bye` ou la rupture du port rend tous les appels `CLOSED`.

---

## 16. Matrice de couverture des exemples demandés

| # | Exemple demandé (cahier §13) | Où |
|---|---|---|
| 1 | React | §1 |
| 2 | Vue | §2 |
| 3 | Angular | §3 |
| 4 | JavaScript natif | §4 |
| 5 | iframe | §5 |
| 6 | Web Component | §6 |
| 7 | standalone | §7 |
| 8 | navigation | §8 |
| 9 | contexte | §9 |
| 10 | événements | §10 |
| 11 | notification | §11 |
| 12 | modale | §12 |
| 13 | extensions | §13 |
| 14 | capacités | §14 |
| 15 | erreurs et lifecycle | §15 |

Svelte n'a pas d'exemple dédié ici ; son adaptateur est spécifié (`07 §3`) et son gabarit en `08 §4`. Les exemples pour **Svelte** seront ajoutés avec l'adaptateur (non démontré dans cette mission).
