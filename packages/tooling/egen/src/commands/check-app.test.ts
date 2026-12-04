import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkApp, containerName, hasErrors } from './check-app';

const dirs: string[] = [];
function project(files: Record<string, string | object>): string {
  const dir = mkdtempSync(join(tmpdir(), 'egen-check-'));
  dirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return dir;
}
afterEach(() => (dirs.length = 0));

const nativePkg = { name: '@egen/esm-demo-app', browser: 'dist/egen-esm-demo-app.js', main: 'src/index.ts', peerDependencies: { react: '*' } };
const codes = (r: Awaited<ReturnType<typeof checkApp>>, level?: string) => r.issues.filter((i) => !level || i.level === level).map((i) => i.code);

describe('check-app — app native (liste G4)', () => {
  it('une app conforme passe sans erreur', async () => {
    const dir = project({
      'package.json': nativePkg,
      'src/index.ts': "export const homepage = () => null;\nexport function modal() {}\nexport * from './more';",
      'src/more.ts': 'export const extra = 1;',
      'src/routes.json': { pages: [{ name: 'home', component: 'homepage' }], modals: [{ name: 'm', component: 'modal' }], extensions: [{ name: 'x', component: 'extra' }] },
    });
    const r = await checkApp({ dir });
    expect(r.kinds).toEqual(['native']);
    expect(hasErrors(r.issues)).toBe(false);
  });

  it('nom absent, invalide, ou dont le conteneur var n’est pas un identifiant', async () => {
    expect(codes(await checkApp({ dir: project({ 'package.json': { ...nativePkg, name: undefined }, 'src/index.ts': '' }) }), 'error')).toContain('N-NAME');
    expect(codes(await checkApp({ dir: project({ 'package.json': { ...nativePkg, name: 'Mon App' }, 'src/index.ts': '' }) }), 'error')).toContain('N-NAME');
    expect(codes(await checkApp({ dir: project({ 'package.json': { ...nativePkg, name: '@acme/mon.app' }, 'src/index.ts': '' }) }), 'error')).toContain('N-VAR');
    expect(containerName('@egen/esm-demo-app')).toBe('_egen_esm_demo_app');
  });

  it('browser, peerDependencies et ./start (main) obligatoires ; entrée introuvable', async () => {
    const r = await checkApp({ dir: project({ 'package.json': { name: 'demo-app' } }) });
    expect(codes(r, 'error')).toEqual(expect.arrayContaining(['N-BROWSER', 'N-PEER', 'N-START']));
    const missing = await checkApp({ dir: project({ 'package.json': nativePkg }) });
    expect(missing.issues.find((i) => i.code === 'N-START')?.message).toContain('introuvable');
    const notJs = await checkApp({ dir: project({ 'package.json': { ...nativePkg, browser: 'dist/app.mjs' }, 'src/index.ts': '' }) });
    expect(codes(notJs, 'error')).toContain('N-BROWSER');
  });

  it('routes.json : JSON invalide, doublons, composants manquants dans l’entrée', async () => {
    const bad = await checkApp({ dir: project({ 'package.json': nativePkg, 'src/index.ts': '', 'src/routes.json': '{ pas du json' }) });
    expect(codes(bad, 'error')).toContain('N-ROUTES');
    const dup = await checkApp({
      dir: project({ 'package.json': nativePkg, 'src/index.ts': 'export const a = 1;', 'src/routes.json': { pages: [{ name: 'p', component: 'a' }, { name: 'p', component: 'a' }, { component: 'a' }] } }),
    });
    expect(dup.issues.filter((i) => i.code === 'N-ROUTES').map((i) => i.message)).toEqual(expect.arrayContaining([expect.stringContaining('en double'), expect.stringContaining('« name » est obligatoire')]));
    const missing = await checkApp({ dir: project({ 'package.json': nativePkg, 'src/index.ts': 'export const a = 1; export type T = 1;', 'src/routes.json': { pages: [{ name: 'p', component: 'absent' }] } }) });
    expect(missing.issues.find((i) => i.code === 'N-EXPORT')).toMatchObject({ level: 'error' });
  });

  it('exports : export {…} avec alias, default, re-exports relatifs ; un export * externe rend le verdict incertain (warn)', async () => {
    const ok = await checkApp({
      dir: project({
        'package.json': nativePkg,
        'src/index.ts': "const x = 1;\nexport { x as homepage };\nexport { default as detail } from './detail';\nexport * as ns from './ns';",
        'src/detail.ts': 'export default function D() {}',
        'src/ns.ts': 'export const n = 1;',
        'src/routes.json': { pages: [{ name: 'a', component: 'homepage' }, { name: 'b', component: 'detail' }, { name: 'c', component: 'ns' }] },
      }),
    });
    expect(hasErrors(ok.issues)).toBe(false);
    const uncertain = await checkApp({ dir: project({ 'package.json': nativePkg, 'src/index.ts': "export * from 'some-lib';", 'src/routes.json': { pages: [{ name: 'a', component: 'inconnu' }] } }) });
    expect(uncertain.issues.find((i) => i.code === 'N-EXPORT')).toMatchObject({ level: 'warn' });
    expect(hasErrors(uncertain.issues)).toBe(false);
  });

  it('rien à vérifier : erreur explicite', async () => {
    expect(codes(await checkApp({ dir: project({ 'README.md': 'x' }) }), 'error')).toEqual(['N-NOTHING']);
  });
});

describe('check-app — app embarquée, dépréciations et sécurité (SEC-10)', () => {
  const manifest = (extra: object = {}) => ({
    manifestVersion: 2,
    name: 'mon-app',
    version: '1.0.0',
    title: 'Mon app',
    url: 'https://mon-app.example.org',
    route: 'mon-app',
    technology: 'react',
    navigation: { mode: 'history', sensitiveParams: ['token'] },
    capabilities: { tenant: {} },
    ...extra,
  });

  it('un projet Vite + egen-config.json valide : embarquée seulement, aucune erreur', async () => {
    const r = await checkApp({ dir: project({ 'package.json': { name: 'mon-app' }, 'public/egen-config.json': manifest(), 'src/main.ts': 'export {}' }) });
    expect(r.kinds).toEqual(['embedded']);
    expect(hasErrors(r.issues)).toBe(false);
  });

  it('manifeste invalide : erreur ; v1 : avertissement de migration', async () => {
    const bad = await checkApp({ dir: project({ 'egen-config.json': manifest({ url: 'http://x.example' }) }) });
    expect(hasErrors(bad.issues)).toBe(true);
    const v1 = await checkApp({ dir: project({ 'egen-config.json': { ...manifest(), manifestVersion: 1 } }) });
    expect(codes(v1, 'warn')).toContain('E-MANIFEST-V1');
    expect(hasErrors(v1.issues)).toBe(false);
  });

  it('SEC-10 : sandbox allow-scripts + allow-same-origin (erreur si même origine que le Shell), sensitiveParams absent', async () => {
    const m = manifest({ iframe: { sandbox: ['allow-scripts', 'allow-same-origin'] }, navigation: { mode: 'history' } });
    const diff = await checkApp({ dir: project({ 'egen-config.json': m }), shellOrigin: 'https://egen.example.org' });
    expect(diff.issues.find((i) => i.code === 'S-SANDBOX')).toMatchObject({ level: 'warn' });
    expect(codes(diff, 'warn')).toContain('S-SENSITIVE-PARAMS');
    const same = await checkApp({ dir: project({ 'egen-config.json': m }), shellOrigin: 'https://mon-app.example.org' });
    expect(same.issues.find((i) => i.code === 'S-SANDBOX')).toMatchObject({ level: 'error' });
  });

  it('dépréciation connectToEgen ; jeton dans localStorage (embarquée seulement) ; tests ignorés', async () => {
    const r = await checkApp({
      dir: project({
        'egen-config.json': manifest(),
        'src/a.ts': "import { connectToEgen } from '@egen-civitas/esm-embed-client';",
        'src/b.ts': "localStorage.setItem('access_token', t);",
        'src/b.test.ts': "localStorage.setItem('access_token', t); connectToEgen();",
        'node_modules/x/index.js': "localStorage.setItem('token', t);",
      }),
    });
    const w = r.issues.filter((i) => i.level === 'warn');
    expect(w.filter((i) => i.code === 'D-CONNECT').map((i) => i.file)).toEqual(['src/a.ts']);
    expect(w.filter((i) => i.code === 'S-TOKEN-STORAGE').map((i) => i.file)).toEqual(['src/b.ts']);
  });

  it('--config explicite introuvable : erreur', async () => {
    const r = await checkApp({ dir: project({ 'package.json': { name: 'x' } }), config: 'absent.json' });
    expect(codes(r, 'error')).toContain('E-MANIFEST');
  });
});
