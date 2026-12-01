#!/usr/bin/env node
// Écrit docs/CAPABILITIES.generated.md depuis le catalogue compilé. `--check` : échoue si le fichier est périmé.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { renderCapabilitiesReference } from '../dist/index.js';

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs', 'CAPABILITIES.generated.md');
const next = renderCapabilitiesReference();
if (process.argv.includes('--check')) {
  const cur = existsSync(target) ? readFileSync(target, 'utf8') : '';
  if (cur !== next) {
    console.error('docs/CAPABILITIES.generated.md est périmé : lancer « docs:generate ».');
    process.exit(1);
  }
  console.log('référence des capacités à jour');
} else {
  writeFileSync(target, next);
  console.log('écrit :', target);
}
