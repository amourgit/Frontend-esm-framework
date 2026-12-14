/** F2.4 : vérification des ordres signés. */
import { afterEach, describe, expect, it } from 'vitest';
import { createChannelSimulator, createTestSigner } from '@egen-civitas/esm-agent-testing';
import type { ToolCallInput } from '@egen-civitas/esm-agent-testing';
import { createToolCallVerifier } from './tool-call-verifier.js';
import type { SignatureMode } from './tool-call-verifier.js';

const simulator = createChannelSimulator({ subject: 's-1' });
const keys = simulator.signer.jwks;
const order: ToolCallInput = { tool: 'ui.click', arguments: { n: 1 }, runId: 'r1', actionId: 'a1' };
const now = () => Math.floor(Date.now() / 1000);
const verifier = (mode: SignatureMode = 'enforce', extra = {}) => createToolCallVerifier({ mode, keys, ...extra });
const verify = (input: Partial<ToolCallInput> = {}, mode?: SignatureMode, session = 's-1') =>
  verifier(mode).verify(simulator.toolCall({ ...order, ...input }), session);

afterEach(() => simulator.received.splice(0));

describe('ordres signés (enforce)', () => {
  it('accepte un ordre valide et rend le contenu signé', async () => {
    const verdict = await verify({ callId: 'c1' });
    expect(verdict).toEqual({
      ok: true,
      call: { callId: 'c1', tool: 'ui.click', arguments: { n: 1 }, runId: 'r1', actionId: 'a1' },
    });
  });

  it('un champ ajouté en clair, non signé, ne parvient pas à l’exécution', async () => {
    const message = simulator.toolCall(order);
    (message.payload as unknown as Record<string, unknown>).privilege = 'admin';
    const verdict = await verifier().verify(message, 's-1');
    expect(verdict.ok && verdict.call).not.toHaveProperty('privilege');
  });

  it.each<[string, Partial<ToolCallInput>, RegExp]>([
    ['mauvaise clé', { signer: createTestSigner() }, /signature/i],
    ['aud faux', { claims: { aud: 'autre' } }, /aud/],
    ['sub faux', { claims: { sub: 'autre' } }, /sub/],
    ['expiré', { claims: { iat: now() - 100, exp: now() - 60 } }, /expiré/],
    ['trop ancien', { claims: { iat: now() - 500, exp: now() - 400 } }, /ancien/],
    ['daté du futur', { claims: { iat: now() + 500, exp: now() + 560 } }, /futur/],
    ['contenu signé différent du clair', { claims: { arguments: { n: 2 } } }, /arguments/],
    ['actionId absent', { actionId: undefined }, /actionId/],
    ['non signé', { signed: false }, /non signé/],
  ])('refuse : %s', async (_, input, reason) => {
    expect(await verify(input)).toMatchObject({ ok: false, reason: expect.stringMatching(reason) });
  });

  it.each([
    ['tool', 'ui.type'],
    ['arguments', { n: 9 }],
  ])('refuse %s modifié après signature', async (field, value) => {
    const message = simulator.toolCall(order);
    (message.payload as unknown as Record<string, unknown>)[field] = value;
    expect(await verifier().verify(message, 's-1')).toMatchObject({ ok: false });
  });

  it.each([
    ['typ', { alg: 'ES256', typ: 'JWT', kid: 'test-key-1' }],
    ['alg', { alg: 'none', typ: 'egen-agent-call+jwt' }],
  ])('refuse un en-tête %s incorrect', async (field, header) => {
    const message = simulator.toolCall(order);
    const [, body, signature] = message.payload.jws!.split('.');
    message.payload.jws = `${Buffer.from(JSON.stringify(header)).toString('base64url')}.${body}.${signature}`;
    expect(await verifier().verify(message, 's-1')).toMatchObject({
      ok: false,
      reason: expect.stringContaining(field),
    });
  });

  it('refuse le rejeu, même présenté deux fois en même temps', async () => {
    const shared = verifier();
    const message = simulator.toolCall(order);
    const verdicts = await Promise.all([shared.verify(message, 's-1'), shared.verify(message, 's-1')]);
    expect(verdicts.map((v) => v.ok).sort()).toEqual([false, true]);
    expect(await shared.verify(message, 's-1')).toMatchObject({ ok: false, reason: expect.stringContaining('rejoué') });
  });

  it('mémoire pleine d’ordres valides : refus plutôt que perte de la protection', async () => {
    const small = verifier('enforce', { maxRememberedCalls: 1 });
    expect((await small.verify(simulator.toolCall(order), 's-1')).ok).toBe(true);
    expect((await small.verify(simulator.toolCall(order), 's-1')).ok).toBe(false);
  });

  it('sans session établie, tout ordre signé est refusé', async () => {
    expect((await verifier().verify(simulator.toolCall(order), undefined)).ok).toBe(false);
  });
});

describe('modes warn et off', () => {
  it('warn accepte un ordre non signé en le signalant', async () => {
    expect(await verify({ signed: false }, 'warn')).toMatchObject({ ok: true, warning: 'ordre non signé' });
  });

  it('warn refuse une signature fausse et tolère un actionId absent', async () => {
    expect((await verify({ signer: createTestSigner() }, 'warn')).ok).toBe(false);
    expect((await verify({ actionId: undefined }, 'warn')).ok).toBe(true);
  });

  it('off ne vérifie pas la signature mais refuse un message mal formé', async () => {
    expect((await verify({ signer: createTestSigner() }, 'off')).ok).toBe(true);
    expect((await verify({ tool: 'PAS VALIDE' }, 'off')).ok).toBe(false);
  });

  it('exige des clés hors du mode off, et https pour une adresse distante', () => {
    expect(() => createToolCallVerifier({ mode: 'enforce' })).toThrow('clés');
    expect(() => createToolCallVerifier({ mode: 'enforce', keys: new URL('http://exemple.test/jwks') })).toThrow(
      'https',
    );
  });
});
