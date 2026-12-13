import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  matchAll,
  matchAny,
  matchAtLeast,
  createMatchingEngine,
  matchExactly,
  getMatchingStore,
  matchNone,
  matchRule,
} from './index';
import type { MatcherSpec, MatchEvent, NodeSpec } from './index';
import { isSafeTarget } from './actions';
import { isRiskyPattern } from './regex';
import { groupVerdict } from './evaluate';

const one = (match: NodeSpec, extra: Partial<MatcherSpec> = {}): MatcherSpec => ({ id: 'm', match, ...extra });
const outcomeOf = async (match: NodeSpec, input: unknown, context?: unknown) =>
  (await createMatchingEngine({ matchers: [one(match)] }).match(input, { context })).outcome;
const yes = matchRule('a', 'equals', 1);
const no = matchRule('a', 'equals', 2);
const broken = matchRule('absent', 'equals', 1);

describe('logique des groupes', () => {
  it.each([
    ['ET vrai', matchAll([yes, yes]), 'matched'],
    ['ET faux', matchAll([yes, no]), 'mismatched'],
    ['ET avec erreur', matchAll([yes, broken]), 'error'],
    ['ET faux malgré une erreur', matchAll([broken, no]), 'mismatched'],
    ['OU vrai malgré une erreur', matchAny([broken, yes]), 'matched'],
    ['OU faux', matchAny([no, no]), 'mismatched'],
    ['OU avec erreur', matchAny([no, broken]), 'error'],
    ['aucun', matchNone([no, no]), 'matched'],
    ['aucun avec erreur', matchNone([no, broken]), 'error'],
    ['au moins 2', matchAtLeast(2, [yes, no, yes]), 'matched'],
    ['exactement 1', matchExactly(1, [yes, yes, no]), 'mismatched'],
    ['imbriqué (a ET b) OU c', matchAny([matchAll([yes, no]), matchAll([yes, yes])]), 'matched'],
    ['négation', { ...yes, negate: true }, 'mismatched'],
    ['négation d’une erreur', { ...broken, negate: true }, 'error'],
  ] as const)('%s', async (_name, match, expected) => {
    expect(await outcomeOf(match as NodeSpec, { a: 1 })).toBe(expected);
    const parallel = 'rules' in match ? { ...match, execution: 'parallel' as const } : match;
    expect(await outcomeOf(parallel as NodeSpec, { a: 1 })).toBe(expected);
  });

  it('reste indécis tant que le résultat peut changer', () => {
    expect(groupVerdict('all', { matched: 1, mismatched: 0, error: 0 }, 1)).toBeNull();
    expect(groupVerdict({ exactly: 1 }, { matched: 1, mismatched: 0, error: 0 }, 1)).toBeNull();
  });
});

describe('types, normalisation et opérateurs', () => {
  it.each([
    [
      'chaîne normalisée',
      matchRule('v', 'equals', 'Éléphant', { type: 'string', normalize: ['trim', 'lowercase', 'strip-accents'] }),
      '  ELEPHANT ',
      'matched',
    ],
    ['regex', matchRule('v', 'regex', { pattern: '^[A-Z]{3}-\\d+$', flags: 'g' }), 'ABC-12', 'matched'],
    ['type refusé', matchRule('v', 'gt', 3, { type: 'number' }), '12', 'error'],
    ['conversion demandée', matchRule('v', 'gt', 3, { type: 'number', coerce: true }), '12', 'matched'],
    [
      'date',
      matchRule('v', 'between', { min: '2026-01-01', max: '2026-12-31' }, { type: 'date' }),
      '2026-12-12',
      'matched',
    ],
    ['égalité de dates', matchRule('v', 'equals', '2026-12-12', { type: 'date' }), '2026-12-12', 'matched'],
    ['date parmi une liste', matchRule('v', 'oneOf', ['2026-12-12'], { type: 'date' }), '2026-12-12', 'matched'],
    ['date inexistante', matchRule('v', 'exists', undefined, { type: 'date' }), '2026-02-31', 'error'],
    ['email', matchRule('v', 'endsWith', '.ga', { type: 'email' }), 'a@b.ga', 'matched'],
    ['chaque élément', matchRule('v', 'gt', 0, { type: 'number', each: 'every' }), [1, 2], 'matched'],
    ['liste vide', matchRule('v', 'gt', 0, { each: 'every' }), [], 'mismatched'],
    ['longueur', matchRule('v', 'length', { min: 2, max: 3 }), 'abcd', 'mismatched'],
    ['comparaison impossible', matchRule('v', 'gt', 3), {}, 'error'],
  ] as const)('%s', async (_name, match, value, expected) => {
    expect(await outcomeOf(match, { v: value })).toBe(expected);
  });

  it('résout $ref et $context, et échoue si la référence manque', async () => {
    const same = matchRule('a', 'equals', { $ref: 'b' });
    expect(await outcomeOf(same, { a: 1, b: 1 })).toBe('matched');
    expect(await outcomeOf(same, { a: 1 })).toBe('error');
    expect(await outcomeOf(matchRule('a', 'oneOf', { $context: 'allowed' }), { a: 1 }, { allowed: [1] })).toBe(
      'matched',
    );
  });

  it('accepte un type et un opérateur asynchrone de l’application', async () => {
    const engine = createMatchingEngine({
      dataTypes: [
        { name: 'code', parse: (v) => (typeof v === 'string' ? { ok: true, value: v.slice(1) } : { ok: false }) },
      ],
      operators: [{ name: 'known', evaluate: async (v) => v === '42' }],
      matchers: [one(matchRule(undefined, 'known', undefined, { type: 'code' }))],
    });
    expect((await engine.match('#42')).outcome).toBe('matched');
  });

  it('transforme un délai dépassé ou une exception en erreur', async () => {
    const engine = createMatchingEngine({
      operators: [
        { name: 'hang', evaluate: () => new Promise<boolean>(() => {}) },
        { name: 'boom', evaluate: () => Promise.reject(new Error('x')) },
      ],
      matchers: [one(matchAny([matchRule('a', 'hang', undefined, { timeoutMs: 10 }), matchRule('a', 'boom')]))],
    });
    const result = await engine.match({ a: 1 });
    expect(result.outcome).toBe('error');
    expect(result.nodes['m/n.0'].reason).toBe('timeout');
    expect(result.nodes['m/n.1'].reason).toBe('operator-error');
  });
});

describe('ordre, portes et catégories', () => {
  it('respecte la priorité, le court-circuit et la porte `when`', async () => {
    const seen: string[] = [];
    const engine = createMatchingEngine({
      operators: [{ name: 'trace', prepare: (p) => p, evaluate: (_v, p) => (seen.push(p), p !== 'stop') }],
      matchers: [
        one(
          matchAll([
            matchRule('a', 'trace', 'never'),
            matchRule('a', 'trace', 'first', { priority: 2 }),
            matchRule('a', 'trace', 'gated', { priority: 3, when: no }),
            matchRule('a', 'trace', 'stop', { priority: 1 }),
          ]),
        ),
      ],
    });
    const result = await engine.match({ a: 1 });
    expect(seen).toEqual(['first', 'stop']);
    expect(result.nodes['m/n.0'].status).toBe('skipped');
    expect(result.nodes['m/n.2'].reason).toBe('gate');
  });

  it('first-match s’arrête au premier succès, et aussi sur une erreur', async () => {
    const engine = createMatchingEngine({
      categories: { route: { strategy: 'first-match' } },
      matchers: [
        { id: 'low', category: 'route', match: yes },
        { id: 'high', category: 'route', priority: 10, match: matchRule('z', 'equals', 1) },
      ],
    });
    expect((await engine.match({ a: 1, z: 1 })).categories.route).toMatchObject({
      matched: ['high'],
      skipped: ['low'],
    });
    expect((await engine.match({ a: 1 })).categories.route).toMatchObject({ outcome: 'error', skipped: ['low'] });
  });

  it('refuse un filtre inconnu', () => {
    const engine = createMatchingEngine({ matchers: [one(yes)] });
    expect(() => engine.run({}, { categories: ['nope'] })).toThrow(/sans matcher/);
  });
});

describe('progression temps réel', () => {
  it('publie les états puis les événements, sans la donnée', async () => {
    const engine = createMatchingEngine({ matchers: [one(matchAll([matchRule('secret', 'exists'), yes]))] });
    const run = engine.run({ a: 1, secret: 'S3CRET' });
    const ratios: number[] = [];
    const events: MatchEvent[] = [];
    run.subscribe((s) => ratios.push(s.progress.ratio));
    run.onEvent((e) => events.push(e));
    run.subscribe(() => {
      throw new Error('abonné fautif');
    });
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    await run.result;
    silence.mockRestore();
    expect(ratios[ratios.length - 1]).toBe(1);
    expect([...ratios].sort()).toEqual(ratios);
    expect(events[0].type).toBe('run:start');
    expect(events[events.length - 1].type).toBe('run:end');
    expect(JSON.stringify([events, run.getSnapshot()])).not.toContain('S3CRET');
  });
});

describe('actions et sécurité', () => {
  afterEach(() => vi.useRealTimers());

  it('exécute les actions dans l’ordre du plan, après l’évaluation', async () => {
    const log: string[] = [];
    const say = (text: string) => ({ type: 'say', params: { text } });
    const engine = createMatchingEngine({
      actions: [{ name: 'say', run: (p: { text: string }) => void log.push(p.text) }],
      categories: { default: { actions: { onMatch: [say('category')] } } },
      runActions: { onMatch: [say('run')] },
      matchers: [
        one(
          matchAll(
            [
              { ...yes, actions: { onMatch: [say('rule')] } },
              { ...no, negate: true },
            ],
            {
              execution: 'parallel',
              actions: { onMatch: [say('group')], onMismatch: [say('never')] },
            },
          ),
          { actions: { onMatch: [say('matcher')] } },
        ),
      ],
    });
    await engine.match({ a: 1 });
    expect(log).toEqual(['rule', 'group', 'matcher', 'category', 'run']);
    log.length = 0;
    await engine.match({ a: 1 }, { actionTiming: 'immediate' });
    expect(log).toEqual(['rule', 'group', 'matcher', 'category', 'run']);
    log.length = 0;
    const planned = await engine.match({ a: 1 }, { dryRun: true });
    expect(log).toEqual([]);
    expect(planned.actions.every((a) => a.status === 'planned')).toBe(true);
  });

  it('publie dans un store préfixé, sans la donnée par défaut', async () => {
    const engine = createMatchingEngine({
      matchers: [
        one(yes, { actions: { onMatch: [{ type: 'store', params: { name: 't', key: 'last', mode: 'append' } }] } }),
      ],
    });
    await engine.match({ a: 1, secret: 'S3CRET' });
    const state = getMatchingStore('t').getState();
    expect((state.last as unknown[]).length).toBe(1);
    expect(JSON.stringify(state)).not.toContain('S3CRET');
  });

  it('applique authorize, allowedActions et les échecs bloquants', async () => {
    const toast = vi.fn(() => {
      throw new Error('panne');
    });
    const notify = vi.fn();
    const actions = {
      onMatch: [
        { type: 'toast', params: { title: 'a' }, onFailure: 'stop' as const },
        { type: 'notify', params: { title: 'b' } },
      ],
    };
    const failed = await createMatchingEngine({ ports: { toast, notify }, matchers: [one(yes, { actions })] }).match({
      a: 1,
    });
    expect(failed.actions.map((a) => a.status)).toEqual(['failed']);
    expect(notify).not.toHaveBeenCalled();
    const denied = await createMatchingEngine({
      ports: { toast, notify },
      policy: { authorize: () => false },
      matchers: [one(yes, { actions })],
    }).match({ a: 1 });
    expect(denied.actions.map((a) => a.status)).toEqual(['denied', 'denied']);
    expect(() =>
      createMatchingEngine({
        ports: { toast, notify },
        policy: { allowedActions: [] },
        matchers: [one(yes, { actions })],
      }),
    ).toThrow(/interdite/);
    expect(() => createMatchingEngine({ matchers: [one(yes, { actions })] })).toThrow(/port/);
  });

  it('refuse les redirections externes non autorisées', () => {
    expect(isSafeTarget('/accueil', [])).toBe(true);
    expect(isSafeTarget('${egenSpaBase}/accueil', [])).toBe(true);
    for (const bad of [
      '//mal.com',
      '/\\mal.com',
      'javascript:alert(1)',
      'https://mal.com',
      '${egenSpaBase}@mal.com',
      ' /a',
    ]) {
      expect(isSafeTarget(bad, [])).toBe(false);
    }
    expect(isSafeTarget('https://ok.org/x', ['https://ok.org'])).toBe(true);
  });

  it.each([
    ['clé inconnue', { ...yes, onMissmatch: [] }, /inconnue/],
    ['opérateur inconnu', matchRule('a', 'nope'), /opérateur/],
    ['regex dangereuse', matchRule('a', 'regex', '(a+)+$'), /refusé/],
    ['regex venant de la donnée', matchRule('a', 'regex', { pattern: { $ref: 'p' } }), /référence/],
    ['chemin interdit', matchRule('__proto__.x', 'exists'), /chemin/],
    ['groupe vide', matchAll([]), /au moins/],
    ['fonction', matchRule('a', 'equals', () => 1), /fonction/],
    [
      'identifiants en double',
      matchAll([
        { ...yes, id: 'x' },
        { ...no, id: 'x' },
      ]),
      /double/,
    ],
    ['seuil impossible', matchAtLeast(3, [yes]), /entier/],
  ] as const)('rejette à l’enregistrement : %s', (_name, match, message) => {
    expect(() => createMatchingEngine({ matchers: [one(match as NodeSpec)] })).toThrow(message);
  });

  it('détecte les motifs à risque sans refuser les motifs courants', () => {
    for (const risky of ['(a+)+', '(a|aa)*', '((ab)*c)+', '(x)\\1', '(\\d{1,3})+'])
      expect(isRiskyPattern(risky)).toBe(true);
    for (const safe of ['^\\d{3}-\\d+$', '^(\\+241)?\\d{8}$', '[(a+)]+', '^(ab)+$'])
      expect(isRiskyPattern(safe)).toBe(false);
  });

  it('protège la donnée et la configuration contre les modifications', async () => {
    const config = one(matchRule('a', 'oneOf', [1]));
    const input = { a: 1 };
    const engine = createMatchingEngine({ matchers: [config] });
    (config.match as { params: number[] }).params[0] = 2;
    const run = engine.run(input);
    expect((await run.result).outcome).toBe('matched');
  });

  it('échoue proprement sur une donnée cyclique', async () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    const result = await createMatchingEngine({ matchers: [one(yes)] }).match(cyclic);
    expect(result).toMatchObject({ status: 'failed', outcome: 'error' });
    expect(Object.values(result.nodes).map((n) => n.status)).toEqual(['skipped']);
  });

  it('après un échec, plus rien n’est en attente', async () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    const run = createMatchingEngine({ matchers: [one(yes)] }).run(cyclic);
    await run.result;
    expect(run.getSnapshot()).toMatchObject({ matchers: { m: 'skipped' }, categories: { default: 'skipped' } });
  });

  it('annulation et délai : erreur, aucune action différée', async () => {
    const toast = vi.fn();
    const engine = createMatchingEngine({
      ports: { toast },
      operators: [{ name: 'hang', evaluate: () => new Promise<boolean>(() => {}) }],
      runActions: { onError: [{ type: 'toast', params: { title: 'x' } }] },
      matchers: [
        one(
          matchAny([yes, matchRule('a', 'hang')], {
            shortCircuit: false,
            actions: { onMatch: [{ type: 'toast', params: { title: 'y' } }] },
          }),
        ),
      ],
    });
    const run = engine.run({ a: 1 });
    setTimeout(() => run.cancel(), 5);
    expect(await run.result).toMatchObject({ status: 'cancelled', outcome: 'error' });
    expect(await engine.match({ a: 1 }, { timeoutMs: 5 })).toMatchObject({ status: 'timed-out', outcome: 'error' });
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('mode immédiat (test)', () => {
  const inputs = [{ a: 1 }, { a: 2 }, { a: null }, {}, { a: '1' }];
  const trees: NodeSpec[] = [
    yes,
    { ...yes, negate: true },
    matchAll([yes, broken]),
    matchAny([broken, yes]),
    matchNone([no, broken]),
    matchRule('a', 'gt', 0, { type: 'number', onMissing: 'skip' }),
    matchRule('a', 'equals', 1, { when: yes }),
  ];

  it('décide exactement comme run()', async () => {
    for (const tree of trees) {
      const engine = createMatchingEngine({ matchers: [one(tree)] });
      for (const input of inputs) {
        const full = await engine.match(input);
        expect(engine.test(input).outcome).toBe(full.outcome);
      }
    }
  });

  it('respecte first-match et n’exécute aucune action', () => {
    const toast = vi.fn();
    const engine = createMatchingEngine({
      ports: { toast },
      categories: { r: { strategy: 'first-match' } },
      matchers: [
        {
          id: 'high',
          category: 'r',
          priority: 1,
          match: yes,
          actions: { onMatch: [{ type: 'toast', params: { title: 't' } }] },
        },
        { id: 'low', category: 'r', match: yes },
      ],
    });
    expect(engine.test({ a: 1 }).matchers).toEqual({ high: 'matched', low: 'skipped' });
    expect(toast).not.toHaveBeenCalled();
  });

  it('refuse bruyamment un opérateur asynchrone', () => {
    const engine = createMatchingEngine({
      operators: [{ name: 'later', evaluate: async () => true }],
      matchers: [one(matchRule('a', 'later'))],
    });
    expect(() => engine.test({ a: 1 })).toThrow(/asynchrone/);
  });
});

describe('mode immédiat après enregistrement à chaud', () => {
  it('tient compte des matchers ajoutés puis retirés', () => {
    const engine = createMatchingEngine();
    expect(engine.test({ a: 1 }).outcome).toBe('skipped');
    const remove = engine.register(one(yes));
    expect(engine.test({ a: 1 }).outcome).toBe('matched');
    remove();
    expect(engine.test({ a: 1 }).outcome).toBe('skipped');
  });
});
