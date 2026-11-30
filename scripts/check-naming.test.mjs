/**
 * Tests du contrôle de nommage (F1.5). Lancer : node --test scripts/check-naming.test.mjs
 * Le jeton n'est jamais écrit en clair : il vient de `TOKEN`, assemblé par morceaux.
 */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  EXCEPTIONS,
  PATTERNS,
  TOKEN,
  findInText,
  findViolations,
  isException,
  listFiles,
  readFromDisk,
  repoRoot,
} from './check-naming.mjs';

const UP = TOKEN.toUpperCase();
const CAP = TOKEN[0].toUpperCase() + TOKEN.slice(1);
const here = dirname(fileURLToPath(import.meta.url));

test('le motif reconnaît les trois formes de l’ancien vocabulaire', () => {
  const samples = [
    `${TOKEN}`, // mot seul
    `un ${TOKEN} qui parle`,
    `Digital and ${UP} solutions`, // mot isolé en majuscules
    `use${UP}`, // suffixe en majuscules en fin de mot
    `use${UP}.ts`,
    `use${CAP}Chat`, // casse « chameau »
    `"${CAP}"`,
  ];
  for (const s of samples)
    assert.ok(
      PATTERNS.some((p) => p.test(s)),
      `devrait être détecté : ${s}`,
    );
});

test('le motif ne se déclenche pas sur des mots ordinaires qui contiennent ces lettres', () => {
  const harmless = [
    'main',
    'maintenance',
    'email',
    'training',
    'Airbus',
    'AirPlay',
    'waiting',
    'rails',
    'Maintainer',
    'chain',
  ];
  for (const s of harmless) assert.ok(!PATTERNS.some((p) => p.test(s)), `ne devrait pas être détecté : ${s}`);
});

test('findInText donne le numéro de ligne', () => {
  const hits = findInText(`ligne un\nla ${UP} ici\nligne trois`);
  assert.deepEqual(
    hits.map((h) => h.line),
    [2],
  );
});

test('les exceptions ont toutes une raison et un chemin', () => {
  assert.ok(EXCEPTIONS.length > 0);
  for (const e of EXCEPTIONS) {
    assert.equal(typeof e.reason, 'string');
    assert.ok(e.reason.length > 20, 'raison trop courte');
    assert.ok(e.path instanceof RegExp);
  }
});

test('les exceptions couvrent exactement ce qui est documenté', () => {
  const x = (file) => isException(file, `la ${UP}`);
  assert.ok(x('yarn.lock'));
  assert.ok(x('packages/a/CHANGELOG.md'));
  assert.ok(x('.yarn/releases/yarn.cjs'));
  assert.ok(x(`docs/integration-${TOKEN}/suivi.md`));
  assert.ok(x('packages/a/translations/ro_RO.json'), 'langue autre que en/fr');
  assert.ok(!x('packages/a/translations/en.json'), 'l’anglais reste contrôlé');
  assert.ok(!x('packages/a/translations/fr.json'), 'le français reste contrôlé');
  assert.ok(!x('packages/a/src/index.ts'));
  assert.ok(!x(`src/docs/integration-${TOKEN}/x.ts`), 'le dossier de documentation n’est exempté qu’à la racine');
});

test('une exception avec `line` ne couvre que cette ligne, pas le reste du fichier', () => {
  const exceptions = [{ reason: 'exception de test à portée de ligne', path: /^a\.json$/, line: 'texte exact' }];
  assert.ok(isException('a.json', `... texte exact ...`, exceptions));
  assert.ok(!isException('a.json', `autre ligne avec ${UP}`, exceptions));
  assert.ok(!isException('b.json', `texte exact`, exceptions));
});

test('findViolations ignore les fichiers binaires et les fichiers disparus', () => {
  const files = {
    'a.bin': Buffer.from([0, 1, 2, ...Buffer.from(` ${UP} `)]),
    'b.txt': null,
    'c.txt': Buffer.from(`un ${UP}`),
  };
  const v = findViolations(Object.keys(files), (f) => files[f]);
  assert.deepEqual(
    v.map((x) => x.file),
    ['c.txt'],
  );
});

test('vérification de bout en bout : le jeton dans un fichier de test temporaire fait échouer la CLI', () => {
  const dir = mkdtempSync(join(tmpdir(), 'naming-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    mkdirSync(join(dir, 'scripts'));
    copyFileSync(join(here, 'check-naming.mjs'), join(dir, 'scripts', 'check-naming.mjs'));
    writeFileSync(join(dir, 'ok.ts'), 'export const agent = 1;\n');

    const clean = spawnSync('node', ['scripts/check-naming.mjs'], { cwd: dir, encoding: 'utf8' });
    assert.equal(clean.status, 0, clean.stderr);

    // Fichier NOUVEAU, non suivi par git : il doit quand même être contrôlé.
    writeFileSync(join(dir, 'temporaire.test.ts'), `const x = '${UP} assistant';\n`);
    const dirty = spawnSync('node', ['scripts/check-naming.mjs'], { cwd: dir, encoding: 'utf8' });
    assert.equal(dirty.status, 1);
    assert.match(dirty.stderr, /temporaire\.test\.ts:1/);

    // Un fichier ignoré par git n'est pas contrôlé.
    writeFileSync(join(dir, '.gitignore'), 'temporaire.test.ts\n');
    const ignored = spawnSync('node', ['scripts/check-naming.mjs'], { cwd: dir, encoding: 'utf8' });
    assert.equal(ignored.status, 0, ignored.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('le dépôt est propre : aucune réintroduction de l’ancien vocabulaire', () => {
  const root = repoRoot();
  const violations = findViolations(listFiles(root), readFromDisk(root));
  assert.deepEqual(
    violations.map((v) => `${v.file}:${v.line}`),
    [],
  );
});

test('le contrôle et son test ne contiennent pas le jeton en clair', () => {
  const root = repoRoot();
  for (const f of ['scripts/check-naming.mjs', 'scripts/check-naming.test.mjs']) {
    const v = findViolations([f], readFromDisk(root), []);
    assert.deepEqual(v, [], `${f} se détecte lui-même`);
  }
});
