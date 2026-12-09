'use strict';
const { RuleTester } = require('eslint');
const t = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const rule = require('../rules/no-direct-globals');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ndg-'));
const fixture = path.join(dir, 'configurables.json');
fs.writeFileSync(
  fixture,
  JSON.stringify({
    keys: [
      { path: 'offline.enabled', bridge: { global: 'offlineEnabled', transform: 'truthy' } },
      { path: 'paths.apiBase', bridge: { global: 'egenBase', transform: 'string' } },
      { path: 'paths.restBase' },
    ],
  }),
);
const options = [{ configurablesFile: fixture, extraGlobals: ['egenHostBridge'] }];

RuleTester.describe = t.describe;
RuleTester.it = t.it;
RuleTester.itOnly = t.it.only;
const ruleTester = new RuleTester({
  parser: require.resolve('@typescript-eslint/parser'),
  parserOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

ruleTester.run('no-direct-globals', rule, {
  valid: [
    { code: 'const a = getFrameworkConfig().offline.enabled;', options },
    { code: 'const x = window.location.href;', options }, // globale du navigateur, pas du pont
    { code: 'const y = window.getEgenSpaBase();', options }, // API du shell : hors périmètre (ADR-23)
    { code: 'const z = other.offlineEnabled;', options }, // pas sur window
    { code: 'const o = { offlineEnabled: true };', options }, // clé d'objet
    { code: "if ('offlineEnabled' in config) {}", options },
    { code: 'function f(offlineEnabled) { return offlineEnabled; }', options },
  ],
  invalid: [
    { code: 'if (window.offlineEnabled) {}', options, errors: [{ messageId: 'direct', data: { name: 'offlineEnabled', key: 'offline.enabled' } }] },
    { code: 'const b = window.egenBase + path;', options, errors: [{ messageId: 'direct', data: { name: 'egenBase', key: 'paths.apiBase' } }] },
    { code: "const c = window['egenBase'];", options, errors: 1 },
    { code: 'const d = globalThis.offlineEnabled;', options, errors: 1 },
    { code: 'const e = (window as any).offlineEnabled;', options, errors: 1 },
    { code: 'const f = (window as { egenHostBridge?: unknown }).egenHostBridge;', options, errors: [{ messageId: 'directCapability', data: { name: 'egenHostBridge' } }] },
    { code: 'window.offlineEnabled = true;', options, errors: 1 },
    { code: 'const g = typeof window !== "undefined" && window.egenBase;', options, errors: 1 },
  ],
});
