/**
 * Vérification des ordres signés (étape F2.4). La signature JWS est vérifiée ici (bibliothèque
 * `jose`) ; ce qui doit être signé et contrôlé autour vient du contrat de `esm-agent-protocol`.
 *
 * Trois modes :
 *  - `enforce` (obligatoire en production) : signature exigée, `runId` et `actionId` compris ;
 *  - `warn` (transition) : un ordre **sans** signature est accepté et signalé ; un ordre **signé**
 *    mais invalide est refusé, car une signature fausse est une altération, pas un retard ;
 *  - `off` : aucune vérification de signature (développement).
 *
 * Dans les trois modes, un message mal formé est refusé. En `enforce` et `warn`, l'ordre exécuté
 * est celui des **claims signés**, jamais les champs en clair.
 */
import { compactVerify, createLocalJWKSet, createRemoteJWKSet, decodeProtectedHeader } from 'jose';
import type { JSONWebKeySet } from 'jose';
import {
  DEFAULT_CLOCK_TOLERANCE_SECONDS,
  TOOL_CALL_ALGORITHMS,
  TOOL_CALL_AUDIENCE,
  checkClaimsTimeWindow,
  matchSignedPayload,
  toolCallFromClaims,
  validateToolCall,
  validateToolCallClaims,
  validateToolCallJwsHeader,
} from '@egen-civitas/esm-agent-protocol';
import type { Envelope, ToolCallClaims, ToolCallPayload } from '@egen-civitas/esm-agent-protocol';

export type SignatureMode = 'off' | 'warn' | 'enforce';

export interface ToolCallVerifierOptions {
  mode: SignatureMode;
  /** Clés publiques : jeu JWKS fourni, ou adresse `https` (ou locale) où le lire. Exigé sauf en `off`. */
  keys?: JSONWebKeySet | URL;
  /** Heure courante en secondes. Par défaut l'horloge du navigateur. */
  nowSeconds?: () => number;
  /** Dérive d'horloge tolérée (secondes). Par défaut 30. */
  clockToleranceSeconds?: number;
  /** Nombre maximal d'ordres mémorisés contre le rejeu. Plein d'ordres encore valides : refus. */
  maxRememberedCalls?: number;
}

export type ToolCallVerdict =
  { ok: true; call: Omit<ToolCallPayload, 'jws'>; warning?: string } | { ok: false; reason: string; callId?: string };

export interface ToolCallVerifier {
  readonly mode: SignatureMode;
  /** `sessionId` : celui de `session.welcome` au moment où l'ordre est reçu. */
  verify(message: Envelope<unknown>, sessionId: string | undefined): Promise<ToolCallVerdict>;
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

function clearCallId(message: Envelope<unknown>): string | undefined {
  const callId = (message.payload as { callId?: unknown } | null | undefined)?.callId;
  return typeof callId === 'string' && callId.length > 0 && callId.length <= 200 ? callId : undefined;
}

export function createToolCallVerifier(options: ToolCallVerifierOptions): ToolCallVerifier {
  const { mode, keys } = options;
  if (!['off', 'warn', 'enforce'].includes(mode)) throw new RangeError('mode : off, warn ou enforce attendu');
  if (mode !== 'off' && !keys) throw new RangeError(`mode ${mode} : clés publiques exigées`);
  if (keys instanceof URL && keys.protocol !== 'https:' && !LOCAL_HOSTS.includes(keys.hostname)) {
    throw new RangeError('keys : adresse https exigée');
  }
  const getKey = !keys ? undefined : keys instanceof URL ? createRemoteJWKSet(keys) : createLocalJWKSet(keys);
  const now = options.nowSeconds ?? (() => Math.floor(Date.now() / 1000));
  const tolerance = options.clockToleranceSeconds ?? DEFAULT_CLOCK_TOLERANCE_SECONDS;
  const maxRemembered = options.maxRememberedCalls ?? 10_000;
  /** `jti` acceptés, avec l'instant après lequel l'ordre serait de toute façon refusé. */
  const seen = new Map<string, number>();

  /** Vérifie et consomme en une seule étape synchrone : deux copies simultanées ne passent pas. */
  function consume(claims: ToolCallClaims): string | null {
    if (seen.has(claims.jti)) return 'ordre rejoué (jti déjà vu)';
    if (seen.size >= maxRemembered) {
      const limit = now();
      for (const [jti, until] of seen) if (until < limit) seen.delete(jti);
      if (seen.size >= maxRemembered) return 'mémoire contre le rejeu pleine : ordre refusé par prudence';
    }
    seen.set(claims.jti, claims.exp + tolerance);
    return null;
  }

  async function verifySigned(payload: ToolCallPayload, sessionId: string | undefined): Promise<ToolCallClaims> {
    const jws = payload.jws as string;
    const headerError = validateToolCallJwsHeader(decodeProtectedHeader(jws));
    if (headerError !== null) throw new Error(headerError);
    const verified = await compactVerify(jws, getKey as NonNullable<typeof getKey>, {
      algorithms: [...TOOL_CALL_ALGORITHMS],
    });
    const claims = JSON.parse(new TextDecoder().decode(verified.payload)) as ToolCallClaims;
    const shape = validateToolCallClaims(claims);
    if (shape !== null) throw new Error(shape);
    if (claims.aud !== TOOL_CALL_AUDIENCE) throw new Error('ordre destiné à un autre frontend (aud)');
    if (!sessionId || claims.sub !== sessionId) throw new Error('ordre lié à une autre session (sub)');
    const time = checkClaimsTimeWindow(claims, now(), { clockToleranceSeconds: tolerance });
    if (time !== null) throw new Error(time);
    if (mode === 'enforce' && (!claims.runId || !claims.actionId)) throw new Error('runId et actionId exigés');
    const mismatch = matchSignedPayload(payload, claims);
    if (mismatch !== null) throw new Error(mismatch);
    return claims;
  }

  return {
    mode,
    async verify(message, sessionId) {
      const callId = clearCallId(message);
      const refuse = (reason: string): ToolCallVerdict => ({ ok: false, reason, ...(callId ? { callId } : {}) });
      const invalid = validateToolCall(message);
      if (invalid !== null) return refuse(invalid);
      const payload = message.payload as ToolCallPayload;
      const { jws, ...clear } = payload;
      if (mode === 'off') return { ok: true, call: clear };
      if (jws === undefined) {
        return mode === 'warn' ? { ok: true, call: clear, warning: 'ordre non signé' } : refuse('ordre non signé');
      }
      let claims: ToolCallClaims;
      try {
        claims = await verifySigned(payload, sessionId);
      } catch (error) {
        return refuse(error instanceof Error ? error.message : 'signature invalide');
      }
      const replay = consume(claims);
      if (replay !== null) return refuse(replay);
      return { ok: true, call: toolCallFromClaims(claims) };
    },
  };
}
