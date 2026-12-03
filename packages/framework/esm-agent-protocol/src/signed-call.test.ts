import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CLOCK_TOLERANCE_SECONDS,
  DEFAULT_MAX_TOKEN_AGE_SECONDS,
  TOOL_CALL_ALGORITHMS,
  TOOL_CALL_AUDIENCE,
  TOOL_CALL_JWT_TYPE,
  checkClaimsTimeWindow,
  matchSignedPayload,
  toolCallFromClaims,
  validateToolCallClaims,
  validateToolCallJwsHeader,
} from './signed-call.js';
import type { ToolCallClaims } from './signed-call.js';

type Rec = Record<string, any>;
type Mutation = [label: string, mutate: (v: Rec) => void, expected: string];

const claims = (): ToolCallClaims => ({
  aud: TOOL_CALL_AUDIENCE,
  sub: 'sess_1',
  iat: 1_700_000_000,
  exp: 1_700_000_120,
  jti: 'call-1',
  tool: 'ui.click',
  arguments: { target: { role: 'button', name: 'Enregistrer' }, clicks: 1 },
  timeoutMs: 10_000,
  runId: 'run_01',
  actionId: 'a14',
});

/** Copie d'un objet sans certaines clés. */
function omit<T extends object>(o: T, ...keys: Array<keyof T>): Partial<T> {
  const copy = { ...o };
  for (const k of keys) delete copy[k];
  return copy;
}

function expectMutations(validate: (v: unknown) => string | null, base: Rec, mutations: Mutation[]): void {
  it.each(mutations)('refuse : %s', (_label, mutate, expected) => {
    const v = structuredClone(base);
    mutate(v);
    const error = validate(v);
    expect(error).not.toBeNull();
    expect(error).toContain(expected);
  });
}

describe('constantes du contrat', () => {
  it('sont celles de la décision I14', () => {
    expect(TOOL_CALL_JWT_TYPE).toBe('egen-agent-call+jwt');
    expect(TOOL_CALL_AUDIENCE).toBe('egen-agent:frontend');
    expect([...TOOL_CALL_ALGORITHMS]).toEqual(['ES256']);
    expect(DEFAULT_MAX_TOKEN_AGE_SECONDS).toBe(120);
    expect(DEFAULT_CLOCK_TOLERANCE_SECONDS).toBe(30);
  });
});

describe('validateToolCallJwsHeader', () => {
  const header = { alg: 'ES256', typ: TOOL_CALL_JWT_TYPE, kid: 'k1' };

  it('accepte un en-tête conforme, avec ou sans kid', () => {
    expect(validateToolCallJwsHeader(header)).toBeNull();
    expect(validateToolCallJwsHeader({ alg: 'ES256', typ: TOOL_CALL_JWT_TYPE })).toBeNull();
  });

  it.each([null, undefined, 'x', [], 3])('refuse un en-tête non-objet : %s', (v) => {
    expect(validateToolCallJwsHeader(v)).toBe('en-tête : objet attendu');
  });

  it.each(['none', 'None', 'HS256', 'HS512', 'RS256', 'ES384', 'EdDSA', '', 42, undefined])(
    'refuse l’algorithme %s',
    (alg) => {
      expect(validateToolCallJwsHeader({ ...header, alg })).toContain('en-tête.alg : algorithme refusé');
    },
  );

  it.each([undefined, 'JWT', 'jwt', 'at+jwt', 'egen-agent-call', 42])(
    'refuse le type %s : un autre jeton ne peut pas servir d’ordre',
    (typ) => {
      expect(validateToolCallJwsHeader({ ...header, typ })).toContain('en-tête.typ');
    },
  );

  it('refuse un kid vide, trop long ou non textuel', () => {
    for (const kid of ['', 'k'.repeat(201), 7])
      expect(validateToolCallJwsHeader({ ...header, kid })).toContain('en-tête.kid');
  });
});

describe('validateToolCallClaims', () => {
  it('accepte des claims complets et des claims minimaux', () => {
    expect(validateToolCallClaims(claims())).toBeNull();
    expect(validateToolCallClaims(omit(claims(), 'timeoutMs', 'runId', 'actionId'))).toBeNull();
  });

  it.each([null, undefined, 5, 'x', []])('refuse une valeur non-objet : %s', (v) => {
    expect(validateToolCallClaims(v)).toBe('claims : objet attendu');
  });

  expectMutations(validateToolCallClaims, claims() as unknown as Rec, [
    ['aud absent', (v) => delete v.aud, 'claims.aud'],
    ['aud vide', (v) => (v.aud = ''), 'claims.aud'],
    ['sub absent', (v) => delete v.sub, 'claims.sub'],
    ['sub trop long', (v) => (v.sub = 's'.repeat(257)), 'claims.sub'],
    ['iat texte', (v) => (v.iat = '1700000000'), 'claims.iat'],
    ['iat décimal', (v) => (v.iat = 1.5), 'claims.iat'],
    ['iat négatif', (v) => (v.iat = -1), 'claims.iat'],
    ['exp absent', (v) => delete v.exp, 'claims.exp'],
    ['exp égal à iat', (v) => (v.exp = v.iat), 'claims.exp : doit être postérieur'],
    ['exp avant iat', (v) => (v.exp = v.iat - 5), 'claims.exp : doit être postérieur'],
    ['durée de vie de 121 secondes', (v) => (v.exp = v.iat + 121), 'durée de vie de 120 secondes au plus'],
    ['jti absent', (v) => delete v.jti, 'claims.jti'],
    ['jti avec espace', (v) => (v.jti = 'a b'), 'claims.jti'],
    ['tool absent', (v) => delete v.tool, 'claims.tool'],
    ['tool en majuscules', (v) => (v.tool = 'UI.Click'), 'claims.tool'],
    ['tool trop long', (v) => (v.tool = 'a'.repeat(201)), 'claims.tool'],
    ['arguments absent', (v) => delete v.arguments, 'claims.arguments : objet attendu'],
    ['arguments tableau', (v) => (v.arguments = []), 'claims.arguments : objet attendu'],
    ['timeoutMs nul', (v) => (v.timeoutMs = 0), 'claims.timeoutMs'],
    ['timeoutMs trop grand', (v) => (v.timeoutMs = 3_600_001), 'claims.timeoutMs'],
    ['runId vide', (v) => (v.runId = ''), 'claims.runId'],
    ['actionId avec espace', (v) => (v.actionId = 'a 1'), 'claims.actionId'],
    [
      'clé interdite dans les arguments',
      (v) => (v.arguments = JSON.parse('{"__proto__":{"admin":true}}')),
      'clé interdite « __proto__ »',
    ],
    ['arguments trop gros', (v) => (v.arguments = { blob: 'x'.repeat(300 * 1024) }), 'trop gros'],
  ]);

  it('la durée de vie maximale se règle', () => {
    const long = { ...claims(), exp: claims().iat + 600 };
    expect(validateToolCallClaims(long)).toContain('durée de vie de 120 secondes au plus');
    expect(validateToolCallClaims(long, undefined, { maxTokenAgeSeconds: 600 })).toBeNull();
  });

  it('les bornes sont celles du validateur (taille surchargeable)', () => {
    expect(validateToolCallClaims(claims(), { maxPayloadBytes: 20 })).toContain('trop gros');
  });
});

describe('checkClaimsTimeWindow', () => {
  const { iat, exp } = claims();

  it('accepte un ordre frais, à tout moment de sa validité', () => {
    for (const now of [iat, iat + 60, exp]) expect(checkClaimsTimeWindow({ iat, exp }, now)).toBeNull();
  });

  it('tolère 30 secondes de dérive d’horloge, dans les deux sens', () => {
    expect(checkClaimsTimeWindow({ iat, exp }, iat - 30)).toBeNull();
    expect(checkClaimsTimeWindow({ iat, exp }, exp + 30)).toBeNull();
  });

  it('refuse un ordre daté du futur au-delà de la tolérance', () => {
    expect(checkClaimsTimeWindow({ iat, exp }, iat - 31)).toBe('ordre daté du futur (horloge désynchronisée ?)');
  });

  it('refuse un ordre expiré au-delà de la tolérance (durée de vie courte : il n’est pas « trop ancien »)', () => {
    const shortLived = { iat, exp: iat + 10 };
    expect(checkClaimsTimeWindow(shortLived, iat + 40)).toBeNull(); // exp + 30
    expect(checkClaimsTimeWindow(shortLived, iat + 41)).toBe('ordre expiré');
  });

  it('un ordre de 120 secondes de vie est jugé « trop ancien » dès qu’il dépasse exp + tolérance', () => {
    expect(checkClaimsTimeWindow({ iat, exp }, exp + 31)).toBe('ordre trop ancien (plus de 120 secondes)');
  });

  it('refuse un ordre trop ancien, même si `exp` est lointain', () => {
    const longLived = { iat, exp: iat + 100_000 };
    expect(checkClaimsTimeWindow(longLived, iat + 150)).toBeNull();
    expect(checkClaimsTimeWindow(longLived, iat + 151)).toBe('ordre trop ancien (plus de 120 secondes)');
  });

  it('âge maximal et tolérance se règlent', () => {
    const longLived = { iat, exp: iat + 100_000 };
    expect(checkClaimsTimeWindow(longLived, iat + 400, { maxAgeSeconds: 300, clockToleranceSeconds: 100 })).toBeNull();
    expect(checkClaimsTimeWindow(longLived, iat + 401, { maxAgeSeconds: 300, clockToleranceSeconds: 100 })).toContain(
      'trop ancien (plus de 300 secondes)',
    );
    expect(checkClaimsTimeWindow({ iat, exp }, iat - 5, { clockToleranceSeconds: 0 })).toContain('futur');
  });
});

describe('matchSignedPayload : le message en clair doit être identique à ce qui est signé', () => {
  const plain = () => ({
    callId: 'call-1',
    tool: 'ui.click',
    arguments: { target: { role: 'button', name: 'Enregistrer' }, clicks: 1 },
    timeoutMs: 10_000,
    runId: 'run_01',
    actionId: 'a14',
    jws: 'a.b.c',
  });

  it('accepte un message identique aux claims (le jws et l’ordre des clés ne comptent pas)', () => {
    expect(matchSignedPayload(plain(), claims())).toBeNull();
    const reordered = { ...plain(), arguments: { clicks: 1, target: { name: 'Enregistrer', role: 'button' } } };
    expect(matchSignedPayload(reordered, claims())).toBeNull();
  });

  it('accepte un message sans champs facultatifs quand les claims n’en ont pas', () => {
    const c = omit(claims(), 'timeoutMs', 'runId', 'actionId') as ToolCallClaims;
    expect(matchSignedPayload({ callId: 'call-1', tool: 'ui.click', arguments: claims().arguments }, c)).toBeNull();
  });

  it.each([null, undefined, 'x', [], 3])('refuse un payload non-objet : %s', (v) => {
    expect(matchSignedPayload(v, claims())).toBe('payload : objet attendu');
  });

  const tampered: Array<[string, (p: Rec) => void, string]> = [
    ['callId modifié (rejeu sous un autre identifiant)', (p) => (p.callId = 'call-2'), 'payload.callId'],
    ['tool modifié (ui.click devient ui.upload)', (p) => (p.tool = 'ui.upload'), 'payload.tool'],
    ['argument modifié', (p) => (p.arguments.target.name = 'Supprimer'), 'payload.arguments'],
    ['argument ajouté', (p) => (p.arguments.extra = true), 'payload.arguments'],
    ['argument retiré', (p) => delete p.arguments.clicks, 'payload.arguments'],
    ['argument de type différent', (p) => (p.arguments.clicks = '1'), 'payload.arguments'],
    ['liste d’arguments permutée', (p) => (p.arguments = { list: [2, 1] }), 'payload.arguments'],
    ['timeoutMs modifié', (p) => (p.timeoutMs = 3_600_000), 'payload.timeoutMs'],
    ['timeoutMs retiré', (p) => delete p.timeoutMs, 'payload.timeoutMs'],
    ['runId modifié', (p) => (p.runId = 'run_99'), 'payload.runId'],
    ['actionId modifié', (p) => (p.actionId = 'a99'), 'payload.actionId'],
    ['actionId retiré', (p) => delete p.actionId, 'payload.actionId'],
  ];
  it.each(tampered)('refuse : %s', (_label, mutate, expected) => {
    const p = structuredClone(plain()) as Rec;
    mutate(p);
    const c = claims();
    if (expected === 'payload.arguments' && p.arguments.list) c.arguments = { list: [1, 2] };
    expect(matchSignedPayload(p, c)).toContain(expected);
  });

  it('refuse un champ ajouté en clair que les claims n’ont pas', () => {
    const c = omit(claims(), 'runId') as ToolCallClaims;
    expect(matchSignedPayload(plain(), c)).toContain('payload.runId');
  });

  it('compare en profondeur : listes de longueurs différentes, objets de clés différentes', () => {
    const c = { ...claims(), arguments: { a: [1, 2, 3], b: { x: 1 } } };
    expect(
      matchSignedPayload(
        {
          callId: 'call-1',
          tool: 'ui.click',
          arguments: { a: [1, 2, 3], b: { x: 1 } },
          timeoutMs: 10_000,
          runId: 'run_01',
          actionId: 'a14',
        },
        c,
      ),
    ).toBeNull();
    expect(
      matchSignedPayload(
        {
          callId: 'call-1',
          tool: 'ui.click',
          arguments: { a: [1, 2], b: { x: 1 } },
          timeoutMs: 10_000,
          runId: 'run_01',
          actionId: 'a14',
        },
        c,
      ),
    ).toContain('arguments');
    expect(
      matchSignedPayload(
        {
          callId: 'call-1',
          tool: 'ui.click',
          arguments: { a: [1, 2, 3], b: { y: 1 } },
          timeoutMs: 10_000,
          runId: 'run_01',
          actionId: 'a14',
        },
        c,
      ),
    ).toContain('arguments');
    expect(
      matchSignedPayload(
        {
          callId: 'call-1',
          tool: 'ui.click',
          arguments: { a: { 0: 1 }, b: { x: 1 } },
          timeoutMs: 10_000,
          runId: 'run_01',
          actionId: 'a14',
        },
        c,
      ),
    ).toContain('arguments');
  });
});

describe('toolCallFromClaims : on exécute le contenu signé', () => {
  it('reconstruit l’ordre à partir des claims, sans le jws', () => {
    expect(toolCallFromClaims(claims())).toEqual({
      callId: 'call-1',
      tool: 'ui.click',
      arguments: { target: { role: 'button', name: 'Enregistrer' }, clicks: 1 },
      timeoutMs: 10_000,
      runId: 'run_01',
      actionId: 'a14',
    });
  });

  it('omet les champs facultatifs absents', () => {
    const call = toolCallFromClaims(omit(claims(), 'timeoutMs', 'runId', 'actionId') as ToolCallClaims);
    expect(call).toEqual({ callId: 'call-1', tool: 'ui.click', arguments: claims().arguments });
    expect(Object.keys(call)).toEqual(['callId', 'tool', 'arguments']);
  });
});
