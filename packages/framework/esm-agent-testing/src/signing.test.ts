import { createPublicKey, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { validateToolCall } from '@egen-civitas/esm-agent-protocol';
import { DEFAULT_ORDER_TTL_SECONDS, createTestSigner, verifyTestJws } from './signing.js';

const claims = {
  aud: 'egen-frontend',
  sub: 'session-test',
  iat: 1_700_000_000,
  exp: 1_700_000_120,
  jti: 'call-1',
  runId: 'run_01',
  actionId: 'a14',
};

describe('createTestSigner', () => {
  const signer = createTestSigner({ kid: 'k1' });
  const jws = signer.sign(claims);

  it('produit un JWS compact : trois segments base64url, sans remplissage', () => {
    const parts = jws.split('.');
    expect(parts).toHaveLength(3);
    for (const part of parts) expect(part).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('a un en-tête ES256 avec l’identifiant de clé', () => {
    const header = JSON.parse(Buffer.from(jws.split('.')[0], 'base64url').toString('utf8'));
    expect(header).toEqual({ alg: 'ES256', typ: 'JWT', kid: 'k1' });
  });

  it('porte exactement les claims donnés', () => {
    expect(JSON.parse(Buffer.from(jws.split('.')[1], 'base64url').toString('utf8'))).toEqual(claims);
  });

  it('a une signature brute de 64 octets (r||s, format JWS) et non DER', () => {
    expect(Buffer.from(jws.split('.')[2], 'base64url')).toHaveLength(64);
  });

  it('se vérifie avec la clé publique du JWKS, par un code indépendant du signataire', () => {
    const [h, p, s] = jws.split('.');
    const publicKey = createPublicKey({ key: signer.jwks.keys[0], format: 'jwk' });
    const ok = verify(
      'sha256',
      Buffer.from(`${h}.${p}`),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(s, 'base64url'),
    );
    expect(ok).toBe(true);
  });

  it('le JWKS ne contient que la partie publique de la clé', () => {
    const [key] = signer.jwks.keys;
    expect(key).toMatchObject({ kty: 'EC', crv: 'P-256', kid: 'k1', alg: 'ES256', use: 'sig' });
    expect(key.d).toBeUndefined();
  });

  it('est accepté comme signature d’un tool.call par le validateur du protocole', () => {
    const message = {
      v: 1,
      id: 'm-1',
      type: 'tool.call',
      ts: 1,
      payload: { callId: 'call-1', tool: 'ui.click', arguments: {}, jws },
    };
    expect(validateToolCall(message)).toBeNull();
  });

  it('deux signataires ont des clés différentes', () => {
    const other = createTestSigner({ kid: 'k1' });
    expect(other.jwks.keys[0].x).not.toBe(signer.jwks.keys[0].x);
  });

  it('la durée de validité par défaut est de 120 secondes', () => {
    expect(DEFAULT_ORDER_TTL_SECONDS).toBe(120);
  });
});

describe('verifyTestJws', () => {
  const signer = createTestSigner({ kid: 'k1' });

  it('renvoie les claims d’un JWS valide', () => {
    expect(verifyTestJws(signer.sign(claims), signer.jwks)).toEqual(claims);
  });

  it('refuse une signature faite avec une autre clé de même identifiant', () => {
    const rogue = createTestSigner({ kid: 'k1' });
    expect(() => verifyTestJws(rogue.sign(claims), signer.jwks)).toThrow('signature invalide');
  });

  it('refuse une clé inconnue', () => {
    const rogue = createTestSigner({ kid: 'autre' });
    expect(() => verifyTestJws(rogue.sign(claims), signer.jwks)).toThrow('clé « autre » inconnue');
  });

  it('refuse des claims modifiés après signature', () => {
    const [h, , s] = signer.sign(claims).split('.');
    const forged = Buffer.from(JSON.stringify({ ...claims, jti: 'rejoue' })).toString('base64url');
    expect(() => verifyTestJws(`${h}.${forged}.${s}`, signer.jwks)).toThrow('signature invalide');
  });

  it('refuse un algorithme autre que ES256, dont « none »', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', kid: 'k1' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
    expect(() => verifyTestJws(`${header}.${payload}.x`, signer.jwks)).toThrow('algorithme « none » refusé');
  });

  it('refuse un JWS qui n’a pas trois segments', () => {
    expect(() => verifyTestJws('a.b', signer.jwks)).toThrow('trois segments');
  });
});
