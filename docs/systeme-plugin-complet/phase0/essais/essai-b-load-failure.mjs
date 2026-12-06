// Essai jetable (b) — Phase 0 : un échec de CHARGEMENT d'une app (pas seulement de rendu) reste-t-il confiné ?
// Prérequis : Node >= 20, `npx playwright install chromium`, le Core servi (ex. `yarn start` ou serve-prod) sur CORE_URL.
// Usage :  CORE_URL=http://localhost:8080 TARGET=esm-ui-kit-app MODE=404 node essai-b-load-failure.mjs
//   TARGET : sous-chaîne de l'URL du bundle à saboter (une app NON critique)      MODE : 404 | syntax | hang
// Verdict : CONFINÉ si la page reste vivante (conteneur d'apps présent), qu'aucune erreur fatale ne s'affiche,
//           et que les bundles des AUTRES apps se chargent. Sinon NON CONFINÉ => ajouter un confinement dans FW-17 (ADR-02).
import { chromium } from 'playwright';

const CORE_URL = process.env.CORE_URL ?? 'http://localhost:8080';
const TARGET = process.env.TARGET ?? 'esm-ui-kit-app';
const MODE = process.env.MODE ?? '404';
const APPS_CONTAINER = process.env.APPS_CONTAINER ?? '#egen-apps-container';

const browser = await chromium.launch();
const page = await browser.newPage();
const pageErrors = []; const consoleErrors = []; const loaded = new Set(); let sabotaged = 0;
page.on('pageerror', (e) => pageErrors.push(String(e.message).slice(0, 200)));
page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text().slice(0, 200)));
page.on('response', (r) => { if (/\.js(\?|$)/.test(r.url()) && r.ok()) loaded.add(r.url()); });

await page.route(new RegExp(`${TARGET}.*\\.js`), async (route) => {
  sabotaged++;
  if (MODE === '404') return route.fulfill({ status: 404, body: 'introuvable' });
  if (MODE === 'syntax') return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'this is not valid javascript ((' });
  if (MODE === 'hang') return new Promise(() => {});           // jamais résolue : teste le délai de chargement
  return route.continue();
});

await page.goto(CORE_URL, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(Number(process.env.WAIT_MS ?? 15000));

const verdict = {
  mode: MODE, target: TARGET, sabotagedRequests: sabotaged,
  appsContainerPresent: (await page.locator(APPS_CONTAINER).count()) > 0,
  otherBundlesLoaded: [...loaded].filter((u) => !u.includes(TARGET)).length,
  fatalScreenVisible: (await page.getByText(/erreur fatale|fatal error|impossible de démarrer/i).count()) > 0,
  pageErrors: pageErrors.slice(0, 5), consoleErrors: consoleErrors.slice(0, 5),
};
verdict.confined = sabotaged > 0 && verdict.appsContainerPresent && !verdict.fatalScreenVisible && verdict.otherBundlesLoaded > 0;
console.log(JSON.stringify(verdict, null, 2));
console.log(verdict.confined ? 'ESSAI (b) : CONFINÉ' : (sabotaged === 0 ? 'ESSAI (b) : INVALIDE (aucune requête interceptée : corriger TARGET)' : 'ESSAI (b) : NON CONFINÉ'));
await browser.close();
process.exit(verdict.confined ? 0 : 1);
