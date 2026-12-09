'use strict';

/**
 * FW-22 : les globales de l'hôte (`window.offlineEnabled`, `window.egenBase`…) ne sont lues que par `esm-runtime-config`.
 * Les autres paquets passent par `getFrameworkConfig()` (clés) ou `getHostBridgeObject()` (capacité native).
 *
 * La liste des globales vient de la table de pont de `framework-configurables.json` : une clé qui déclare un pont
 * étend automatiquement le contrôle. `extraGlobals` ajoute les capacités qui ne sont pas des clés (`egenHostBridge`).
 * Les fonctions fournies par le shell (`getEgenSpaBase`) relèvent du contrat de shell (ADR-23, D3) et ne sont pas visées.
 */
const { readFileSync } = require('node:fs');
const path = require('node:path');

const DEFAULT_FILE = path.resolve(__dirname, '../../../framework/esm-runtime-config/framework-configurables.json');
const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
const cache = new Map();

function load(file, extra) {
  const cacheKey = file + '|' + extra.join(',');
  if (cache.has(cacheKey)) return cache.get(cacheKey);
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const map = new Map();
  for (const k of doc.keys) if (k.bridge) map.set(k.bridge.global, k.path);
  for (const name of extra) if (!map.has(name)) map.set(name, null);
  cache.set(cacheKey, map);
  return map;
}

/** Retire les enrobages TypeScript : `(window as any)`, `window!`, `<any>window`. */
function unwrap(node) {
  let n = node;
  while (n && (n.type === 'TSAsExpression' || n.type === 'TSNonNullExpression' || n.type === 'TSTypeAssertion')) n = n.expression;
  return n;
}

module.exports = {
  meta: {
    type: 'problem',
    docs: { description: 'Interdit la lecture directe des globales de l’hôte hors esm-runtime-config (FW-22)' },
    schema: [
      {
        type: 'object',
        properties: { configurablesFile: { type: 'string' }, extraGlobals: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      direct: 'Lecture directe de `window.{{name}}` : utiliser `getFrameworkConfig()` (clé « {{key}} »), voir esm-runtime-config (FW-22).',
      directCapability: 'Lecture directe de `window.{{name}}` : utiliser l’accesseur de capacité d’esm-runtime-config (FW-22).',
    },
  },
  create(context) {
    const options = context.options[0] || {};
    const globals = load(options.configurablesFile || DEFAULT_FILE, options.extraGlobals || ['egenHostBridge']);

    return {
      MemberExpression(node) {
        const object = unwrap(node.object);
        if (!object || object.type !== 'Identifier' || !GLOBAL_OBJECTS.has(object.name)) return;
        let name = null;
        if (!node.computed && node.property.type === 'Identifier') name = node.property.name;
        else if (node.computed && node.property.type === 'Literal' && typeof node.property.value === 'string') name = node.property.value;
        if (name === null || !globals.has(name)) return;
        const key = globals.get(name);
        context.report(
          key === null
            ? { node, messageId: 'directCapability', data: { name } }
            : { node, messageId: 'direct', data: { name, key } },
        );
      },
    };
  },
};
