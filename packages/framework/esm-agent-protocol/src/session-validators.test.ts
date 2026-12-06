import { describe, expect, it } from 'vitest';
import {
  MAX_HEARTBEAT_MS,
  MIN_HEARTBEAT_MS,
  PROTOCOL_VERSION,
  validateSessionHello,
  validateSessionWelcome,
} from './session-validators.js';

type Rec = Record<string, any>;
type Mutation = [label: string, mutate: (v: Rec) => void, expected: string];

const envelope = (type: string, payload: unknown, over: Rec = {}): Rec => ({
  v: 1,
  id: 'm-1',
  type,
  ts: 1_700_000_000_000,
  payload,
  ...over,
});
const hello = (): Rec =>
  envelope('session.hello', {
    clientId: 'tab-1',
    protocol: 1,
    locale: 'fr-FR',
    capabilities: ['agent-runs.v1', 'voice.v1'],
    resumeSessionId: 'sess_41',
  });
const welcome = (): Rec =>
  envelope('session.welcome', {
    sessionId: 'sess_42',
    protocol: 1,
    capabilities: ['agent-runs.v1'],
    heartbeatMs: 25_000,
  });

function expectMutations(validate: (v: unknown) => string | null, base: () => Rec, mutations: Mutation[]): void {
  it.each(mutations)('refuse : %s', (_label, mutate, expected) => {
    const v = base();
    mutate(v);
    const error = validate(v);
    expect(error).not.toBeNull();
    expect(error).toContain(expected);
  });
}

describe('constantes', () => {
  it('la version du protocole est 1 ; le battement est borné entre 1 seconde et 1 heure', () => {
    expect(PROTOCOL_VERSION).toBe(1);
    expect(MIN_HEARTBEAT_MS).toBe(1000);
    expect(MAX_HEARTBEAT_MS).toBe(3_600_000);
  });
});

describe('validateSessionHello', () => {
  it('accepte un hello complet et un hello minimal', () => {
    expect(validateSessionHello(hello())).toBeNull();
    expect(
      validateSessionHello(envelope('session.hello', { clientId: 't', protocol: 1, capabilities: [] })),
    ).toBeNull();
  });

  expectMutations(validateSessionHello, hello, [
    ['enveloppe invalide', (v) => delete v.id, 'enveloppe.id'],
    ['mauvais type de message', (v) => (v.type = 'session.welcome'), '« session.hello » attendu'],
    ['payload absent', (v) => delete v.payload, 'enveloppe.payload'],
    ['clientId absent', (v) => delete v.payload.clientId, 'payload.clientId'],
    ['clientId avec espace', (v) => (v.payload.clientId = 'tab 1'), 'payload.clientId'],
    ['protocol absent', (v) => delete v.payload.protocol, 'payload.protocol'],
    ['protocol nul', (v) => (v.payload.protocol = 0), 'payload.protocol'],
    ['protocol décimal', (v) => (v.payload.protocol = 1.5), 'payload.protocol'],
    ['locale vide', (v) => (v.payload.locale = ''), 'payload.locale'],
    ['locale trop longue', (v) => (v.payload.locale = 'x'.repeat(36)), 'payload.locale'],
    ['capabilities absente', (v) => delete v.payload.capabilities, 'payload.capabilities : liste'],
    ['capabilities non liste', (v) => (v.payload.capabilities = 'agent-runs.v1'), 'payload.capabilities : liste'],
    ['capacité en majuscules', (v) => (v.payload.capabilities = ['Agent-Runs']), 'payload.capabilities[0]'],
    ['capacité vide', (v) => (v.payload.capabilities = ['']), 'payload.capabilities[0]'],
    ['capacité avec espace', (v) => (v.payload.capabilities = ['agent runs']), 'payload.capabilities[0]'],
    ['capacité non textuelle', (v) => (v.payload.capabilities = [3]), 'payload.capabilities[0]'],
    ['capacité trop longue', (v) => (v.payload.capabilities = ['a'.repeat(65)]), 'payload.capabilities[0]'],
    [
      'capacité en double',
      (v) => (v.payload.capabilities = ['agent-runs.v1', 'agent-runs.v1']),
      '« agent-runs.v1 » en double',
    ],
    [
      'trop de capacités',
      (v) => (v.payload.capabilities = Array.from({ length: 501 }, (_, i) => `c${i}`)),
      '500 éléments au plus',
    ],
    ['resumeSessionId vide', (v) => (v.payload.resumeSessionId = ''), 'payload.resumeSessionId'],
  ]);

  it('les bornes se règlent', () => {
    expect(validateSessionHello(hello(), { maxArrayLength: 1 })).toContain('1 éléments au plus');
  });
});

describe('validateSessionWelcome', () => {
  it('accepte un welcome complet, minimal, et sans capacité retenue (refus de tout)', () => {
    expect(validateSessionWelcome(welcome())).toBeNull();
    expect(
      validateSessionWelcome(envelope('session.welcome', { sessionId: 's', protocol: 1, capabilities: [] })),
    ).toBeNull();
  });

  expectMutations(validateSessionWelcome, welcome, [
    ['enveloppe invalide', (v) => delete v.type, 'enveloppe.type'],
    ['mauvais type de message', (v) => (v.type = 'session.hello'), '« session.welcome » attendu'],
    ['sessionId absent', (v) => delete v.payload.sessionId, 'payload.sessionId'],
    ['sessionId avec espace', (v) => (v.payload.sessionId = 'sess 42'), 'payload.sessionId'],
    ['sessionId trop long', (v) => (v.payload.sessionId = 's'.repeat(201)), 'payload.sessionId'],
    ['protocol absent', (v) => delete v.payload.protocol, 'payload.protocol'],
    ['protocol 0', (v) => (v.payload.protocol = 0), 'payload.protocol'],
    ['capabilities absente', (v) => delete v.payload.capabilities, 'payload.capabilities : liste'],
    ['capacité invalide', (v) => (v.payload.capabilities = ['Agent']), 'payload.capabilities[0]'],
    ['capacité en double', (v) => (v.payload.capabilities = ['a', 'a']), 'en double'],
    ['heartbeatMs nul', (v) => (v.payload.heartbeatMs = 0), 'payload.heartbeatMs'],
    ['heartbeatMs décimal', (v) => (v.payload.heartbeatMs = 1000.5), 'payload.heartbeatMs'],
    ['heartbeatMs au-delà d’une heure', (v) => (v.payload.heartbeatMs = 3_600_001), 'payload.heartbeatMs'],
    ['heartbeatMs texte', (v) => (v.payload.heartbeatMs = '25000'), 'payload.heartbeatMs'],
  ]);
});
