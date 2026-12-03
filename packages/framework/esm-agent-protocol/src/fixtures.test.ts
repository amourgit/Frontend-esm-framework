/**
 * Tests de contrat : les exemples du document d'architecture (annexes B, C, D, E) et le plan du
 * scénario S4 sont passés aux validateurs et recoupés entre eux. Si la documentation et le code
 * divergent, un de ces tests échoue.
 *
 * Les fixtures sont extraites du document par `scripts/sync-fixtures.mjs` (jamais retapées).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { planS4 } from './__fixtures__/plan-run-s4.js';
import { ERROR_CODES } from './error-codes.js';
import {
  EXECUTION_MODES,
  JOURNAL_ACTOR_KINDS,
  PLANES,
  RISK_CLASSES,
  validateCapabilityDescriptor,
  validateRunEvent,
  validateToolCall,
} from './validators.js';
import { validateScript } from './script-validators.js';
import type { ScriptParameter, Target } from './types.js';

type Rec = Record<string, any>;

const dir = join(dirname(fileURLToPath(import.meta.url)), '__fixtures__');
const read = (name: string): string => readFileSync(join(dir, name), 'utf8');
const readJson = (name: string): Rec => JSON.parse(read(name));

const uiClick = readJson('annexe-b-capability-interface.json');
const setDepartment = readJson('annexe-b-capability-provider.json');
const journal: Rec[] = read('annexe-c-journal.jsonl')
  .split('\n')
  .filter((l) => l.trim().length > 0)
  .map((l) => JSON.parse(l));
const script = readJson('annexe-d-script.json');

/* ───────── Annexe B : descripteurs de capacité ───────── */

describe('annexe B : descripteurs de capacité', () => {
  it('le descripteur du plan Interface est valide', () => {
    expect(validateCapabilityDescriptor(uiClick)).toBeNull();
    expect(uiClick.plane).toBe('interface');
  });

  it('le descripteur du plan Provider est valide (visualEquivalent à null = aucun équivalent à l’écran)', () => {
    expect(validateCapabilityDescriptor(setDepartment)).toBeNull();
    expect(setDepartment.plane).toBe('provider');
    expect(setDepartment.visualEquivalent).toBeNull();
  });

  it('une fixture altérée est refusée (le test est sensible)', () => {
    const noDescription = structuredClone(uiClick);
    delete noDescription.description;
    expect(validateCapabilityDescriptor(noDescription)).toContain('descripteur.description');
    const wrongPlane = { ...structuredClone(setDepartment), requiredPrivileges: [] };
    expect(validateCapabilityDescriptor(wrongPlane)).toContain('interdit pour le plan « provider »');
  });
});

/* ───────── Annexe C : extrait de journal ───────── */

/**
 * L'annexe dit : « Les événements sont abrégés ». Pour les valider comme de vrais événements, on
 * ajoute ce que l'extrait omet : `eventId`, `runId`, `ts`, `prevHash`, `schemaVersion`, et l'acteur
 * (`agent` quand l'extrait n'en donne pas). Les champs présents dans l'annexe ne sont jamais modifiés.
 */
const RUN_ID = 'run_s4';
function complete(event: Rec, previous: Rec | undefined): Rec {
  return {
    eventId: `evt_${event.seq}`,
    runId: RUN_ID,
    ts: new Date(Date.UTC(2026, 10, 25, 10, 40, event.seq)).toISOString(),
    actor: { kind: 'agent', id: 'agent' },
    prevHash: previous ? `evt_${previous.seq}` : '',
    schemaVersion: 1,
    ...event,
  };
}
const completed = journal.map((e, i) => complete(e, journal[i - 1]));
const asRunEvent = (event: Rec): Rec => ({
  v: 1,
  id: `m-${event.seq}`,
  type: 'run.event',
  ts: Date.UTC(2026, 10, 25, 10, 40, event.seq),
  payload: { runId: event.runId, seq: event.seq, ts: event.ts, event },
});

describe('annexe C : extrait de journal (scénario S4)', () => {
  it('contient les 15 événements de l’annexe, dans l’ordre des numéros', () => {
    expect(journal.map((e) => e.seq)).toEqual([1, 2, 3, 4, 5, 6, 21, 22, 23, 24, 25, 26, 31, 32, 38]);
  });

  it.each(completed.map((e) => [`seq ${e.seq} (${e.type})`, e] as const))(
    '%s : valide dans un message run.event',
    (_l, e) => {
      expect(validateRunEvent(asRunEvent(e))).toBeNull();
    },
  );

  it('les numéros `seq` sont strictement croissants', () => {
    for (let i = 1; i < journal.length; i++) expect(journal[i].seq).toBeGreaterThan(journal[i - 1].seq);
  });

  it('les champs de l’annexe ne sont pas écrasés par la complétion', () => {
    const withActor = completed.find((e) => e.type === 'run.started') as Rec;
    expect(withActor.actor).toEqual({ kind: 'user', id: 'u_awa' });
    const gateway = completed.find((e) => e.type === 'mode.switched') as Rec;
    expect(gateway.actor).toEqual({ kind: 'system', id: 'gateway' });
  });

  it('les acteurs de l’annexe sont des genres connus', () => {
    for (const e of journal.filter((x) => x.actor)) expect(JOURNAL_ACTOR_KINDS).toContain(e.actor.kind);
  });

  it('chaque code d’erreur cité existe dans l’annexe E (ERROR_CODES)', () => {
    const codes = journal.map((e) => e.data?.error?.code).filter(Boolean);
    expect(codes).toEqual(['TARGET_NOT_FOUND']);
    for (const c of codes) expect(Object.keys(ERROR_CODES)).toContain(c);
  });

  it('les actions annoncées portent des valeurs d’énumération valides', () => {
    const announced = journal.filter((e) => e.type === 'action.announced');
    expect(announced).toHaveLength(3);
    for (const e of announced) {
      expect(PLANES).toContain(e.data.plane);
      expect(RISK_CLASSES).toContain(e.data.riskClass);
      if (e.data.mode !== undefined) expect(EXECUTION_MODES).toContain(e.data.mode);
    }
  });

  it('les capacités annoncées qui ont un descripteur (annexe B) ont le même plan et la même classe de risque', () => {
    const descriptors: Record<string, Rec> = { [uiClick.id]: uiClick, [setDepartment.id]: setDepartment };
    const checked = journal
      .filter((e) => e.type === 'action.announced' && descriptors[e.data.capability])
      .map((e) => {
        const d = descriptors[e.data.capability];
        expect(e.data.plane, e.data.capability).toBe(d.plane);
        expect(e.data.riskClass, e.data.capability).toBe(d.riskClass);
        return e.data.capability;
      });
    expect(checked.sort()).toEqual(['personnes.vacataire.set_department', 'ui.click']);
  });

  it('la bascule de mode va de `visual` à `provider` (§9.4) pour une étape `free`', () => {
    const sw = journal.find((e) => e.type === 'mode.switched') as Rec;
    expect(sw.data.from).toBe('visual');
    expect(sw.data.to).toBe('provider');
    const step = journal.find((e) => e.type === 'step.started' && e.stepId === sw.stepId) as Rec;
    expect(step.data.mode).toBe('free');
  });

  it('un événement altéré est refusé (le test est sensible)', () => {
    const e = structuredClone(completed[4]);
    e.seq = 0;
    expect(validateRunEvent(asRunEvent(e))).toContain('payload.seq');
    const f = asRunEvent(completed[4]);
    f.payload.event.runId = 'autre_run';
    expect(validateRunEvent(f)).toContain('doit être égal à payload.runId');
  });
});

/* ───────── Plan du run (scénario S4) ───────── */

describe('plan du run du scénario S4', () => {
  const planCreated = journal.find((e) => e.type === 'plan.created') as Rec;

  it('a autant d’étapes et les mêmes modes que `plan.created` (annexe C)', () => {
    expect(planS4).toHaveLength(planCreated.data.steps);
    expect(planS4.map((s) => s.mode)).toEqual(planCreated.data.modes);
  });

  it('les titres de s1 et s4 sont ceux des `step.started` de l’annexe C', () => {
    for (const started of journal.filter((e) => e.type === 'step.started')) {
      const step = planS4.find((s) => s.stepId === started.stepId);
      expect(step?.title).toBe(started.data.title);
      expect(step?.mode).toBe(started.data.mode);
    }
  });

  it('les intentions de s1 et s4 sont celles de l’annexe D', () => {
    for (const s of script.steps) {
      expect(planS4.find((p) => p.stepId === s.stepId)?.intent).toBe(s.intent);
    }
  });

  it('les critères de s1 et s5 reprennent les observations de l’annexe C', () => {
    const routes = Object.fromEntries(
      journal
        .filter((e) => e.type === 'action.executed' && e.data.observation?.route)
        .map((e) => [e.stepId, e.data.observation.route]),
    );
    expect(planS4[0].successCriteria).toEqual({ observe: 'route', equals: routes.s1 });
    expect(planS4[4].successCriteria).toEqual({ observe: 'route', equals: routes.s5 });
  });

  it('les étapes ont des identifiants uniques s1 à s6, dans l’ordre, et sont toutes en attente', () => {
    expect(planS4.map((s) => s.stepId)).toEqual(['s1', 's2', 's3', 's4', 's5', 's6']);
    expect(planS4.every((s) => s.state === 'pending')).toBe(true);
  });
});

/* ───────── Annexe D : extrait de script ───────── */

const PARAMETER_TYPES = [
  'text',
  'number',
  'date',
  'choice',
  'reference',
  'file',
] as const satisfies readonly ScriptParameter['type'][];
const TARGET_KEYS = [
  'declaredId',
  'ref',
  'role',
  'name',
  'label',
  'text',
  'within',
  'nth',
  'appId',
  'frameId',
  'route',
] as const satisfies readonly (keyof Target)[];

describe('annexe D : extrait de script', () => {
  it('est un script valide pour validateScript : propriétaire, visibilité, paramètres, étapes, actions, métadonnées', () => {
    expect(validateScript(script)).toBeNull();
  });

  it('un script altéré est refusé (le test est sensible)', () => {
    const noOwner = structuredClone(script);
    delete noOwner.owner;
    expect(validateScript(noOwner)).toContain('script.owner');
    const ghost = structuredClone(script);
    ghost.steps[1].actions[0].params.value = '{{departement}}';
    expect(validateScript(ghost)).toContain('ne renvoie à aucun paramètre déclaré');
  });

  it('a un identifiant, une version entière et un titre', () => {
    expect(script.scriptId).toBe('scr_inscription_vacataire');
    expect(Number.isInteger(script.version)).toBe(true);
    expect(typeof script.title).toBe('string');
  });

  it('chaque paramètre a la forme de ScriptParameter', () => {
    expect(script.parameters.map((p: Rec) => p.name)).toEqual(['lastname', 'department']);
    for (const p of script.parameters as Rec[]) {
      expect(typeof p.name).toBe('string');
      expect(typeof p.label).toBe('string');
      expect(PARAMETER_TYPES).toContain(p.type);
      expect(typeof p.required).toBe('boolean');
      expect(p.sample).toBeDefined();
    }
  });

  it('chaque étape a un identifiant unique, une intention et un mode connu', () => {
    const ids = (script.steps as Rec[]).map((s) => s.stepId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of script.steps as Rec[]) {
      expect(typeof s.title).toBe('string');
      expect(typeof s.intent).toBe('string');
      expect(EXECUTION_MODES).toContain(s.mode);
    }
  });

  const actions = (script.steps as Rec[]).flatMap((s) => (s.actions as Rec[]).map((a) => [s.stepId, a] as const));

  it.each(actions.map(([stepId, a]) => [`${stepId} : ${a.capability}`, a] as const))(
    '%s : l’action est un ordre `tool.call` valide',
    (_l, a) => {
      const call = {
        v: 1,
        id: 'm-1',
        type: 'tool.call',
        ts: 1_700_000_000_000,
        payload: {
          callId: 'c-1',
          tool: a.capability,
          arguments: { ...(a.target ? { target: a.target } : {}), ...a.params },
        },
      };
      expect(validateToolCall(call)).toBeNull();
    },
  );

  it('les cibles n’utilisent que des critères de `Target` (annexe A)', () => {
    for (const [, a] of actions.filter(([, x]) => x.target)) {
      for (const key of Object.keys(a.target)) expect(TARGET_KEYS).toContain(key);
    }
  });

  it('chaque `{{paramètre}}` renvoie à un paramètre déclaré', () => {
    const declared = (script.parameters as Rec[]).map((p) => p.name);
    const used = [...JSON.stringify(script.steps).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) expect(declared).toContain(name);
  });

  it('seule l’action de repli par le connecteur est conditionnelle (`onlyIf`)', () => {
    const conditional = actions.filter(([, a]) => a.onlyIf !== undefined);
    expect(conditional.map(([, a]) => a.capability)).toEqual(['personnes.vacataire.set_department']);
    expect(conditional[0][1].onlyIf).toBe('ui-field-absent');
  });

  it('l’action de repli du script est la capacité décrite en annexe B (plan Provider)', () => {
    const fallback = actions.find(([, a]) => a.onlyIf)?.[1] as Rec;
    expect(fallback.capability).toBe(setDepartment.id);
  });
});
