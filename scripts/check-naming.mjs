#!/usr/bin/env node
/**
 * Contrôle de nommage (étape F1.5 du suivi de l'intégration « agent »).
 *
 * Fait échouer la CI si l'ancien vocabulaire réapparaît dans un fichier du dépôt (suivi par git,
 * ou nouveau et non ignoré), hors de la liste d'exceptions ci-dessous.
 *
 * Le jeton n'est écrit NULLE PART en clair dans ce fichier ni dans son test : il est assemblé par
 * morceaux, pour que le contrôle ne se détecte pas lui-même. Il en va de même pour les chemins et
 * les textes d'exception qui le contiennent.
 *
 * Usage : node scripts/check-naming.mjs        (code de sortie 1 s'il y a une violation)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/* ───────── Le jeton, assemblé par morceaux ───────── */

export const TOKEN = ['a', 'i'].join('');
const UPPER = TOKEN.toUpperCase();
const CAPITALIZED = TOKEN[0].toUpperCase() + TOKEN.slice(1);
const FORMS = [TOKEN, UPPER, CAPITALIZED].join('|');

/**
 * Les trois formes reconnues (même motif que le contrôle F0.13) :
 *  1. le mot isolé, quelle que soit la casse ;
 *  2. le jeton en majuscules collé à la fin d'un mot (sans lettre ensuite) ;
 *  3. le jeton en casse de titre collé dans un mot et suivi d'une majuscule (écriture « chameau »).
 */
export const PATTERNS = [
  new RegExp(`(^|[^A-Za-z0-9])(${FORMS})([^a-z]|$)`),
  new RegExp(`[a-z0-9]${UPPER}([A-Z]|[^A-Za-z]|$)`),
  new RegExp(`[a-z0-9]${CAPITALIZED}[A-Z]`),
];

/* ───────── Exceptions documentées (§ I5 du document de suivi) ───────── */

/**
 * Chaque exception porte sa raison. `path` est un RegExp sur le chemin (séparateur « / ») ;
 * `line`, s'il est donné, restreint l'exception à la ligne qui contient exactement ce texte :
 * une autre occurrence dans le même fichier reste refusée.
 */
export const EXCEPTIONS = [
  {
    reason: 'Dépendances et historique générés : verrou des paquets, extensions yarn, journaux de versions.',
    path: /(^|\/)(yarn\.lock|CHANGELOG\.md)$|^\.yarn\//,
  },
  {
    reason: "Dossier de documentation de l'intégration : son nom porte le jeton, et il décrit l'ancienne architecture.",
    path: new RegExp(`^docs/integration-${TOKEN}/`),
  },
  {
    reason:
      "Fichiers de traduction des langues autres que l'anglais et le français : le jeton y est un mot ordinaire (ex. roumain « tu as »).",
    path: /(^|\/)translations\/(?!en\.json$|fr\.json$)[A-Za-z_@-]+\.json$/,
  },
  {
    reason:
      "Document d'étude rédigé en français : le jeton y est la forme conjuguée du verbe « avoir », pas l'ancien vocabulaire.",
    path: /^docs\/systeme-plugin-complet\//,
  },
];

/* ───────── Parcours ───────── */

/** Fichiers à contrôler : suivis par git, plus les nouveaux fichiers non ignorés. */
export function listFiles(root) {
  const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    maxBuffer: 256 * 1024 * 1024,
  });
  return out
    .toString('utf8')
    .split('\0')
    .filter((f) => f.length > 0);
}

/** Vrai si l'occurrence (fichier + ligne) est couverte par une exception. */
export function isException(file, lineText, exceptions = EXCEPTIONS) {
  return exceptions.some((e) => e.path.test(file) && (e.line === undefined || lineText.includes(e.line)));
}

/** Occurrences interdites d'un texte : lignes qui correspondent à l'un des motifs. */
export function findInText(text) {
  const hits = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (PATTERNS.some((p) => p.test(lines[i]))) hits.push({ line: i + 1, text: lines[i] });
  }
  return hits;
}

/**
 * Violations de tous les fichiers. `read(file)` renvoie le contenu (Buffer) ou `null` si le fichier
 * n'existe plus. Les fichiers binaires (octet nul) sont ignorés.
 */
export function findViolations(files, read, exceptions = EXCEPTIONS) {
  const violations = [];
  for (const file of files) {
    const buf = read(file);
    if (buf === null || buf.includes(0)) continue;
    for (const hit of findInText(buf.toString('utf8'))) {
      if (!isException(file, hit.text, exceptions)) violations.push({ file, ...hit });
    }
  }
  return violations;
}

export function repoRoot() {
  return join(dirname(fileURLToPath(import.meta.url)), '..');
}

export function readFromDisk(root) {
  return (file) => {
    try {
      return readFileSync(join(root, file));
    } catch {
      return null;
    }
  };
}

/* ───────── Exécution en ligne de commande ───────── */

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = repoRoot();
  const violations = findViolations(listFiles(root), readFromDisk(root));
  if (violations.length === 0) {
    console.log('Nommage : aucune réintroduction de l’ancien vocabulaire.');
  } else {
    console.error(`Nommage : ${violations.length} occurrence(s) de l’ancien vocabulaire :`);
    for (const v of violations) console.error(`  ${v.file}:${v.line}  ${v.text.trim().slice(0, 140)}`);
    console.error('Reformuler avec le vocabulaire « agent », ou documenter une exception (voir EXCEPTIONS).');
    process.exit(1);
  }
}
