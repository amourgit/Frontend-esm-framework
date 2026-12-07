import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateManifestFile } from './manifest';

const write = (content: string) => {
  const f = join(mkdtempSync(join(tmpdir(), 'egen-manifest-')), 'egen-config.json');
  writeFileSync(f, content);
  return f;
};
const valid = { manifestVersion: 2, name: 'mon-app', version: '1.0.0', title: 'Mon app', url: 'https://mon-app.example.org', route: 'mon-app', technology: 'react', navigation: { mode: 'history' }, capabilities: { locale: {} } };

describe('manifest validate', () => {
  it('v2 valide', () => {
    expect(validateManifestFile({ file: write(JSON.stringify(valid)) })).toMatchObject({ valid: true, version: 2, issues: [] });
  });
  it('v1 : valide avec un avertissement de migration', () => {
    const r = validateManifestFile({ file: write(JSON.stringify({ ...valid, manifestVersion: 1 })) });
    expect(r.valid).toBe(true);
    expect(r.issues.map((i) => i.code)).toEqual(['E-MANIFEST-V1']);
  });
  it('invalide : une erreur par problème, issues de la validation du Shell', () => {
    const r = validateManifestFile({ file: write(JSON.stringify({ ...valid, url: 'http://x.example', integration: 'iframe' })) });
    expect(r.valid).toBe(false);
    expect(r.issues.length).toBeGreaterThanOrEqual(2);
    expect(r.issues.every((i) => i.level === 'error')).toBe(true);
  });
  it('localhost refusé par défaut, accepté avec allowInsecureLocalhost', () => {
    const file = write(JSON.stringify({ ...valid, url: 'http://localhost:5173' }));
    expect(validateManifestFile({ file }).valid).toBe(false);
    expect(validateManifestFile({ file, allowInsecureLocalhost: true }).valid).toBe(true);
  });
  it('JSON invalide et fichier introuvable : erreurs explicites, jamais d’exception', () => {
    expect(validateManifestFile({ file: write('{ nope') }).issues[0]).toMatchObject({ level: 'error', code: 'E-MANIFEST' });
    expect(validateManifestFile({ file: '/chemin/inexistant/egen-config.json' }).issues[0]!.message).toContain('introuvable');
  });
});
