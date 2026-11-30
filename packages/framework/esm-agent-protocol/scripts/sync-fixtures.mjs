#!/usr/bin/env node
/**
 * Extrait les fixtures de contrat du document d'architecture « L'agent qui agit dans l'interface »
 * (dépôt Core), SANS rien retaper : les blocs des annexes B, C, D et la table de l'annexe E sont
 * copiés tels quels dans `src/__fixtures__/`.
 *
 * Usage (depuis le dossier du paquet) :
 *   node scripts/sync-fixtures.mjs <chemin du document d'architecture>          # régénère
 *   node scripts/sync-fixtures.mjs <chemin du document d'architecture> --check  # échoue si un écart existe
 *
 * Le mode `--check` est le moyen de détecter qu'une annexe a changé sans que le code suive.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'src', '__fixtures__');
const [docPath, flag] = process.argv.slice(2);
if (!docPath) {
  console.error('Usage : node scripts/sync-fixtures.mjs <document d’architecture> [--check]');
  process.exit(2);
}
const check = flag === '--check';
const doc = readFileSync(docPath, 'utf8');

/** Texte d'une annexe, de son titre jusqu'au titre suivant de même niveau. */
function annex(letter) {
  const start = doc.indexOf(`\n## Annexe ${letter} `);
  if (start < 0) throw new Error(`Annexe ${letter} introuvable`);
  const next = doc.indexOf('\n## ', start + 4);
  return doc.slice(start + 1, next < 0 ? undefined : next);
}

/** Blocs ```json de l'annexe, dans l'ordre. */
function jsonBlocks(letter) {
  return [...annex(letter).matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]);
}

const files = new Map();
const [uiClick, setDepartment] = jsonBlocks('B');
files.set('annexe-b-capability-interface.json', uiClick + '\n');
files.set('annexe-b-capability-provider.json', setDepartment + '\n');
files.set('annexe-c-journal.jsonl', jsonBlocks('C')[0] + '\n');
files.set('annexe-d-script.json', jsonBlocks('D')[0] + '\n');
files.set(
  'annexe-e-codes.md',
  "<!-- Copie VERBATIM de l'annexe E du document d'architecture (dépôt Core). Source normative des codes d'erreur : ne modifier qu'après la documentation. -->\n\n" +
    annex('E').trim() +
    '\n',
);

let drift = 0;
for (const [name, content] of files) {
  const path = join(out, name);
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (current === content) continue;
  if (check) {
    console.error(`ÉCART : ${name} ne correspond plus au document d'architecture`);
    drift++;
  } else {
    writeFileSync(path, content);
    console.log(`écrit : ${name}`);
  }
}
if (check) process.exit(drift === 0 ? 0 : 1);
