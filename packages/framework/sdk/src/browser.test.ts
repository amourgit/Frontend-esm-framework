import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestHost } from '@egen-civitas/esm-embed-testing';

/** Exemple doc 10 §4 : app JavaScript native, sans bundler — le bundle `./browser` est ce que l'import map référence. */
describe('bundle navigateur — exemple doc 10 §4', () => {
  let file: string;
  let code: string;

  beforeAll(async () => {
    const out = await build({ entryPoints: [fileURLToPath(new URL('./browser.ts', import.meta.url))], bundle: true, format: 'esm', platform: 'browser', target: 'es2020', minify: true, write: false, logLevel: 'silent' });
    code = out.outputFiles[0]!.text;
    file = join(mkdtempSync(join(tmpdir(), 'egen-bundle-')), 'egen-sdk.mjs');
    writeFileSync(file, code);
  });

  it('est autonome : aucun import nu (résolvable sans import map supplémentaire), ni React ni Vue embarqués', () => {
    const imports = [...code.matchAll(/(?:^|[;}\s])(?:import|export)\s*(?:[^'"]*?from)?\s*["']([^"']+)["']/g)].map((m) => m[1]);
    expect(imports).toEqual([]);
    expect(code).not.toContain('react-dom');
    expect(code).not.toMatch(/createElement\("div"|defineComponent/);
  });

  it('exécute le flux : connect → locale.get → onChange → close', async () => {
    const sdk: any = await import(/* @vite-ignore */ pathToFileURL(file).href);
    expect(typeof sdk.connect).toBe('function');
    const sim = createTestHost({ locale: 'fr-GA' });
    const app = await sdk.connect({ ...sim.connectOptions, capabilities: ['locale', 'notifications'] });
    const doc = { documentElement: { lang: '' } };
    doc.documentElement.lang = await app.locale.get();
    expect(doc.documentElement.lang).toBe('fr-GA');
    const seen: string[] = [];
    await app.locale.onChange((l: string) => seen.push(l));
    sim.emit.locale('en');
    await new Promise((r) => setTimeout(r, 30));
    expect(seen).toEqual(['en']);
    app.close(); // window.addEventListener('pagehide', () => app.close())
    expect(app.closed).toBe(true);
    sim.destroy();
  });

  it('package.json : sous-chemins ./react, ./vue et ./browser déclarés, react/vue en pairs optionnels', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(Object.keys(pkg.exports)).toEqual(expect.arrayContaining(['.', './react', './vue', './browser']));
    expect(pkg.peerDependenciesMeta.react.optional).toBe(true);
    expect(pkg.peerDependenciesMeta.vue.optional).toBe(true);
  });
});
