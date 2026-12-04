import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { parse as parseSfc } from '@vue/compiler-sfc';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { checkApp, hasErrors } from './check-app';
import { createApp, FRAMEWORKS } from './create';

const tmp = () => join(mkdtempSync(join(tmpdir(), 'egen-create-')), 'mon-app');

/**
 * Chaque gabarit est une app de référence : on la génère, on la fait passer par `check-app`, et on vérifie que ses fichiers sont
 * syntaxiquement valides (JSON, TypeScript/TSX, SFC Vue, JavaScript). Un gabarit qui dérive casse la CI avant de casser un développeur.
 */
describe.each(FRAMEWORKS)('gabarit « %s-embedded »', (framework) => {
  const dir = tmp();
  const result = createApp({ name: 'mon-app', framework, dir, title: 'Mon App', sdkVersion: '9.9.9', egenVersion: '8.8.8' });

  it('génère les fichiers attendus, sans aucun marqueur non substitué', () => {
    expect(result.template).toBe(`${framework}-embedded`);
    expect(result.files).toEqual(expect.arrayContaining(['package.json', 'README.md', '.gitignore']));
    expect(existsSync(join(dir, 'public', 'egen-config.json'))).toBe(true);
    for (const f of result.files) expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/__[A-Z_]+__/);
  });

  it('épingle le SDK et la CLI sur les versions données', () => {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    expect(pkg.name).toBe('mon-app');
    expect({ ...pkg.dependencies, ...pkg.devDependencies }['@egen-civitas/sdk']).toBe('^9.9.9');
    expect(pkg.devDependencies['@egen-civitas/egen']).toBe('^8.8.8');
    expect(pkg.scripts.check).toBe('egen check-app');
  });

  it('passe egen check-app sans erreur ni avertissement (déclaration v2, sécurité, dépréciations)', async () => {
    const r = await checkApp({ dir });
    expect(r.kinds).toEqual(['embedded']);
    expect(r.issues.filter((i) => i.level !== 'info')).toEqual([]);
  });

  it('tous les fichiers sont syntaxiquement valides', () => {
    for (const f of result.files) {
      const text = readFileSync(join(dir, f), 'utf8');
      const ext = extname(f);
      if (ext === '.json') expect(() => JSON.parse(text), f).not.toThrow();
      if (['.ts', '.tsx', '.js', '.mjs'].includes(ext)) {
        // Analyse syntaxique seule (pas d'émission) : couvre aussi les fichiers `.d.ts`.
        const kind = ext === '.tsx' ? ts.ScriptKind.TSX : ext === '.ts' ? ts.ScriptKind.TS : ts.ScriptKind.JS;
        const sf = ts.createSourceFile(f, text, ts.ScriptTarget.ES2022, true, kind);
        const diagnostics = (sf as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics;
        expect(diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')), f).toEqual([]);
      }
      if (ext === '.vue') expect(parseSfc(text, { filename: f }).errors, f).toEqual([]);
    }
  });
});

describe('create — garde-fous', () => {
  it('nom invalide, framework ou intégration inconnus', () => {
    expect(() => createApp({ name: 'Mon App', dir: tmp() })).toThrowError(/Nom invalide/);
    expect(() => createApp({ name: 'a', dir: tmp() })).toThrowError(/Nom invalide/);
    expect(() => createApp({ name: 'mon-app', framework: 'svelte' as never, dir: tmp() })).toThrowError(/Framework inconnu/);
    expect(() => createApp({ name: 'mon-app', integration: 'iframe' as never, dir: tmp() })).toThrowError(/Intégration inconnue/);
  });
  it('intégrations native et webcomponent : refus explicite, rien n’est créé', () => {
    const dir = tmp();
    expect(() => createApp({ name: 'mon-app', integration: 'native', dir })).toThrowError(/pas encore disponible/);
    expect(existsSync(dir)).toBe(false);
  });
  it('répertoire existant non vide : refusé ; vide : accepté', () => {
    const dir = tmp();
    mkdirSync(dir, { recursive: true });
    expect(() => createApp({ name: 'mon-app', dir })).not.toThrow();
    expect(() => createApp({ name: 'mon-app', dir })).toThrowError(/n'est pas vide/);
    const other = tmp();
    mkdirSync(other, { recursive: true });
    writeFileSync(join(other, 'x.txt'), 'x');
    expect(() => createApp({ name: 'mon-app', dir: other })).toThrowError(/n'est pas vide/);
  });
  it('titre par défaut lisible, versions par défaut = celles installées', () => {
    const dir = tmp();
    createApp({ name: 'dossiers-etat-civil', dir });
    expect(readFileSync(join(dir, 'index.html'), 'utf8')).toContain('<title>Dossiers Etat Civil</title>');
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    expect(pkg.dependencies['@egen-civitas/sdk']).toMatch(/^\^\d+\.\d+\.\d+/);
  });
});
