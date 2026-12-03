#!/usr/bin/env node
// Bundle ESM autonome du SDK pour les apps SANS bundler (import map, doc 10 §4). React et Vue ne sont jamais embarqués :
// leurs adaptateurs ne font pas partie de ce bundle.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [join(root, 'src/browser.ts')],
  outfile: join(root, 'dist/bundle/egen-sdk.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  sourcemap: true,
  legalComments: 'none',
  logLevel: 'warning',
});
process.stdout.write('bundle : dist/bundle/egen-sdk.js\n');
