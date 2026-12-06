// Essai jetable (a) — Phase 0 : retrait à chaud avec single-spa (unregisterApplication / unloadApplication).
// Exécution : node essai-a-unregister.mjs   (depuis la racine du framework, après `yarn install`)
// Valide : (1) la fonction existe, (2) une app montée est démontée puis retirée,
//          (3) un nom inconnu LÈVE une erreur (donc `unregisterApp` doit l'ignorer), (4) on peut réenregistrer le même nom.
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/page', pretendToBeVisual: true });
for (const k of ['window', 'document', 'CustomEvent', 'HTMLElement', 'Event', 'history', 'location', 'navigator']) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
const sp = await import('single-spa');
const log = [];
const lifecycles = (id) => ({
  bootstrap: async () => log.push(`${id}:bootstrap`),
  mount: async () => log.push(`${id}:mount`),
  unmount: async () => log.push(`${id}:unmount`),
  unload: async () => log.push(`${id}:unload`),
});
const results = {};
results.exports = { unregisterApplication: typeof sp.unregisterApplication, unloadApplication: typeof sp.unloadApplication };

sp.registerApplication({ name: 'demo-page-0', app: async () => lifecycles('demo'), activeWhen: () => true });
sp.start();
await new Promise((r) => setTimeout(r, 200));
results.mountedBefore = sp.getMountedApps();

await sp.unregisterApplication('demo-page-0');
results.mountedAfter = sp.getMountedApps();
results.appNamesAfter = sp.getAppNames();

try { await sp.unregisterApplication('inconnu'); results.unknownName = 'pas d’erreur'; }
catch (e) { results.unknownName = 'erreur levée : ' + e.message.slice(0, 80); }

sp.registerApplication({ name: 'demo-page-0', app: async () => lifecycles('demo2'), activeWhen: () => true });
await sp.triggerAppChange();
results.reRegistered = sp.getMountedApps();
results.log = log;
console.log(JSON.stringify(results, null, 2));
const ok = results.exports.unregisterApplication === 'function' && results.mountedBefore.includes('demo-page-0')
  && !results.appNamesAfter.includes('demo-page-0') && results.unknownName.startsWith('erreur') && results.reRegistered.includes('demo-page-0');
console.log(ok ? 'ESSAI (a) : CONCLUANT' : 'ESSAI (a) : NON CONCLUANT');
process.exit(ok ? 0 : 1);
