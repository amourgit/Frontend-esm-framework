'use strict';
const { RuleTester } = require('eslint');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const rule = require('../rules/configurables-complete');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-'));
const fixture = path.join(dir, 'configurables.json');
fs.writeFileSync(
  fixture,
  JSON.stringify({
    keys: [
      { path: 'paths.restBase', default: '/ws/rest/v1', guarded: true },
      { path: 'paths.themeEndpoint', default: '/api/theme', guarded: true },
      { path: 'paths.themeAppliedEndpoint', default: '/api/theme/applied', guarded: true },
      { path: 'http.header', default: 'Disable-WWW-Authenticate', guarded: true },
      { path: 'logging.level', default: 'warn', guarded: false },
      { path: 'http.timeoutMs', default: 5000, guarded: false },
    ],
  }),
);
const options = [{ configurablesFile: fixture }];

const ruleTester = new RuleTester({
  parser: require.resolve('@typescript-eslint/parser'),
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

// RuleTester d'ESLint 8 s'exécute via describe/it globaux : on les branche sur node:test.
const t = require('node:test');
RuleTester.describe = t.describe;
RuleTester.it = t.it;
RuleTester.itOnly = t.it.only;

ruleTester.run('configurables-complete', rule, {
  valid: [
    { code: "const a = 'texte quelconque';", options },
    { code: "const level = 'warn';", options }, // défaut non gardé : non détectable par valeur
    { code: "import x from '/ws/rest/v1';", options }, // spécificateur de module
    { code: "export * from '/api/theme';", options },
    { code: "const o = { '/api/theme': 1 };", options }, // clé d'objet
    { code: 'const p = `${base}/session`;', options }, // gabarit avec expression
    { code: "const q = '/ws/rest/v10';", options }, // préfixe sans frontière
    { code: "const r = '/api/themes';", options },
    { code: 'const n = 5000;', options },
    { code: "type A = Record<string, string>; const b = 'X-Autre';", options },
  ],
  invalid: [
    {
      code: "export const restBaseUrl = '/ws/rest/v1';",
      options,
      errors: [{ messageId: 'hardcoded', data: { value: '/ws/rest/v1', key: 'paths.restBase' } }],
    },
    {
      code: "fetch('/ws/rest/v1/session');",
      options,
      errors: [{ messageId: 'hardcoded', data: { value: '/ws/rest/v1/session', key: 'paths.restBase' } }],
    },
    { code: "fetch('/ws/rest/v1?limit=1');", options, errors: 1 },
    {
      code: 'const u = `/api/theme`;',
      options,
      errors: [{ messageId: 'hardcoded', data: { value: '/api/theme', key: 'paths.themeEndpoint' } }],
    },
    // le plus long préfixe l'emporte : la clé « applied » est citée, pas « themeEndpoint »
    {
      code: "const v = '/api/theme/applied';",
      options,
      errors: [{ messageId: 'hardcoded', data: { value: '/api/theme/applied', key: 'paths.themeAppliedEndpoint' } }],
    },
    {
      code: "h['Disable-WWW-Authenticate'] = 'true';",
      options,
      errors: [{ messageId: 'hardcoded', data: { value: 'Disable-WWW-Authenticate', key: 'http.header' } }],
    },
  ],
});

test('charge le vrai fichier framework-configurables.json par défaut et signale ses défauts', () => {
  const { Linter } = require('eslint');
  const linter = new Linter();
  linter.defineParser('ts', require('@typescript-eslint/parser'));
  linter.defineRule('cc', rule);
  const messages = linter.verify("export const restBaseUrl = '/ws/rest/v1';", {
    parser: 'ts',
    parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
    rules: { cc: 'error' },
  });
  assert.equal(messages.length, 1);
  assert.match(messages[0].message, /paths\.restBase/);
});
