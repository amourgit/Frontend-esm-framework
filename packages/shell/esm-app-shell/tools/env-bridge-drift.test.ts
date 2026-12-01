import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Test de dérive des ponts `.env` → `window.*` (écart E11 du chantier Espace/Site).
 *
 * Une variable publique traverse plusieurs endroits recopiés À LA MAIN :
 *   1. PUBLIC_ENV_PREFIXES          (rspack-config/src/index.ts)  — quels préfixes sont publics
 *   2. table du shell               (esm-app-shell/rspack.config.js)
 *   3. table du pont de dev         (egen/src/commands/develop.ts)
 *   4. types Window                 (esm-globals/src/types.ts)
 * Un oubli = une variable ignorée EN SILENCE. Ce test compare les copies entre elles.
 * (La copie de production, `tools/serve-prod.mjs`, vit dans le dépôt Core : elle a son propre test de dérive.)
 */
const packages = resolve(__dirname, '../../..');
const read = (relative: string) => readFileSync(resolve(packages, relative), 'utf8');

const shellConfig = read('shell/esm-app-shell/rspack.config.js');
const developSource = read('tooling/egen/src/commands/develop.ts');
const globalsTypes = read('framework/esm-globals/src/types.ts');
const rspackConfigIndex = read('tooling/rspack-config/src/index.ts');

type Pair = [envKey: string, windowKey: string];

function shellTable(tableName: string, prefix: string): Pair[] {
  const body = shellConfig.match(new RegExp(`const ${tableName} = \\{([\\s\\S]*?)\\};`))?.[1] ?? '';
  return [...body.matchAll(new RegExp(`(${prefix}[A-Z_]+):\\s*'([A-Za-z]+)'`, 'g'))].map((m) => [m[1], m[2]]);
}

function developTable(prefix: string): Pair[] {
  const body = developSource.match(/const RUNTIME_BRIDGED_VARS[^=]*= \[([\s\S]*?)\n\];/)?.[1] ?? '';
  return [
    ...body.matchAll(new RegExp(`envKey: '(${prefix}[A-Z_]+)', windowKey: '([A-Za-z]+)', type: '[a-z]+'`, 'g')),
  ].map((m) => [m[1], m[2]]);
}

const publicPrefixes = [
  ...(rspackConfigIndex.match(/export const PUBLIC_ENV_PREFIXES = \[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([A-Z_]+)'/g),
].map((m) => m[1]);

describe.each([
  ['EGEN_TENANT_', 'EGEN_TENANT_ENV_TO_WINDOW_KEY'],
  ['EGEN_CTX_', 'EGEN_CTX_ENV_TO_WINDOW_KEY'],
])('dérive des ponts %s*', (prefix, shellTableName) => {
  const shell = shellTable(shellTableName, prefix);
  const develop = developTable(prefix);

  it('les tables sont bien extraites (le test voit les vraies listes)', () => {
    expect(shell.length).toBeGreaterThanOrEqual(7);
    expect(develop.length).toBeGreaterThanOrEqual(7);
  });

  it('le pont de dev (develop.ts) recopie le pont du shell : mêmes couples, même ordre', () => {
    expect(develop).toEqual(shell);
  });

  it('chaque variable commence par un préfixe public (sinon elle ne traverserait jamais)', () => {
    expect(publicPrefixes).toContain(prefix);
    for (const [envKey] of shell) {
      expect(publicPrefixes.some((p) => envKey.startsWith(p))).toBe(true);
    }
  });

  it('chaque clé window est typée dans esm-globals (Window)', () => {
    for (const [, windowKey] of shell) {
      expect(globalsTypes).toMatch(new RegExp(`\\b${windowKey}\\?:`));
    }
  });

  it('aucun doublon de variable ni de clé window', () => {
    expect(new Set(shell.map(([e]) => e)).size).toBe(shell.length);
    expect(new Set(shell.map(([, w]) => w)).size).toBe(shell.length);
  });
});
