import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FRAMEWORKS, INTEGRATIONS } from './create';
import { formatIssues, runCheckApp, runCreate, runManifestValidate } from './cli-actions';

const buf = () => {
  let text = '';
  return { out: { write: (t: string) => void (text += t) }, get text() { return text; } };
};
const manifest = { manifestVersion: 2, name: 'mon-app', version: '1.0.0', title: 'Mon app', url: 'https://mon-app.example.org', route: 'mon-app', technology: 'react', navigation: { mode: 'history', sensitiveParams: ['token'] }, capabilities: { tenant: {} } };
const project = (m: object) => {
  const dir = mkdtempSync(join(tmpdir(), 'egen-actions-'));
  writeFileSync(join(dir, 'egen-config.json'), JSON.stringify(m));
  return dir;
};

describe('actions CLI', () => {
  it('check-app : code 0 et résumé sur une app conforme ; 1 sur une erreur', async () => {
    const ok = buf();
    expect(await runCheckApp({ path: project(manifest) }, ok.out)).toBe(0);
    expect(ok.text).toContain('✔ OK');
    const ko = buf();
    expect(await runCheckApp({ path: project({ ...manifest, url: 'http://x.example' }) }, ko.out)).toBe(1);
    expect(ko.text).toContain('✖ Échec');
    expect(ko.text).toContain('error');
  });

  it('check-app --strict : un avertissement fait échouer ; --json : sortie exploitable en CI', async () => {
    const warn = { ...manifest, navigation: { mode: 'history' } }; // sensitiveParams absent → avertissement
    expect(await runCheckApp({ path: project(warn) }, buf().out)).toBe(0);
    expect(await runCheckApp({ path: project(warn), strict: true }, buf().out)).toBe(1);
    const j = buf();
    await runCheckApp({ path: project(warn), json: true, strict: true }, j.out);
    expect(JSON.parse(j.text)).toMatchObject({ ok: false, kinds: ['embedded'] });
  });

  it('manifest validate : 0 si valide, 1 sinon, sortie JSON possible', () => {
    const dir = project(manifest);
    const o = buf();
    expect(runManifestValidate({ file: join(dir, 'egen-config.json') }, o.out)).toBe(0);
    expect(o.text).toContain('✔ Déclaration valide (manifestVersion 2)');
    const bad = project({ ...manifest, route: '' });
    const b = buf();
    expect(runManifestValidate({ file: join(bad, 'egen-config.json'), json: true }, b.out)).toBe(1);
    expect(JSON.parse(b.text).valid).toBe(false);
  });

  it('create : 0 et étapes suivantes ; 1 avec le message d’erreur sur stderr', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'egen-actions-')), 'mon-app');
    const o = buf();
    expect(runCreate({ name: 'mon-app', dir }, o.out, buf().out)).toBe(0);
    expect(o.text).toContain('yarn install && yarn check');
    const e = buf();
    expect(runCreate({ name: 'Pas Valide' }, buf().out, e.out)).toBe(1);
    expect(e.text).toContain('✖ Nom invalide');
  });

  it('formatIssues : niveau, code, message, fichier', () => {
    expect(formatIssues([{ level: 'warn', code: 'D-CONNECT', message: 'm', file: 'src/a.ts' }])).toBe('⚠ warn  D-CONNECT          m  (src/a.ts)');
  });
});

describe('cli.ts', () => {
  it('les listes de choix de `create` (chargées à la demande) restent alignées sur create.ts', () => {
    const src = readFileSync(new URL('../cli.ts', import.meta.url), 'utf8');
    const list = (name: string) => [...src.match(new RegExp(`${name} = \\[([^\\]]*)\\]`))![1]!.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(list('CREATE_FRAMEWORKS')).toEqual([...FRAMEWORKS]);
    expect(list('CREATE_INTEGRATIONS')).toEqual([...INTEGRATIONS]);
  });
  it('n’importe pas les actions au chargement (démarrage des autres commandes)', () => {
    const src = readFileSync(new URL('../cli.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/^import .* from '\.\/commands\/cli-actions'/m);
  });
});
