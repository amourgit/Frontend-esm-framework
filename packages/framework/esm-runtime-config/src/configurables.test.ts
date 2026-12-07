import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FRAMEWORK_CONFIG_KEYS } from './keys.js';
// @ts-expect-error — script ESM sans déclaration de types
import { buildConfigurables, serialize, isGuarded } from '../scripts/generate-configurables.mjs';

const file = fileURLToPath(new URL('../framework-configurables.json', import.meta.url));

describe('framework-configurables.json (règle C5)', () => {
  it('configurables-file-in-sync : le fichier commité correspond aux définitions de clés', () => {
    expect(readFileSync(file, 'utf8')).toBe(serialize(buildConfigurables(FRAMEWORK_CONFIG_KEYS)));
  });

  it('liste toutes les clés avec chemin, type, défaut, propriétaire, dynamique et version', () => {
    const doc = JSON.parse(readFileSync(file, 'utf8'));
    expect(doc.keys.map((k: any) => k.path).sort()).toEqual(FRAMEWORK_CONFIG_KEYS.map((k) => k.path).sort());
    for (const k of doc.keys) {
      for (const field of ['path', 'kind', 'default', 'dynamic', 'owner', 'since'])
        expect(k, `${k.path}.${field}`).toHaveProperty(field);
    }
  });

  it('est déterministe et trié par chemin', () => {
    const doc = buildConfigurables(FRAMEWORK_CONFIG_KEYS);
    expect(serialize(doc)).toBe(serialize(buildConfigurables([...FRAMEWORK_CONFIG_KEYS].reverse())));
    const paths = doc.keys.map((k: any) => k.path);
    expect(paths).toEqual([...paths].sort((a: string, b: string) => a.localeCompare(b)));
  });

  it('ne garde que les défauts structurellement distinctifs', () => {
    expect(isGuarded({ default: '/ws/rest/v1' })).toBe(true);
    expect(isGuarded({ default: 'Disable-WWW-Authenticate' })).toBe(true);
    expect(isGuarded({ default: 'warn' })).toBe(false);
    expect(isGuarded({ default: 'egen' })).toBe(false);
    expect(isGuarded({ default: 5000 })).toBe(false);
    expect(isGuarded({ default: null })).toBe(false);
  });
});
