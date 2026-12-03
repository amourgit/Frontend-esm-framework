import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  MAX_TARGET_DEPTH,
  TARGET_IDENTIFYING_KEYS,
  TARGET_KEYS,
  validateObservation,
  validateScript,
  validateTarget,
} from './script-validators.js';

type Rec = Record<string, any>;
type Mutation = [label: string, mutate: (v: Rec) => void, expected: string];

const annexD = (): Rec =>
  JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'annexe-d-script.json'), 'utf8'),
  );

function expectMutations(validate: (v: unknown) => string | null, base: () => Rec, mutations: Mutation[]): void {
  it.each(mutations)('refuse : %s', (_label, mutate, expected) => {
    const v = base();
    mutate(v);
    const error = validate(v);
    expect(error).not.toBeNull();
    expect(error).toContain(expected);
  });
}

/* ───────── validateTarget ───────── */

describe('validateTarget', () => {
  it.each([
    [{ role: 'button' }],
    [{ role: 'combobox', name: 'Département' }],
    [{ declaredId: 'save' }],
    [{ ref: 'e12' }],
    [{ label: 'Nom', within: { role: 'dialog', name: 'Nouveau vacataire' } }],
    [{ text: 'Enregistrer', nth: 1, appId: 'app-personnes', frameId: 'f1', route: '/personnes' }],
  ])('accepte %j', (target) => {
    expect(validateTarget(target)).toBeNull();
  });

  it.each([null, undefined, 'x', 3, []])('refuse une valeur non-objet : %s', (v) => {
    expect(validateTarget(v)).toBe('cible : objet attendu');
  });

  it('refuse une cible vide ou sans critère d’identification : elle serait résolue trop largement', () => {
    expect(validateTarget({})).toContain("au moins un critère d'identification");
    expect(validateTarget({ nth: 0 })).toContain("au moins un critère d'identification");
    expect(validateTarget({ appId: 'a', route: '/x', within: { role: 'dialog' } })).toContain(
      "au moins un critère d'identification",
    );
  });

  it('refuse un critère inconnu plutôt que de l’ignorer en silence', () => {
    expect(validateTarget({ role: 'button', color: 'red' })).toBe('cible : critère inconnu « color »');
  });

  it.each(['role', 'name', 'label', 'text', 'ref', 'declaredId', 'appId', 'frameId', 'route'])(
    'refuse %s vide, non textuel ou trop long',
    (key) => {
      for (const bad of ['', 5, 'x'.repeat(257)]) {
        expect(validateTarget({ role: 'button', [key]: bad })).toContain(`cible.${key}`);
      }
    },
  );

  it('refuse un nth négatif, décimal ou énorme', () => {
    for (const nth of [-1, 1.5, 501, '1']) expect(validateTarget({ role: 'button', nth })).toContain('cible.nth');
  });

  it('valide `within` récursivement, avec le chemin dans le message', () => {
    expect(validateTarget({ role: 'button', within: { color: 'red' } })).toBe(
      'cible.within : critère inconnu « color »',
    );
    expect(validateTarget({ role: 'button', within: { nth: 1 } })).toContain('cible.within : au moins un critère');
    expect(validateTarget({ role: 'button', within: 'x' })).toBe('cible.within : objet attendu');
  });

  it(`limite l’imbrication de « within » à ${MAX_TARGET_DEPTH} niveaux`, () => {
    let target: Rec = { role: 'x' };
    for (let i = 0; i < MAX_TARGET_DEPTH; i++) target = { role: 'x', within: target };
    expect(validateTarget(target)).toBeNull();
    expect(validateTarget({ role: 'x', within: target })).toContain('imbrication');
  });

  it('le libellé de l’emplacement se règle', () => {
    expect(validateTarget({}, 'action.target')).toContain('action.target :');
  });

  it('les listes de critères sont cohérentes avec le type Target', () => {
    for (const k of TARGET_IDENTIFYING_KEYS) expect(TARGET_KEYS).toContain(k);
  });
});

/* ───────── validateObservation ───────── */

describe('validateObservation', () => {
  it.each([
    [{ observe: 'route', equals: '/personnes' }],
    [{ observe: 'elementVisible', target: { role: 'form' } }],
    [{ observe: 'textContains', text: 'Fiche enregistrée' }],
    [{ observe: 'textContains', text: 'Fiche enregistrée', within: { role: 'status' } }],
    [{ observe: 'fieldValue', target: { label: 'Nom' }, equals: 'Mbadinga' }],
    [{ observe: 'fieldValue', target: { label: 'Nom' }, equals: '' }],
    [{ observe: 'recordField', field: 'department', equals: 'Mathématiques' }],
    [{ observe: 'dialogClosed' }],
  ])('accepte %j', (o) => {
    expect(validateObservation(o)).toBeNull();
  });

  it.each([null, undefined, 'x', 3, []])('refuse une valeur non-objet : %s', (v) => {
    expect(validateObservation(v)).toBe('observation : objet attendu');
  });

  it('refuse une forme d’observation inconnue', () => {
    expect(validateObservation({ observe: 'screenshot' })).toContain('observation.observe');
    expect(validateObservation({})).toContain('observation.observe');
  });

  it('refuse les champs manquants ou mal formés de chaque forme', () => {
    expect(validateObservation({ observe: 'route' })).toContain('observation.equals');
    expect(validateObservation({ observe: 'route', equals: '' })).toContain('observation.equals');
    expect(validateObservation({ observe: 'elementVisible' })).toBe('observation.target : objet attendu');
    expect(validateObservation({ observe: 'elementVisible', target: {} })).toContain(
      'observation.target : au moins un critère',
    );
    expect(validateObservation({ observe: 'textContains' })).toContain('observation.text');
    expect(validateObservation({ observe: 'textContains', text: 'a', within: {} })).toContain('observation.within');
    expect(validateObservation({ observe: 'fieldValue', equals: 'x' })).toContain('observation.target');
    expect(validateObservation({ observe: 'fieldValue', target: { label: 'N' } })).toContain('observation.equals');
    expect(validateObservation({ observe: 'fieldValue', target: { label: 'N' }, equals: 'x'.repeat(8193) })).toContain(
      'observation.equals',
    );
    expect(validateObservation({ observe: 'recordField', equals: 'x' })).toContain('observation.field');
    expect(validateObservation({ observe: 'recordField', field: 'd' })).toContain('observation.equals');
  });

  it('refuse les clés interdites et le libellé se règle', () => {
    const o = JSON.parse('{"observe":"dialogClosed","__proto__":{"x":1}}');
    expect(validateObservation(o, 'step.successCriteria')).toContain('step.successCriteria');
    expect(validateObservation(o)).toContain('clé interdite');
  });

  it('les bornes se règlent', () => {
    expect(
      validateObservation({ observe: 'route', equals: '/personnes' }, 'observation', { maxShortTextLength: 3 }),
    ).toContain('3 caractères au plus');
  });
});

/* ───────── validateScript ───────── */

const minimal = (): Rec => ({
  scriptId: 'scr_1',
  version: 1,
  title: 'Un script',
  owner: 'u_awa',
  visibility: 'private',
  parameters: [],
  steps: [
    {
      stepId: 's1',
      title: 'Étape',
      intent: 'Faire',
      mode: 'visual',
      actions: [{ capability: 'navigate', params: { route: '/x' } }],
    },
  ],
  meta: { apps: ['app-a'], runtimeVersion: '1.0.0', createdAt: '2026-11-25T10:42:17Z' },
});

describe('validateScript', () => {
  it('accepte l’annexe D du document d’architecture', () => {
    expect(validateScript(annexD())).toBeNull();
  });

  it('accepte un script minimal', () => {
    expect(validateScript(minimal())).toBeNull();
  });

  it('accepte un script complet : critères de réussite, style, verrou de mode, revue, versions d’applications', () => {
    const s = minimal();
    s.needsReview = true;
    s.meta.appVersions = { 'app-a': '2.3.1' };
    s.parameters = [
      { name: 'pwd', label: 'Mot de passe', type: 'text', required: true, sensitive: true },
      {
        name: 'nom',
        label: 'Nom',
        type: 'text',
        required: false,
        default: 'X',
        sample: 'Y',
        validation: { minLength: 2 },
      },
    ];
    s.steps[0].modeLocked = true;
    s.steps[0].style = 'didactic';
    s.steps[0].successCriteria = { observe: 'route', equals: '/x' };
    s.steps[0].actions[0].target = { role: 'button', name: '{{nom}}' };
    s.steps[0].actions[0].onlyIf = 'ui-field-absent';
    expect(validateScript(s)).toBeNull();
  });

  it.each([null, undefined, 3, 'x', []])('refuse une valeur non-objet : %s', (v) => {
    expect(validateScript(v)).toBe('script : objet attendu');
  });

  expectMutations(validateScript, minimal, [
    ['scriptId absent', (v) => delete v.scriptId, 'script.scriptId'],
    ['version 0', (v) => (v.version = 0), 'script.version'],
    ['version décimale', (v) => (v.version = 1.5), 'script.version'],
    ['titre vide', (v) => (v.title = ''), 'script.title'],
    ['owner absent', (v) => delete v.owner, 'script.owner'],
    ['visibilité inconnue', (v) => (v.visibility = 'public'), 'script.visibility'],
    ['needsReview non booléen', (v) => (v.needsReview = 'oui'), 'script.needsReview'],
    ['parameters non liste', (v) => (v.parameters = {}), 'script.parameters : liste attendue'],
    ['trop de paramètres', (v) => (v.parameters = new Array(501).fill({})), '500 éléments au plus'],
    ['paramètre non objet', (v) => (v.parameters = ['x']), 'script.parameters[0] : objet attendu'],
    [
      'nom de paramètre avec espace',
      (v) => (v.parameters = [{ name: 'a b', label: 'L', type: 'text', required: true }]),
      'script.parameters[0].name',
    ],
    [
      'nom de paramètre commençant par un chiffre',
      (v) => (v.parameters = [{ name: '1a', label: 'L', type: 'text', required: true }]),
      'script.parameters[0].name',
    ],
    [
      'nom de paramètre trop long',
      (v) => (v.parameters = [{ name: 'a'.repeat(65), label: 'L', type: 'text', required: true }]),
      'script.parameters[0].name',
    ],
    [
      'paramètre déclaré deux fois',
      (v) =>
        (v.parameters = [
          { name: 'a', label: 'L', type: 'text', required: true },
          { name: 'a', label: 'M', type: 'text', required: true },
        ]),
      '« a » déjà déclaré',
    ],
    [
      'label de paramètre vide',
      (v) => (v.parameters = [{ name: 'a', label: '', type: 'text', required: true }]),
      'script.parameters[0].label',
    ],
    [
      'type de paramètre inconnu',
      (v) => (v.parameters = [{ name: 'a', label: 'L', type: 'color', required: true }]),
      'script.parameters[0].type',
    ],
    [
      'required non booléen',
      (v) => (v.parameters = [{ name: 'a', label: 'L', type: 'text', required: 1 }]),
      'script.parameters[0].required',
    ],
    [
      'sensitive non booléen',
      (v) => (v.parameters = [{ name: 'a', label: 'L', type: 'text', required: true, sensitive: 'oui' }]),
      'script.parameters[0].sensitive',
    ],
    [
      'validation non objet',
      (v) => (v.parameters = [{ name: 'a', label: 'L', type: 'text', required: true, validation: 'x' }]),
      'script.parameters[0].validation',
    ],
    [
      'secret avec valeur par défaut',
      (v) =>
        (v.parameters = [
          { name: 'pwd', label: 'L', type: 'text', required: true, sensitive: true, default: 'hunter2' },
        ]),
      'ne peut porter ni valeur par défaut ni exemple',
    ],
    [
      'secret avec exemple',
      (v) =>
        (v.parameters = [
          { name: 'pwd', label: 'L', type: 'text', required: true, sensitive: true, sample: 'hunter2' },
        ]),
      'ne peut porter ni valeur par défaut ni exemple',
    ],
    ['steps absent', (v) => delete v.steps, 'script.steps : liste non vide attendue'],
    ['steps vide', (v) => (v.steps = []), 'script.steps : liste non vide attendue'],
    ['trop d’étapes', (v) => (v.steps = new Array(501).fill({})), '500 éléments au plus'],
    ['étape non objet', (v) => (v.steps = [3]), 'script.steps[0] : objet attendu'],
    ['stepId absent', (v) => delete v.steps[0].stepId, 'script.steps[0].stepId'],
    ['stepId en double', (v) => v.steps.push({ ...v.steps[0] }), 'script.steps[1].stepId : « s1 » déjà utilisé'],
    ['titre d’étape vide', (v) => (v.steps[0].title = ''), 'script.steps[0].title'],
    ['intent absent', (v) => delete v.steps[0].intent, 'script.steps[0].intent'],
    ['mode inconnu', (v) => (v.steps[0].mode = 'provider'), 'script.steps[0].mode'],
    ['modeLocked non booléen', (v) => (v.steps[0].modeLocked = 'oui'), 'script.steps[0].modeLocked'],
    ['style inconnu', (v) => (v.steps[0].style = 'bavard'), 'script.steps[0].style'],
    [
      'critère de réussite invalide',
      (v) => (v.steps[0].successCriteria = { observe: 'route' }),
      'script.steps[0].successCriteria.equals',
    ],
    ['actions absent', (v) => delete v.steps[0].actions, 'script.steps[0].actions : liste non vide attendue'],
    ['actions vide', (v) => (v.steps[0].actions = []), 'script.steps[0].actions : liste non vide attendue'],
    [
      'trop d’actions',
      (v) => (v.steps[0].actions = new Array(501).fill({})),
      'script.steps[0].actions : 500 éléments au plus',
    ],
    ['action non objet', (v) => (v.steps[0].actions = ['x']), 'script.steps[0].actions[0] : objet attendu'],
    ['capability absente', (v) => delete v.steps[0].actions[0].capability, 'script.steps[0].actions[0].capability'],
    [
      'capability en majuscules',
      (v) => (v.steps[0].actions[0].capability = 'UI.Click'),
      'script.steps[0].actions[0].capability',
    ],
    [
      'cible sans critère',
      (v) => (v.steps[0].actions[0].target = {}),
      'script.steps[0].actions[0].target : au moins un critère',
    ],
    ['params absent', (v) => delete v.steps[0].actions[0].params, 'script.steps[0].actions[0].params : objet attendu'],
    ['onlyIf inconnu', (v) => (v.steps[0].actions[0].onlyIf = 'toujours'), 'script.steps[0].actions[0].onlyIf'],
    [
      'variable non déclarée',
      (v) => (v.steps[0].actions[0].params.route = '{{inconnue}}'),
      '« {{inconnue}} » ne renvoie à aucun paramètre déclaré',
    ],
    [
      'variable non déclarée dans une cible',
      (v) => (v.steps[0].actions[0].target = { name: '{{ghost}}' }),
      '« {{ghost}} »',
    ],
    [
      'variable non déclarée dans une liste',
      (v) => (v.steps[0].actions[0].params.list = ['{{ghost}}']),
      '« {{ghost}} »',
    ],
    ['meta absent', (v) => delete v.meta, 'script.meta : objet attendu'],
    ['meta.apps vide', (v) => (v.meta.apps = []), 'script.meta.apps'],
    ['meta.apps non liste', (v) => (v.meta.apps = 'a'), 'script.meta.apps'],
    ['meta.apps avec un texte vide', (v) => (v.meta.apps = ['']), 'script.meta.apps'],
    [
      'meta.apps trop longue',
      (v) => (v.meta.apps = new Array(501).fill('a')),
      'script.meta.apps : 500 éléments au plus',
    ],
    ['runtimeVersion invalide', (v) => (v.meta.runtimeVersion = '1.0'), 'script.meta.runtimeVersion'],
    ['createdAt invalide', (v) => (v.meta.createdAt = 'hier'), 'script.meta.createdAt'],
    ['appVersions non objet', (v) => (v.meta.appVersions = 'x'), 'script.meta.appVersions : objet attendu'],
    ['appVersions avec une version vide', (v) => (v.meta.appVersions = { a: '' }), 'script.meta.appVersions'],
    [
      'appVersions trop grande',
      (v) => (v.meta.appVersions = Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`a${i}`, '1']))),
      '500 entrées au plus',
    ],
    ['clé interdite', (v) => (v.steps[0].actions[0].params = JSON.parse('{"__proto__":{"x":1}}')), 'clé interdite'],
    ['script trop gros', (v) => (v.steps[0].actions[0].params.blob = 'x'.repeat(300 * 1024)), 'trop gros'],
  ]);

  it('une variable `{{nom}}` déclarée est acceptée, avec ou sans espaces autour du nom', () => {
    const s = minimal();
    s.parameters = [{ name: 'dept', label: 'Département', type: 'choice', required: true }];
    s.steps[0].actions[0].params = {
      a: '{{dept}}',
      b: '{{ dept }}',
      c: ['x {{dept}} y'],
      d: { e: '{{dept}}' },
      n: 5,
      f: null,
    };
    expect(validateScript(s)).toBeNull();
  });

  it('les bornes se règlent', () => {
    expect(validateScript(minimal(), { maxArrayLength: 0 })).toContain('0 éléments au plus');
  });
});
