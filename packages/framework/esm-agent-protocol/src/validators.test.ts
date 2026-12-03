import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VALIDATION_LIMITS,
  MAX_DEPTH,
  MAX_NODES,
  validateCapabilityDescriptor,
  validateEnvelope,
  validateRunControl,
  validateRunEvent,
  validateToolCall,
} from './validators.js';

type Rec = Record<string, any>;
type Mutation = [label: string, mutate: (v: Rec) => void, expected: string];

const clone = <T>(v: T): T => structuredClone(v);
const envelope = (type: string, payload: unknown, over: Rec = {}): Rec => ({
  v: 1,
  id: 'm-1',
  type,
  ts: 1_700_000_000_000,
  payload,
  ...over,
});

/** Applique chaque mutation à une copie de `base` et vérifie la phrase d'erreur. */
function expectMutations(validate: (v: unknown) => string | null, base: Rec, mutations: Mutation[]): void {
  it.each(mutations)('refuse : %s', (_label, mutate, expected) => {
    const v = clone(base);
    mutate(v);
    const error = validate(v);
    expect(error).not.toBeNull();
    expect(error).toContain(expected);
  });
}

/* ───────── Échantillons valides ───────── */

const toolCall = (): Rec =>
  envelope('tool.call', {
    callId: 'c-1',
    tool: 'ui.click',
    arguments: { target: { role: 'button', name: 'Enregistrer' } },
    timeoutMs: 10_000,
    runId: 'run_01',
    actionId: 'a14',
    jws: 'eyJhbGciOiJFUzI1NiJ9.eyJqdGkiOiJjLTEifQ.c2lnbmF0dXJl',
  });

const journalEvent = (): Rec => ({
  eventId: 'evt_01',
  runId: 'run_01',
  seq: 42,
  ts: '2026-11-25T10:42:17.318Z',
  type: 'mode.switched',
  actor: { kind: 'system', id: 'gateway' },
  stepId: 's4',
  actionId: 'a17',
  data: { from: 'visual', to: 'provider', reason: 'FIELD_ABSENT_IN_UI' },
  prevHash: 'sha256:9f2c',
  schemaVersion: 1,
});

const runEvent = (): Rec =>
  envelope('run.event', { runId: 'run_01', seq: 42, ts: '2026-11-25T10:42:17.318Z', event: journalEvent() });

const control = (payload: Rec): Rec => envelope('run.control', { runId: 'run_01', ...payload });

const interfaceDescriptor = (): Rec => ({
  id: 'ui.click',
  title: "Cliquer sur un élément de l'écran",
  description: 'Clique sur un élément visé par sa cible.',
  plane: 'interface',
  riskClass: 'write_reversible',
  requiredPrivileges: [],
  idempotent: false,
  supportsDryRun: true,
  timeoutMs: 10_000,
  owner: 'esm-agent-interaction',
  version: '1.0.0',
  parameters: {
    type: 'object',
    required: ['target'],
    properties: { target: { type: 'object' }, clicks: { type: 'integer', minimum: 1, maximum: 2 } },
  },
});

const providerDescriptor = (): Rec => ({
  id: 'personnes.vacataire.set_department',
  title: 'Associer un vacataire à un département',
  description: 'Associe un vacataire à un département.',
  plane: 'provider',
  riskClass: 'write_reversible',
  requiredPermissions: ['personnes:vacataire:update'],
  visualEquivalent: null,
  idempotent: true,
  supportsDryRun: true,
  timeoutMs: 15_000,
  owner: 'app-personnes',
  version: '1.2.0',
  sensitiveParams: [],
  parameters: {
    type: 'object',
    required: ['vacataireId', 'department'],
    properties: { vacataireId: { type: 'string' }, department: { type: 'string' } },
  },
});

/* ───────── validateEnvelope ───────── */

describe('validateEnvelope', () => {
  it('accepte une enveloppe minimale et une enveloppe complète', () => {
    expect(validateEnvelope(envelope('ping', { t: 1 }))).toBeNull();
    expect(validateEnvelope(envelope('conversation.audio_chunk', {}, { replyTo: 'm-0' }))).toBeNull();
  });

  it('accepte un type de message inconnu (compatibilité ascendante) et des champs supplémentaires inoffensifs', () => {
    expect(validateEnvelope(envelope('futur.message', { x: 1 }, { extra: 'ok' }))).toBeNull();
  });

  it.each([null, undefined, 42, 'texte', [], () => 1, new Date(), new Map()])(
    'refuse une valeur non-objet : %s',
    (v) => {
      expect(validateEnvelope(v)).toBe('enveloppe : objet attendu');
    },
  );

  const base = envelope('ping', { t: 1 });
  expectMutations(validateEnvelope, base, [
    ['v absent', (v) => delete v.v, 'enveloppe.v'],
    ['v décimal', (v) => (v.v = 1.5), 'enveloppe.v'],
    ['v nul', (v) => (v.v = 0), 'enveloppe.v'],
    ['v texte', (v) => (v.v = '1'), 'enveloppe.v'],
    ['id absent', (v) => delete v.id, 'enveloppe.id'],
    ['id vide', (v) => (v.id = ''), 'enveloppe.id'],
    ['id trop long', (v) => (v.id = 'x'.repeat(201)), 'enveloppe.id : 200 caractères au plus'],
    ['id avec espace', (v) => (v.id = 'a b'), 'enveloppe.id : caractères ASCII'],
    ['type absent', (v) => delete v.type, 'enveloppe.type'],
    ['type en majuscules', (v) => (v.type = 'Tool.Call'), 'enveloppe.type'],
    ['type trop long', (v) => (v.type = 'a'.repeat(65)), 'enveloppe.type'],
    ['type nombre', (v) => (v.type = 3), 'enveloppe.type'],
    ['ts en texte ISO', (v) => (v.ts = '2026-11-25T10:42:17Z'), 'enveloppe.ts'],
    ['ts négatif', (v) => (v.ts = -1), 'enveloppe.ts'],
    ['ts non entier', (v) => (v.ts = 1.5), 'enveloppe.ts'],
    ['replyTo vide', (v) => (v.replyTo = ''), 'enveloppe.replyTo'],
    ['payload absent', (v) => delete v.payload, 'enveloppe.payload : objet attendu'],
    ['payload tableau', (v) => (v.payload = []), 'enveloppe.payload : objet attendu'],
    ['payload nul', (v) => (v.payload = null), 'enveloppe.payload : objet attendu'],
  ]);

  describe('structure', () => {
    it('refuse la clé « __proto__ » venue d’un JSON.parse', () => {
      const v = JSON.parse('{"v":1,"id":"m","type":"ping","ts":1,"payload":{"__proto__":{"admin":true}}}');
      expect(validateEnvelope(v)).toContain('clé interdite « __proto__ »');
    });
    it.each(['constructor', 'prototype'])('refuse la clé « %s » à n’importe quelle profondeur', (key) => {
      const payload = JSON.parse(`{"a":[{"b":{"${key}":1}}]}`);
      const error = validateEnvelope(envelope('ping', payload));
      expect(error).toContain(`clé interdite « ${key} »`);
      expect(error).toContain('payload.a[0].b');
    });
    it('refuse une structure trop profonde', () => {
      let deep: Rec = {};
      const root = deep;
      for (let i = 0; i < MAX_DEPTH + 5; i++) deep = deep.n = {};
      expect(validateEnvelope(envelope('ping', root))).toContain('structure trop profonde');
    });
    it('refuse une structure cyclique sans boucler', () => {
      const cyc: Rec = {};
      cyc.self = cyc;
      expect(validateEnvelope(envelope('ping', cyc))).toContain('structure trop profonde');
    });
    it('refuse un message trop gros', () => {
      const error = validateEnvelope(
        envelope('ping', { blob: 'x'.repeat(DEFAULT_VALIDATION_LIMITS.maxPayloadBytes + 1) }),
      );
      expect(error).toContain('trop gros');
    });
    it('la borne de taille est surchargeable', () => {
      const msg = envelope('ping', { blob: 'x'.repeat(2000) });
      expect(validateEnvelope(msg)).toBeNull();
      expect(validateEnvelope(msg, { maxPayloadBytes: 1000 })).toContain('trop gros');
    });
    it('refuse un trop grand nombre d’éléments', () => {
      const msg = envelope('ping', { list: new Array(MAX_NODES + 1).fill(0) });
      expect(validateEnvelope(msg, { maxPayloadBytes: 1e9 })).toContain("trop d'éléments");
    });
    it('compte les booléens, les bigint et les valeurs nulles dans la taille', () => {
      const msg = envelope('ping', { a: true, b: null, c: 10n, d: 'x' });
      expect(validateEnvelope(msg)).toBeNull();
    });
  });
});

/* ───────── validateToolCall ───────── */

describe('validateToolCall', () => {
  it('accepte un ordre complet', () => {
    expect(validateToolCall(toolCall())).toBeNull();
  });
  it('accepte un ordre minimal (callId, tool, arguments)', () => {
    expect(validateToolCall(envelope('tool.call', { callId: 'c', tool: 'navigate', arguments: {} }))).toBeNull();
  });

  expectMutations(validateToolCall, toolCall(), [
    ['enveloppe invalide', (v) => delete v.id, 'enveloppe.id'],
    ['mauvais type de message', (v) => (v.type = 'tool.cancel'), '« tool.call » attendu'],
    ['callId absent', (v) => delete v.payload.callId, 'payload.callId'],
    ['callId vide', (v) => (v.payload.callId = ''), 'payload.callId'],
    ['tool absent', (v) => delete v.payload.tool, 'payload.tool'],
    ['tool en majuscules', (v) => (v.payload.tool = 'UI.Click'), 'payload.tool'],
    ['tool avec espace', (v) => (v.payload.tool = 'ui click'), 'payload.tool'],
    ['tool trop long', (v) => (v.payload.tool = 'a'.repeat(201)), 'payload.tool'],
    ['arguments absent', (v) => delete v.payload.arguments, 'payload.arguments : objet attendu'],
    ['arguments tableau', (v) => (v.payload.arguments = []), 'payload.arguments : objet attendu'],
    ['timeoutMs nul', (v) => (v.payload.timeoutMs = 0), 'payload.timeoutMs'],
    ['timeoutMs trop grand', (v) => (v.payload.timeoutMs = 3_600_001), 'payload.timeoutMs'],
    ['timeoutMs décimal', (v) => (v.payload.timeoutMs = 10.5), 'payload.timeoutMs'],
    ['runId vide', (v) => (v.payload.runId = ''), 'payload.runId'],
    ['actionId avec espace', (v) => (v.payload.actionId = 'a 14'), 'payload.actionId'],
    ['jws non texte', (v) => (v.payload.jws = 12), 'payload.jws : signature JWS compacte'],
    ['jws à deux segments', (v) => (v.payload.jws = 'aaa.bbb'), 'payload.jws'],
    ['jws sans signature', (v) => (v.payload.jws = 'aaa.bbb.'), 'payload.jws'],
    ['jws avec caractères interdits', (v) => (v.payload.jws = 'aa+a.bb/b.ccc'), 'payload.jws'],
    ['jws trop long', (v) => (v.payload.jws = `a.b.${'c'.repeat(64 * 1024)}`), 'payload.jws'],
  ]);
});

/* ───────── validateRunEvent ───────── */

describe('validateRunEvent', () => {
  it('accepte un événement valide', () => {
    expect(validateRunEvent(runEvent())).toBeNull();
  });
  it('accepte un événement minimal (sans stepId ni actionId, prevHash vide, date avec fuseau)', () => {
    const v = runEvent();
    delete v.payload.event.stepId;
    delete v.payload.event.actionId;
    v.payload.event.prevHash = '';
    v.payload.event.ts = '2026-11-25T10:42:17+01:00';
    v.payload.ts = '2026-11-25T10:42:17+01:00';
    expect(validateRunEvent(v)).toBeNull();
  });

  expectMutations(validateRunEvent, runEvent(), [
    ['enveloppe invalide', (v) => (v.ts = 'x'), 'enveloppe.ts'],
    ['mauvais type de message', (v) => (v.type = 'run.snapshot'), '« run.event » attendu'],
    ['runId absent', (v) => delete v.payload.runId, 'payload.runId'],
    ['seq nul', (v) => (v.payload.seq = 0), 'payload.seq'],
    ['seq décimal', (v) => (v.payload.seq = 1.5), 'payload.seq'],
    ['ts non ISO', (v) => (v.payload.ts = '25/11/2026'), 'payload.ts : date ISO 8601'],
    ['ts impossible', (v) => (v.payload.ts = '2026-13-45T99:99:99Z'), 'payload.ts : date ISO 8601'],
    ['event absent', (v) => delete v.payload.event, 'payload.event : objet attendu'],
    ['event tableau', (v) => (v.payload.event = []), 'payload.event : objet attendu'],
    ['eventId absent', (v) => delete v.payload.event.eventId, 'payload.event.eventId'],
    ['event.runId absent', (v) => delete v.payload.event.runId, 'payload.event.runId'],
    ['event.seq nul', (v) => (v.payload.event.seq = 0), 'payload.event.seq'],
    ['event.ts non ISO', (v) => (v.payload.event.ts = 'hier'), 'payload.event.ts'],
    ['event.type majuscules', (v) => (v.payload.event.type = 'Mode.Switched'), 'payload.event.type'],
    ['event.type absent', (v) => delete v.payload.event.type, 'payload.event.type'],
    ['actor absent', (v) => delete v.payload.event.actor, 'payload.event.actor : objet attendu'],
    ['actor.kind inconnu', (v) => (v.payload.event.actor.kind = 'robot'), 'payload.event.actor.kind'],
    ['actor.id vide', (v) => (v.payload.event.actor.id = ''), 'payload.event.actor.id'],
    ['stepId vide', (v) => (v.payload.event.stepId = ''), 'payload.event.stepId'],
    ['actionId vide', (v) => (v.payload.event.actionId = ''), 'payload.event.actionId'],
    ['data absent', (v) => delete v.payload.event.data, 'payload.event.data : objet attendu'],
    ['prevHash absent', (v) => delete v.payload.event.prevHash, 'payload.event.prevHash'],
    ['prevHash trop long', (v) => (v.payload.event.prevHash = 'h'.repeat(201)), 'payload.event.prevHash'],
    ['schemaVersion nul', (v) => (v.payload.event.schemaVersion = 0), 'payload.event.schemaVersion'],
    ['event.runId différent', (v) => (v.payload.event.runId = 'run_02'), 'doit être égal à payload.runId'],
    ['event.seq différent', (v) => (v.payload.event.seq = 43), 'doit être égal à payload.seq'],
  ]);
});

/* ───────── validateRunControl ───────── */

describe('validateRunControl', () => {
  it.each(['pause', 'resume', 'cancel', 'next'])('accepte « %s » sans champ en plus', (command) => {
    expect(validateRunControl(control({ command }))).toBeNull();
  });
  it.each(['approve', 'deny'])('accepte « %s » avec un approvalId', (command) => {
    expect(validateRunControl(control({ command, approvalId: 'ap_1' }))).toBeNull();
  });
  it.each(['direct', 'didactic'])('accepte set_style « %s »', (style) => {
    expect(validateRunControl(control({ command: 'set_style', payload: { style } }))).toBeNull();
  });
  it.each(['visual', 'background', 'free'])('accepte set_mode « %s »', (mode) => {
    expect(validateRunControl(control({ command: 'set_mode', payload: { mode } }))).toBeNull();
  });

  it('refuse toute commande inconnue', () => {
    expect(validateRunControl(control({ command: 'delete_run' }))).toContain('payload.command');
    expect(validateRunControl(control({ command: 'PAUSE' }))).toContain('payload.command');
    expect(validateRunControl(control({}))).toContain('payload.command');
  });

  it.each(['pause', 'resume', 'cancel', 'next'])('« %s » refuse un approvalId et un payload', (command) => {
    expect(validateRunControl(control({ command, approvalId: 'ap_1' }))).toContain(
      `payload.approvalId : interdit pour la commande « ${command} »`,
    );
    expect(validateRunControl(control({ command, payload: {} }))).toContain(
      `payload.payload : interdit pour la commande « ${command} »`,
    );
  });

  it.each(['approve', 'deny'])('« %s » exige un approvalId valide et refuse un payload', (command) => {
    expect(validateRunControl(control({ command }))).toContain('payload.approvalId : identifiant non vide attendu');
    expect(validateRunControl(control({ command, approvalId: '' }))).toContain('payload.approvalId');
    expect(validateRunControl(control({ command, approvalId: 'a b' }))).toContain('payload.approvalId');
    expect(validateRunControl(control({ command, approvalId: 'ap_1', payload: {} }))).toContain('payload.payload');
  });

  it.each(['set_style', 'set_mode'])('« %s » exige un payload objet', (command) => {
    expect(validateRunControl(control({ command }))).toContain(`objet attendu pour la commande « ${command} »`);
    expect(validateRunControl(control({ command, payload: 'x' }))).toContain('objet attendu');
  });

  it('set_style refuse un style inconnu ou absent et un approvalId', () => {
    expect(validateRunControl(control({ command: 'set_style', payload: { style: 'bavard' } }))).toContain(
      'payload.payload.style',
    );
    expect(validateRunControl(control({ command: 'set_style', payload: {} }))).toContain('payload.payload.style');
    expect(
      validateRunControl(control({ command: 'set_style', payload: { style: 'direct' }, approvalId: 'x' })),
    ).toContain('payload.approvalId : interdit');
  });

  it('set_mode refuse un mode inconnu ou absent et un approvalId', () => {
    expect(validateRunControl(control({ command: 'set_mode', payload: { mode: 'provider' } }))).toContain(
      'payload.payload.mode',
    );
    expect(validateRunControl(control({ command: 'set_mode', payload: {} }))).toContain('payload.payload.mode');
    expect(validateRunControl(control({ command: 'set_mode', payload: { mode: 'free' }, approvalId: 'x' }))).toContain(
      'payload.approvalId : interdit',
    );
  });

  expectMutations(validateRunControl, control({ command: 'pause' }), [
    ['enveloppe invalide', (v) => delete v.payload, 'enveloppe.payload'],
    ['mauvais type de message', (v) => (v.type = 'run.sync'), '« run.control » attendu'],
    ['runId absent', (v) => delete v.payload.runId, 'payload.runId'],
    ['runId avec espace', (v) => (v.payload.runId = 'run 1'), 'payload.runId'],
  ]);
});

/* ───────── validateCapabilityDescriptor ───────── */

describe('validateCapabilityDescriptor', () => {
  it('accepte le descripteur du plan Interface (annexe B)', () => {
    expect(validateCapabilityDescriptor(interfaceDescriptor())).toBeNull();
  });
  it('accepte le descripteur du plan Provider (annexe B), visualEquivalent à null', () => {
    expect(validateCapabilityDescriptor(providerDescriptor())).toBeNull();
  });
  it('accepte un visualEquivalent absent, ou renseigné (route et formulaire)', () => {
    const d = providerDescriptor();
    delete d.visualEquivalent;
    expect(validateCapabilityDescriptor(d)).toBeNull();
    d.visualEquivalent = { route: '/personnes/nouveau', form: 'vacataire' };
    expect(validateCapabilityDescriptor(d)).toBeNull();
    d.visualEquivalent = { route: '/personnes/nouveau' };
    expect(validateCapabilityDescriptor(d)).toBeNull();
  });
  it('accepte result, deprecated et une version avec suffixe', () => {
    const d = interfaceDescriptor();
    d.result = { type: 'object' };
    d.deprecated = { since: '1.1.0', removeAfter: '2.0.0' };
    d.version = '1.0.0-beta.1+build.5';
    d.sensitiveParams = ['password'];
    expect(validateCapabilityDescriptor(d)).toBeNull();
  });
  it('accepte `required` sans `properties` (rien à recouper)', () => {
    const d = interfaceDescriptor();
    d.parameters = { type: 'object', required: ['target'] };
    expect(validateCapabilityDescriptor(d)).toBeNull();
  });
  it('accepte des paramètres sans properties ni required', () => {
    const d = interfaceDescriptor();
    d.parameters = { type: 'object' };
    expect(validateCapabilityDescriptor(d)).toBeNull();
  });

  it.each([null, undefined, 3, 'x', []])('refuse une valeur non-objet : %s', (v) => {
    expect(validateCapabilityDescriptor(v)).toBe('descripteur : objet attendu');
  });

  expectMutations(validateCapabilityDescriptor, interfaceDescriptor(), [
    ['id absent', (v) => delete v.id, 'descripteur.id'],
    ['id en majuscules', (v) => (v.id = 'UI.Click'), 'descripteur.id'],
    ['id avec espace', (v) => (v.id = 'ui click'), 'descripteur.id'],
    ['id trop long', (v) => (v.id = 'a'.repeat(201)), 'descripteur.id'],
    ['title vide', (v) => (v.title = ''), 'descripteur.title'],
    ['title trop long', (v) => (v.title = 't'.repeat(257)), 'descripteur.title : 256 caractères au plus'],
    ['description absente', (v) => delete v.description, 'descripteur.description'],
    ['description trop longue', (v) => (v.description = 'd'.repeat(8193)), 'descripteur.description'],
    ['plane inconnu', (v) => (v.plane = 'cloud'), 'descripteur.plane'],
    ['riskClass inconnue', (v) => (v.riskClass = 'danger'), 'descripteur.riskClass'],
    ['parameters absent', (v) => delete v.parameters, 'descripteur.parameters : objet attendu'],
    ['parameters tableau', (v) => (v.parameters = []), 'descripteur.parameters : objet attendu'],
    ['parameters sans type object', (v) => (v.parameters = { type: 'string' }), 'descripteur.parameters.type'],
    ['properties tableau', (v) => (v.parameters.properties = []), 'descripteur.parameters.properties'],
    ['required non liste', (v) => (v.parameters.required = 'target'), 'descripteur.parameters.required : liste'],
    ['required avec élément vide', (v) => (v.parameters.required = ['']), 'descripteur.parameters.required : liste'],
    ['required absent de properties', (v) => (v.parameters.required = ['inconnu']), '« inconnu » absent de'],
    ['parameters trop gros', (v) => (v.parameters.blob = 'x'.repeat(65 * 1024)), 'descripteur.parameters : trop gros'],
    [
      'clé interdite dans parameters',
      (v) => (v.parameters = JSON.parse('{"type":"object","__proto__":{}}')),
      'clé interdite',
    ],
    ['result tableau', (v) => (v.result = []), 'descripteur.result : objet attendu'],
    ['result trop gros', (v) => (v.result = { blob: 'x'.repeat(65 * 1024) }), 'descripteur.result : trop gros'],
    ['requiredPrivileges non liste', (v) => (v.requiredPrivileges = 'a'), 'descripteur.requiredPrivileges : liste'],
    ['requiredPrivileges avec nombre', (v) => (v.requiredPrivileges = [1]), 'descripteur.requiredPrivileges[0]'],
    [
      'requiredPrivileges trop longue',
      (v) => (v.requiredPrivileges = new Array(501).fill('p')),
      '500 éléments au plus',
    ],
    [
      'requiredPermissions sur le plan interface',
      (v) => (v.requiredPermissions = ['x']),
      'interdit pour le plan « interface »',
    ],
    ['visualEquivalent non objet', (v) => (v.visualEquivalent = 'x'), 'descripteur.visualEquivalent'],
    ['visualEquivalent sans route', (v) => (v.visualEquivalent = {}), 'descripteur.visualEquivalent.route'],
    [
      'visualEquivalent.form vide',
      (v) => (v.visualEquivalent = { route: '/a', form: '' }),
      'descripteur.visualEquivalent.form',
    ],
    ['idempotent non booléen', (v) => (v.idempotent = 'oui'), 'descripteur.idempotent : booléen'],
    ['supportsDryRun absent', (v) => delete v.supportsDryRun, 'descripteur.supportsDryRun'],
    ['timeoutMs nul', (v) => (v.timeoutMs = 0), 'descripteur.timeoutMs'],
    ['timeoutMs trop grand', (v) => (v.timeoutMs = 3_600_001), 'descripteur.timeoutMs'],
    ['owner vide', (v) => (v.owner = ''), 'descripteur.owner'],
    ['version non semver', (v) => (v.version = '1.0'), 'descripteur.version'],
    ['version absente', (v) => delete v.version, 'descripteur.version'],
    ['deprecated non objet', (v) => (v.deprecated = 'x'), 'descripteur.deprecated : objet attendu'],
    ['deprecated.since absent', (v) => (v.deprecated = { removeAfter: '2.0.0' }), 'descripteur.deprecated.since'],
    ['deprecated.removeAfter absent', (v) => (v.deprecated = { since: '1.0.0' }), 'descripteur.deprecated.removeAfter'],
    ['sensitiveParams non liste', (v) => (v.sensitiveParams = 'x'), 'descripteur.sensitiveParams : liste'],
    ['descripteur trop gros', (v) => (v.extra = 'x'.repeat(260 * 1024)), 'descripteur : trop gros'],
  ]);

  it('le plan provider refuse requiredPrivileges', () => {
    const d = providerDescriptor();
    d.requiredPrivileges = ['x'];
    expect(validateCapabilityDescriptor(d)).toContain('interdit pour le plan « provider »');
  });
});

/* ───────── Robustesse : aucun validateur ne lève, quoi qu'on lui donne ───────── */

describe('robustesse', () => {
  const validators = [
    validateEnvelope,
    validateToolCall,
    validateRunEvent,
    validateRunControl,
    validateCapabilityDescriptor,
  ];
  const garbage: unknown[] = [
    undefined,
    null,
    0,
    NaN,
    '',
    'text',
    true,
    [],
    [1, 2],
    {},
    { payload: null },
    { type: 'tool.call' },
    Object.create(null),
    Object.create({ type: 'tool.call' }),
    Symbol('x'),
    () => 1,
    new Proxy({}, {}),
    JSON.parse('{"payload":{"__proto__":1}}'),
  ];
  it.each(validators.map((v) => [v.name, v] as const))(
    '%s renvoie une phrase pour toute valeur invalide, sans lever',
    (_n, validate) => {
      for (const g of garbage) {
        let result: string | null = null;
        expect(() => {
          result = validate(g);
        }).not.toThrow();
        expect(typeof result).toBe('string');
      }
    },
  );
});
