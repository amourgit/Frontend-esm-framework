/**
 * Signature de test des ordres `tool.call` (JWS compact, ES256).
 *
 * Le simulateur signe ses ordres comme le fera le backend (phase F2.4) : en-tête `alg`/`kid`,
 * claims `aud`, `sub`, `iat`, `exp`, `jti` (= `callId`), `runId`, `actionId`. Implémenté avec
 * `node:crypto` seul : aucune bibliothèque de signature n'est requise pour émettre.
 *
 * ⚠ Clés éphémères, générées à chaque appel : réservées aux tests.
 */
import { createPublicKey, generateKeyPairSync, sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';
import type { JsonWebKey } from 'node:crypto';

/** Claims d'un ordre signé. `iat` et `exp` sont des dates JWT : secondes depuis l'epoch. */
export interface SignedCallClaims {
  /** Destinataire : ce frontend. */
  aud: string;
  /** Session du canal à laquelle l'ordre est lié. */
  sub: string;
  iat: number;
  exp: number;
  /** Identifiant unique de l'ordre (= `callId`) : protège contre le rejeu. */
  jti: string;
  runId?: string;
  actionId?: string;
}

export interface TestJwk extends JsonWebKey {
  kid: string;
  alg: 'ES256';
  use: 'sig';
}

export interface TestSigner {
  readonly alg: 'ES256';
  readonly kid: string;
  /** Clé publique, au format JWKS : de quoi vérifier les ordres émis. */
  readonly jwks: { keys: TestJwk[] };
  /** Signe des claims et renvoie un JWS compact (trois segments base64url). */
  sign(claims: SignedCallClaims & Record<string, unknown>): string;
}

const b64url = (data: Buffer | string): string => Buffer.from(data).toString('base64url');

/** Durée de validité par défaut d'un ordre : 120 secondes (valeur de l'ancien canal, §sécurité). */
export const DEFAULT_ORDER_TTL_SECONDS = 120;

export function createTestSigner(options: { kid?: string } = {}): TestSigner {
  const kid = options.kid ?? 'test-key-1';
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk: TestJwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' };
  return {
    alg: 'ES256',
    kid,
    jwks: { keys: [jwk] },
    sign(claims) {
      const header = b64url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }));
      const payload = b64url(JSON.stringify(claims));
      const signingInput = `${header}.${payload}`;
      // `ieee-p1363` : signature brute r||s (64 octets), comme l'exige JWS (RFC 7518 §3.4), et non DER.
      const signature = cryptoSign('sha256', Buffer.from(signingInput), { key: privateKey, dsaEncoding: 'ieee-p1363' });
      return `${signingInput}.${b64url(signature)}`;
    },
  };
}

/**
 * Vérifie un JWS compact ES256 contre un JWKS et renvoie ses claims, ou lève une erreur.
 * Utilitaire de test : la vraie vérification (F2.4) est faite par le canal.
 */
export function verifyTestJws(jws: string, jwks: { keys: TestJwk[] }): SignedCallClaims & Record<string, unknown> {
  const parts = jws.split('.');
  if (parts.length !== 3) throw new Error('JWS : trois segments attendus');
  const [h, p, s] = parts;
  const header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8')) as { alg?: string; kid?: string };
  if (header.alg !== 'ES256') throw new Error(`JWS : algorithme « ${String(header.alg)} » refusé`);
  const key = jwks.keys.find((k) => k.kid === header.kid);
  if (!key) throw new Error(`JWS : clé « ${String(header.kid)} » inconnue`);
  const ok = cryptoVerify(
    'sha256',
    Buffer.from(`${h}.${p}`),
    { key: createPublicKey({ key, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
    Buffer.from(s, 'base64url'),
  );
  if (!ok) throw new Error('JWS : signature invalide');
  return JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
}
