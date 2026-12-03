/**
 * Signature de test des ordres `tool.call` (JWS compact, ES256).
 *
 * Le simulateur signe ses ordres comme le fera le backend (phase F2.4, décision I14) : en-tête
 * `alg`, `typ` dédié et `kid` ; claims `aud`, `sub`, `iat`, `exp`, `jti` (= `callId`), `tool`,
 * `arguments`, `timeoutMs`, `runId`, `actionId` (contrat : `ToolCallClaims`, dans `esm-agent-protocol`).
 * Implémenté avec `node:crypto` seul : aucune bibliothèque de signature n'est requise pour émettre.
 *
 * ⚠ Clés éphémères, générées à chaque appel : réservées aux tests.
 */
import { createPublicKey, generateKeyPairSync, sign as cryptoSign, verify as cryptoVerify } from 'node:crypto';
import type { JsonWebKey } from 'node:crypto';
import { TOOL_CALL_JWT_TYPE, validateToolCallJwsHeader } from '@egen-civitas/esm-agent-protocol';
import type { ToolCallClaims } from '@egen-civitas/esm-agent-protocol';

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
  sign(claims: ToolCallClaims & Record<string, unknown>): string;
}

const b64url = (data: Buffer | string): string => Buffer.from(data).toString('base64url');

export function createTestSigner(options: { kid?: string } = {}): TestSigner {
  const kid = options.kid ?? 'test-key-1';
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk: TestJwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' };
  return {
    alg: 'ES256',
    kid,
    jwks: { keys: [jwk] },
    sign(claims) {
      const header = b64url(JSON.stringify({ alg: 'ES256', typ: TOOL_CALL_JWT_TYPE, kid }));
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
export function verifyTestJws(jws: string, jwks: { keys: TestJwk[] }): ToolCallClaims & Record<string, unknown> {
  const parts = jws.split('.');
  if (parts.length !== 3) throw new Error('JWS : trois segments attendus');
  const [h, p, s] = parts;
  const header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8')) as { alg?: string; kid?: string };
  // Même contrôle que celui du canal : algorithme de la liste blanche et type d'en-tête dédié.
  const headerError = validateToolCallJwsHeader(header);
  if (headerError !== null) throw new Error(`JWS : ${headerError}`);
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
