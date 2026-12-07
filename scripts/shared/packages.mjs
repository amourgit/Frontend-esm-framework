import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CATEGORIES = ['framework', 'tooling'];

/**
 * Paquets publiés qui ne sont PAS des librairies importables : aucun point d'entrée JS (`main`/`exports`)
 * volontairement. Les vérifications qui supposent une librairie (import réel, résolution des types) les ignorent.
 *
 * (Le shell applicatif n'est plus développé ici : `@egen-civitas/esm-app-shell` est un peer de `egen`,
 * fourni par chaque consommateur — npm par défaut, ou son propre fork.)
 */
export const NOT_A_LIBRARY = new Set();

/**
 * Énumère tous les packages publiables du monorepo (private !== true),
 * dans packages/{framework,tooling}/*.
 *
 * @param {string} rootDir racine du dépôt (contenant le dossier packages/)
 * @returns {{ dir: string, name: string, version: string, pkg: object }[]}
 */
export function listPublishablePackages(rootDir) {
  const result = [];
  for (const category of CATEGORIES) {
    const categoryDir = join(rootDir, 'packages', category);
    let entries;
    try {
      entries = readdirSync(categoryDir);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const dir = join(categoryDir, entry);
      const pkgJsonPath = join(dir, 'package.json');
      try {
        if (!statSync(pkgJsonPath).isFile()) continue;
      } catch {
        continue;
      }
      const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
      if (pkg.private) continue;
      result.push({ dir, name: pkg.name, version: pkg.version, pkg });
    }
  }
  return result;
}
