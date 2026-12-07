import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scanText, isInScope, compare, scanRepo, BASELINE_PATH, WORDS } from './check-no-business-code.mjs';

test('détecte les mots interdits, au singulier et au pluriel, quelle que soit la casse', () => {
  assert.deepEqual(scanText('Plugins plugin PLUGIN'), { plugin: 3 });
  assert.deepEqual(scanText('const espaces = catalogues;'), { espace: 1, catalogue: 1 });
  assert.deepEqual(scanText('lieu lieux Lieu'), { lieu: 3 });
  assert.deepEqual(scanText('patients, concept, concepts'), { patient: 1, concept: 2 });
});

test('détecte les accents (éditeur, élève, étudiant)', () => {
  assert.deepEqual(scanText('Éditeur élèves étudiant'), { editeur: 1, eleve: 1, etudiant: 1 });
});

test('voit les mots dans les identifiants camelCase, snake_case et kebab-case', () => {
  assert.deepEqual(scanText('const SitePicker = 1; sites_list; plugin-manager'), { site: 2, plugin: 1 });
  assert.deepEqual(scanText('getTenantId()'), { tenant: 1 });
});

test('ne confond pas avec des mots plus longs', () => {
  assert.deepEqual(scanText('website composite opposite plugged conceptual siteless'), {});
  assert.deepEqual(scanText('const a = 1; // texte neutre'), {});
});

test('location : l’accès technique au navigateur ne compte pas, le sens métier compte', () => {
  assert.deepEqual(
    scanText('window.location.href; document.location; location.pathname; win?.location; useLocation()'),
    {},
  );
  assert.deepEqual(scanText('const location = pickLocation(); useLocations'), { location: 3 });
});

test('tenant est ignoré dans esm-tenant uniquement', () => {
  assert.deepEqual(scanText('tenantId tenant', { skipTenant: true }), {});
  assert.deepEqual(scanText('tenantId tenant', { skipTenant: false }), { tenant: 2 });
  assert.deepEqual(scanText('plugin tenant', { skipTenant: true }), { plugin: 1 });
});

test('périmètre : source des paquets du framework, hors tests et mocks', () => {
  assert.equal(isInScope('packages/framework/esm-api/src/a.ts'), true);
  assert.equal(isInScope('packages/framework/esm-api/src/a.tsx'), true);
  assert.equal(isInScope('packages/framework/esm-api/src/a.test.ts'), false);
  assert.equal(isInScope('packages/framework/esm-api/src/__tests__/a.ts'), false);
  assert.equal(isInScope('packages/framework/esm-api/mock.ts'), false);
  assert.equal(isInScope('packages/framework/esm-api/src/types.d.ts'), false);
  assert.equal(isInScope('packages/framework/esm-api/README.md'), false);
  assert.equal(isInScope('packages/shell/esm-app-shell/src/a.ts'), false);
  assert.equal(isInScope('packages/framework/esm-api/dist/a.js'), false);
});

test('cliquet : une occurrence ajoutée ou un nouveau fichier est une violation ; une baisse est une amélioration', () => {
  const baseline = { 'packages/framework/a/src/x.ts': { site: 2 } };
  assert.deepEqual(compare({ 'packages/framework/a/src/x.ts': { site: 2 } }, baseline), {
    violations: [],
    improvements: [],
  });
  assert.equal(compare({ 'packages/framework/a/src/x.ts': { site: 3 } }, baseline).violations.length, 1);
  assert.equal(compare({ 'packages/framework/a/src/x.ts': { site: 2, plugin: 1 } }, baseline).violations.length, 1);
  assert.equal(
    compare({ ...baseline, 'packages/framework/b/src/y.ts': { patient: 1 } }, baseline).violations.length,
    1,
  );
  const better = compare({ 'packages/framework/a/src/x.ts': { site: 1 } }, baseline);
  assert.equal(better.violations.length, 0);
  assert.equal(better.improvements.length, 1);
  assert.equal(compare({}, baseline).improvements.length, 1);
});

test('le dépôt réel respecte la baseline (aucune occurrence ajoutée)', () => {
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
  assert.deepEqual(baseline.words, WORDS);
  assert.deepEqual(compare(scanRepo(), baseline.files).violations, []);
});
