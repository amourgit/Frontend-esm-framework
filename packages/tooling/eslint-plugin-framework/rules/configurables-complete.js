'use strict';

/**
 * Règle C1 : « aucune valeur en dur sans clé ».
 *
 * Signale tout littéral chaîne égal à la valeur par défaut d'une clé « gardée » de `framework-configurables.json`
 * (chemin, nom d'en-tête, identifiant : voir `isGuarded` dans esm-runtime-config), ou commençant par cette valeur suivie de
 * `/` ou `?`. La valeur doit être lue par `getFrameworkConfig()`. La liste des clés vient du fichier généré : ajouter une clé
 * étend automatiquement le contrôle.
 *
 * Limites assumées : seules les valeurs distinctives sont détectées (un défaut comme « warn » ne peut pas l'être par
 * valeur) ; les valeurs construites dynamiquement ne le sont pas. Le reste relève de la revue.
 */
const { readFileSync } = require('node:fs');
const path = require('node:path');

const DEFAULT_FILE = path.resolve(__dirname, '../../../framework/esm-runtime-config/framework-configurables.json');
const cache = new Map();

function loadGuarded(file) {
  if (cache.has(file)) return cache.get(file);
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const guarded = doc.keys
    .filter((k) => k.guarded && typeof k.default === 'string')
    .map((k) => ({ key: k.path, value: k.default }))
    .sort((a, b) => b.value.length - a.value.length); // le plus long préfixe d'abord
  cache.set(file, guarded);
  return guarded;
}

function findMatch(value, guarded) {
  for (const g of guarded) {
    if (value === g.value || value.startsWith(g.value + '/') || value.startsWith(g.value + '?')) return g;
  }
  return null;
}

/** Littéraux qui désignent un module, pas une valeur : jamais signalés. */
function isModuleSpecifier(node) {
  const p = node.parent;
  if (!p) return false;
  return (
    p.type === 'ImportDeclaration' ||
    p.type === 'ImportExpression' ||
    p.type === 'ExportAllDeclaration' ||
    (p.type === 'ExportNamedDeclaration' && p.source === node) ||
    p.type === 'TSExternalModuleReference'
  );
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Interdit une valeur en dur égale au défaut d’une clé de configuration du framework (règle C1)',
    },
    schema: [{ type: 'object', properties: { configurablesFile: { type: 'string' } }, additionalProperties: false }],
    messages: {
      hardcoded:
        'La valeur « {{value}} » est le défaut de la clé de configuration « {{key}} » : la lire par getFrameworkConfig() au lieu d’une constante en dur (règle C1).',
    },
  },
  create(context) {
    const options = context.options[0] || {};
    const guarded = loadGuarded(options.configurablesFile || DEFAULT_FILE);

    function check(node, value) {
      if (typeof value !== 'string') return;
      const match = findMatch(value, guarded);
      if (match) context.report({ node, messageId: 'hardcoded', data: { value, key: match.key } });
    }

    return {
      Literal(node) {
        if (typeof node.value !== 'string' || isModuleSpecifier(node)) return;
        const p = node.parent;
        if (p && p.type === 'Property' && p.key === node && !p.computed) return; // clé d'objet : pas une valeur
        check(node, node.value);
      },
      TemplateLiteral(node) {
        if (node.expressions.length === 0 && node.quasis.length === 1) check(node, node.quasis[0].value.cooked);
      },
    };
  },
};
