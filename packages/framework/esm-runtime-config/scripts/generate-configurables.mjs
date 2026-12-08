#!/usr/bin/env node
/**
 * Génère `framework-configurables.json` (règle C5) à partir des définitions de clés compilées.
 * Le fichier est déterministe (aucun horodatage) : il est commité, et le test `configurables-file-in-sync`
 * échoue s'il ne correspond plus aux définitions.
 *
 *   yarn build && node scripts/generate-configurables.mjs          écrit le fichier
 *   yarn build && node scripts/generate-configurables.mjs --check  échoue si le fichier n'est pas à jour
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = join(root, 'framework-configurables.json');

/** Une clé est « gardée » par la règle de lint si son défaut est une chaîne structurellement distinctive (chemin, en-tête, identifiant). */
export function isGuarded(def) {
  return typeof def.default === 'string' && def.default.length >= 6 && /[/\-.:_A-Z]/.test(def.default);
}

export function buildConfigurables(keys) {
  return {
    schema: 1,
    contract: 1,
    keys: [...keys]
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((k) => ({
        path: k.path,
        kind: k.kind,
        nullable: k.nullable === true,
        default: k.default,
        dynamic: k.dynamic,
        owner: k.owner,
        since: k.since,
        ...(k.min !== undefined ? { min: k.min } : {}),
        ...(k.max !== undefined ? { max: k.max } : {}),
        ...(k.oneOf ? { oneOf: [...k.oneOf] } : {}),
        ...(k.bridge ? { bridge: { global: k.bridge.global, transform: k.bridge.transform } } : {}),
        guarded: isGuarded(k),
      })),
  };
}

export const serialize = (doc) => JSON.stringify(doc, null, 2) + '\n';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { FRAMEWORK_CONFIG_KEYS } = await import('../dist/keys.js');
  const out = serialize(buildConfigurables(FRAMEWORK_CONFIG_KEYS));
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(OUTPUT, 'utf8');
    } catch {}
    if (current !== out) {
      console.error(
        'framework-configurables.json n’est pas à jour : lancer `yarn workspace @egen-civitas/esm-runtime-config generate`.',
      );
      process.exit(1);
    }
    console.log('framework-configurables.json à jour (%d clés).', FRAMEWORK_CONFIG_KEYS.length);
  } else {
    writeFileSync(OUTPUT, out);
    console.log('framework-configurables.json écrit (%d clés).', FRAMEWORK_CONFIG_KEYS.length);
  }
}
