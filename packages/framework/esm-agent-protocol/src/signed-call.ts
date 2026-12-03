/**
 * Contrat des ordres signés (`tool.call` avec `jws`), étape F2.4 : fonctions pures, sans dépendance.
 *
 * La signature elle-même (JWS, RFC 7515) est vérifiée par le canal ; ce module décrit **ce qui
 * doit être signé** et **ce qui doit être contrôlé** autour. Principes (RFC 8725, ancien canal) :
 *
 *  1. le frontend exécute le **contenu signé** (les claims), jamais les champs en clair ;
 *  2. si le message porte aussi ces champs en clair, ils doivent être **identiques** aux claims :
 *     un écart est le signe d'une altération en transit, l'ordre est refusé ;
 *  3. l'en-tête déclare un **type dédié** (`typ`) : un autre jeton du système ne peut pas servir d'ordre ;
 *  4. une **liste blanche** d'algorithmes asymétriques : jamais `none`, jamais HS* ;
 *  5. un ordre est **récent** (`iat`, `exp`, tolérance d'horloge) et **unique** (`jti` = `callId`,
 *     rejeu refusé par le répartiteur d'outils).
 */
import type { ToolCallPayload } from './messages.js';
import {
  CAPABILITY_ID,
  firstError,
  id,
  inspectStructure,
  integer,
  isPlainObject,
  limitsOf,
  text,
} from './validators.js';
import type { Rec, ValidationLimits } from './validators.js';

/** Valeur de l'en-tête JWS `typ` des ordres d'outil (typage explicite, RFC 8725 §3.11). */
export const TOOL_CALL_JWT_TYPE = 'egen-agent-call+jwt';

/** Destinataire (`aud`) des ordres : le frontend EGEN. */
export const TOOL_CALL_AUDIENCE = 'egen-agent:frontend';

/** Algorithmes de signature acceptés. Asymétriques seulement ; jamais `none`, jamais HS*. */
export const TOOL_CALL_ALGORITHMS = ['ES256'] as const;

/** Âge maximal d'un ordre (secondes), depuis `iat`. */
export const DEFAULT_MAX_TOKEN_AGE_SECONDS = 120;

/** Dérive d'horloge tolérée entre le backend et le navigateur (secondes). */
export const DEFAULT_CLOCK_TOLERANCE_SECONDS = 30;

/**
 * Claims d'un ordre signé. `jti` est le `callId` ; `sub` est le `sessionId` annoncé par
 * `session.welcome` ; `tool` et `arguments` sont ce que le frontend exécutera.
 */
export interface ToolCallClaims {
  /** Destinataire : `TOOL_CALL_AUDIENCE`. */
  aud: string;
  /** Session du canal à laquelle l'ordre est lié. */
  sub: string;
  /** Émission et expiration : secondes depuis l'epoch (date JWT). */
  iat: number;
  exp: number;
  /** Identifiant unique de l'ordre (= `callId`) : protège contre le rejeu. */
  jti: string;
  /** Capacité à exécuter (ex. `ui.click`). */
  tool: string;
  arguments: Record<string, unknown>;
  timeoutMs?: number;
  runId?: string;
  actionId?: string;
}

export interface ClaimsOptions {
  /** Durée de vie maximale `exp - iat` (secondes). Par défaut 120. */
  maxTokenAgeSeconds?: number;
}

export interface TimeWindowOptions {
  /** Âge maximal depuis `iat` (secondes). Par défaut 120. */
  maxAgeSeconds?: number;
  /** Dérive d'horloge tolérée (secondes). Par défaut 30. */
  clockToleranceSeconds?: number;
}

/** Valide l'en-tête JWS d'un ordre : algorithme de la liste blanche, `typ` dédié, `kid` éventuel. */
export function validateToolCallJwsHeader(header: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  if (!isPlainObject(header)) return 'en-tête : objet attendu';
  const alg = header.alg;
  if (typeof alg !== 'string' || !(TOOL_CALL_ALGORITHMS as readonly string[]).includes(alg)) {
    return `en-tête.alg : algorithme refusé (acceptés : ${TOOL_CALL_ALGORITHMS.join(', ')})`;
  }
  if (header.typ !== TOOL_CALL_JWT_TYPE) return `en-tête.typ : « ${TOOL_CALL_JWT_TYPE} » attendu`;
  if (
    header.kid !== undefined &&
    (typeof header.kid !== 'string' || header.kid.length === 0 || header.kid.length > limits.maxIdLength)
  ) {
    return 'en-tête.kid : identifiant de clé attendu';
  }
  return null;
}

/** Valide la **forme** des claims d'un ordre (la signature, l'heure et le rejeu sont contrôlés ailleurs). */
export function validateToolCallClaims(
  value: unknown,
  limitsOverride?: Partial<ValidationLimits>,
  options: ClaimsOptions = {},
): string | null {
  const limits = limitsOf(limitsOverride);
  const maxAge = options.maxTokenAgeSeconds ?? DEFAULT_MAX_TOKEN_AGE_SECONDS;
  const w = 'claims';
  if (!isPlainObject(value)) return `${w} : objet attendu`;
  const structure = inspectStructure(value, limits.maxPayloadBytes, w);
  if (structure !== null) return structure;
  return firstError(
    () => text(value, 'aud', w, limits.maxShortTextLength),
    () => text(value, 'sub', w, limits.maxShortTextLength),
    () => integer(value, 'iat', w, 0, Number.MAX_SAFE_INTEGER),
    () => integer(value, 'exp', w, 0, Number.MAX_SAFE_INTEGER),
    () => {
      const { iat, exp } = value as { iat: number; exp: number };
      if (exp <= iat) return `${w}.exp : doit être postérieur à ${w}.iat`;
      if (exp - iat > maxAge) return `${w}.exp : durée de vie de ${maxAge} secondes au plus`;
      return null;
    },
    () => id(value, 'jti', w, limits),
    () => {
      const tool = value.tool;
      return typeof tool === 'string' &&
        tool.length > 0 &&
        tool.length <= limits.maxIdLength &&
        CAPABILITY_ID.test(tool)
        ? null
        : `${w}.tool : identifiant de capacité attendu (ex. « ui.click »)`;
    },
    () => (isPlainObject(value.arguments) ? null : `${w}.arguments : objet attendu`),
    () => integer(value, 'timeoutMs', w, 1, limits.maxTimeoutMs, true),
    () => id(value, 'runId', w, limits, true),
    () => id(value, 'actionId', w, limits, true),
  );
}

/**
 * Contrôle de l'heure d'un ordre : ni daté du futur, ni trop ancien, ni expiré, avec la tolérance
 * d'horloge. `nowSeconds` est l'heure du navigateur, en secondes.
 */
export function checkClaimsTimeWindow(
  claims: Pick<ToolCallClaims, 'iat' | 'exp'>,
  nowSeconds: number,
  options: TimeWindowOptions = {},
): string | null {
  const maxAge = options.maxAgeSeconds ?? DEFAULT_MAX_TOKEN_AGE_SECONDS;
  const tolerance = options.clockToleranceSeconds ?? DEFAULT_CLOCK_TOLERANCE_SECONDS;
  if (claims.iat > nowSeconds + tolerance) return 'ordre daté du futur (horloge désynchronisée ?)';
  if (nowSeconds - claims.iat > maxAge + tolerance) return `ordre trop ancien (plus de ${maxAge} secondes)`;
  if (nowSeconds > claims.exp + tolerance) return 'ordre expiré';
  return null;
}

/** Égalité structurelle de valeurs JSON (objets sans ordre de clés, listes avec ordre). */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => sameJson(v, b[i]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((k) => Object.prototype.hasOwnProperty.call(b, k) && sameJson(a[k], b[k]))
    );
  }
  return false;
}

/**
 * Compare les champs en clair du message aux claims signés. Tout écart est un refus : un champ
 * modifié, ajouté ou retiré après la signature. Les deux doivent avoir été validés avant.
 */
export function matchSignedPayload(payload: unknown, claims: ToolCallClaims): string | null {
  if (!isPlainObject(payload)) return 'payload : objet attendu';
  const p: Rec = payload;
  if (p.callId !== claims.jti) return 'payload.callId : différent du jti signé';
  if (p.tool !== claims.tool) return 'payload.tool : différent du tool signé';
  if (!sameJson(p.arguments, claims.arguments)) return 'payload.arguments : différent des arguments signés';
  if (p.timeoutMs !== claims.timeoutMs) return 'payload.timeoutMs : différent du timeoutMs signé';
  if (p.runId !== claims.runId) return 'payload.runId : différent du runId signé';
  if (p.actionId !== claims.actionId) return 'payload.actionId : différent de l’actionId signé';
  return null;
}

/** L'ordre à exécuter, tiré des claims signés (et d'eux seuls). Les claims doivent avoir été validés. */
export function toolCallFromClaims(claims: ToolCallClaims): Omit<ToolCallPayload, 'jws'> {
  return {
    callId: claims.jti,
    tool: claims.tool,
    arguments: claims.arguments,
    ...(claims.timeoutMs !== undefined ? { timeoutMs: claims.timeoutMs } : {}),
    ...(claims.runId !== undefined ? { runId: claims.runId } : {}),
    ...(claims.actionId !== undefined ? { actionId: claims.actionId } : {}),
  };
}
