#!/usr/bin/env node
// Régénère `src/version.ts` des paquets qui annoncent leur version au runtime, depuis leur package.json.
// Usage : node scripts/sync-sdk-version.mjs [--check]   (--check : échoue sans écrire si une dérive existe)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const targets = ['packages/framework/esm-embed-client', 'packages/framework/sdk'];
let drift = 0;

for (const dir of targets) {
  const { version } = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
  const file = join(root, dir, 'src/version.ts');
  const src = readFileSync(file, 'utf8');
  const next = src.replace(/SDK_VERSION = '[^']*'/, `SDK_VERSION = '${version}'`);
  if (next !== src) {
    drift++;
    if (!check) writeFileSync(file, next);
    console.log(`${check ? 'dérive' : 'mis à jour'} : ${dir}/src/version.ts → ${version}`);
  }
}
if (check && drift) process.exit(1);
