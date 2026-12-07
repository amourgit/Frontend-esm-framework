#!/usr/bin/env node
/**
 * Contrôle `no-business-code` (FW-21, FW-33) : le framework est générique ; aucun mot métier dans son code source.
 *
 * Mots interdits (XIV.3 bis.6) : plugin, espace, site, catalogue, éditeur, élève, étudiant, patient, concept, lieu,
 * location (au sens métier : `window.location`, `location.href`… sont de l'accès technique et ne comptent pas) et tenant
 * (système supprimé, ADR-21 : le mot est interdit partout ; l'exemption historique d'`esm-tenant` n'a plus d'effet, le paquet n'existe plus).
 *
 * Le code existant contient déjà des occurrences : le contrôle fonctionne donc en CLIQUET. `no-business-code.baseline.json`
 * enregistre le nombre d'occurrences par fichier et par mot ; le contrôle échoue dès qu'un compte AUGMENTE ou qu'un nouveau
 * fichier en contient. Quand des occurrences disparaissent, `--update` abaisse la baseline (elle ne doit jamais monter).
 *
 * Périmètre : packages/framework/<paquet>/src, fichiers .ts .tsx .js .mjs, hors tests, mocks et __tests__.
 * Les mots sont cherchés dans les identifiants (camelCase, snake_case) comme dans les chaînes et commentaires.
 *
 * Usage : node scripts/check-no-business-code.mjs [--update]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BASELINE_PATH = join(ROOT, 'scripts', 'no-business-code.baseline.json');

export const WORDS = [
  'plugin',
  'espace',
  'site',
  'catalogue',
  'editeur',
  'eleve',
  'etudiant',
  'patient',
  'concept',
  'lieu',
  'location',
  'tenant',
];
const WORD_RE = new RegExp(
  `\\b(plugins?|espaces?|sites?|catalogues?|editeurs?|eleves?|etudiants?|patients?|concepts?|lieux?|locations?|tenants?)\\b`,
  'g',
);
const CANONICAL = { lieux: 'lieu' };

const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Sépare camelCase, snake_case et kebab-case pour que `SitePicker` ou `sites_list` soient vus comme des mots. */
const split = (s) =>
  s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[_\-]/g, ' ');
const singular = (w) => CANONICAL[w] ?? w.replace(/s$/, '');

/** Accès technique au `location` du navigateur : retirés de la ligne AVANT la recherche (window.location, location.href, useLocation…). */
const TECHNICAL_LOCATION =
  /(?:\?\.|\.)\s*location\b|\blocation\s*\.\s*[a-z]+|\buseLocation\b|\bLocation(?:Change|Listener)\b/gi;

/** Compte les occurrences de chaque mot interdit dans un texte. `skipTenant` : fichier de `esm-tenant`. */
export function scanText(text, { skipTenant = false } = {}) {
  const counts = {};
  for (const rawLine of text.split('\n')) {
    const line = normalize(split(rawLine.replace(TECHNICAL_LOCATION, ' ')));
    const lower = line.toLowerCase();
    for (const m of lower.matchAll(WORD_RE)) {
      const word = singular(m[1]);
      if (skipTenant && word === 'tenant') continue;
      counts[word] = (counts[word] ?? 0) + 1;
    }
  }
  return counts;
}

export function isInScope(file) {
  if (!/^packages\/framework\/[^/]+\/src\//.test(file)) return false;
  if (!/\.(ts|tsx|js|mjs)$/.test(file)) return false;
  if (/\.(test|spec)\.|\/__tests__\/|\/__mocks__\/|\/mock(-jest)?\.[tj]sx?$|\.d\.ts$/.test(file)) return false;
  return true;
}

export function scanRepo() {
  const files = execFileSync('git', ['ls-files', 'packages/framework'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter(isInScope);
  const result = {};
  for (const f of files.sort()) {
    const counts = scanText(readFileSync(join(ROOT, f), 'utf8'), {
      skipTenant: f.startsWith('packages/framework/esm-tenant/'),
    });
    if (Object.keys(counts).length) result[f] = counts;
  }
  return result;
}

/** Compare l'état courant à la baseline. Retourne { violations, improvements }. */
export function compare(current, baseline) {
  const violations = [];
  const improvements = [];
  for (const [file, counts] of Object.entries(current)) {
    for (const [word, n] of Object.entries(counts)) {
      const allowed = baseline[file]?.[word] ?? 0;
      if (n > allowed) violations.push({ file, word, found: n, allowed });
    }
  }
  for (const [file, counts] of Object.entries(baseline)) {
    for (const [word, allowed] of Object.entries(counts)) {
      const n = current[file]?.[word] ?? 0;
      if (n < allowed) improvements.push({ file, word, found: n, allowed });
    }
  }
  return { violations, improvements };
}

const serialize = (files) => JSON.stringify({ version: 1, words: WORDS, files }, null, 2) + '\n';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const current = scanRepo();
  if (process.argv.includes('--update')) {
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')).files;
    const { violations } = compare(current, baseline);
    if (violations.length && !process.argv.includes('--force')) {
      console.error(
        'Refus : la baseline ne doit jamais monter. Violations :',
        violations.length,
        '(utiliser --force pour l’initialiser)',
      );
      process.exit(1);
    }
    writeFileSync(BASELINE_PATH, serialize(current));
    console.log('Baseline écrite.');
  } else {
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')).files;
    const { violations, improvements } = compare(current, baseline);
    const total = Object.values(current).reduce((n, c) => n + Object.values(c).reduce((a, b) => a + b, 0), 0);
    if (violations.length) {
      console.error('no-business-code : mots métier ajoutés dans le framework (règle ADR-12, XIV.3 bis.6) :');
      for (const v of violations)
        console.error(`  ${v.file} : « ${v.word} » ${v.found} occurrence(s), ${v.allowed} autorisée(s)`);
      console.error('Le framework est générique : déplacer ce code dans le Core, ou le formuler sans mot métier.');
      process.exit(1);
    }
    console.log(
      `no-business-code : aucune occurrence ajoutée (${total} occurrences historiques dans ${Object.keys(current).length} fichiers).`,
    );
    if (improvements.length)
      console.log(
        `  ${improvements.length} amélioration(s) : lancer « node scripts/check-no-business-code.mjs --update » pour abaisser la baseline.`,
      );
  }
}
