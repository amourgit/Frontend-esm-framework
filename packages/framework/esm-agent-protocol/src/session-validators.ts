/**
 * Validateurs de la poignée de main (étape F2.2) : `session.hello` (client → serveur) et
 * `session.welcome` (serveur → client). Même convention que `validators.ts` : fonctions pures qui
 * renvoient `null` si la valeur est valide, sinon une phrase d'erreur précise.
 *
 * Client et serveur valident la **même forme** : un nom de capacité ou un identifiant de session
 * mal formé est refusé des deux côtés.
 */
import { firstError, id, integer, limitsOf, text, validateEnvelope } from './validators.js';
import type { Rec, ValidationLimits } from './validators.js';

/** Nom d'une capacité négociée (ex. `agent-runs.v1`) : minuscules, chiffres, « . », « _ », « - ». */
const CAPABILITY_NAME = /^[a-z][a-z0-9._-]*$/;

/** Version du protocole parlée par ce paquet (`egen-agent.v1`). */
export const PROTOCOL_VERSION = 1;

/** Bornes du battement annoncé par le serveur (ms) : ni plus rapide qu'une seconde, ni au-delà d'une heure. */
export const MIN_HEARTBEAT_MS = 1000;
export const MAX_HEARTBEAT_MS = 3_600_000;

function capabilityList(payload: Rec, key: string, where: string, limits: ValidationLimits): string | null {
  const list = payload[key];
  if (!Array.isArray(list)) return `${where}.${key} : liste de capacités attendue`;
  if (list.length > limits.maxArrayLength) return `${where}.${key} : ${limits.maxArrayLength} éléments au plus`;
  const seen = new Set<string>();
  for (let i = 0; i < list.length; i++) {
    const c: unknown = list[i];
    if (typeof c !== 'string' || c.length === 0 || c.length > 64 || !CAPABILITY_NAME.test(c)) {
      return `${where}.${key}[${i}] : nom de capacité attendu (ex. « agent-runs.v1 »)`;
    }
    if (seen.has(c)) return `${where}.${key}[${i}] : « ${c} » en double`;
    seen.add(c);
  }
  return null;
}

/** Valide l'enveloppe, son type attendu, puis son payload. */
function validateHandshake(
  value: unknown,
  type: string,
  limits: ValidationLimits,
  checkPayload: (payload: Rec) => string | null,
): string | null {
  const envelope = validateEnvelope(value, limits);
  if (envelope !== null) return envelope;
  const env = value as Rec;
  if (env.type !== type) return `enveloppe.type : « ${type} » attendu`;
  return checkPayload(env.payload as Rec);
}

/** Valide un message `session.hello` : `clientId`, `protocol`, `locale?`, `capabilities`, `resumeSessionId?`. */
export function validateSessionHello(value: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  const w = 'payload';
  return validateHandshake(value, 'session.hello', limits, (p) =>
    firstError(
      () => id(p, 'clientId', w, limits),
      () => integer(p, 'protocol', w, 1, 999),
      () => text(p, 'locale', w, 35, true),
      () => capabilityList(p, 'capabilities', w, limits),
      () => id(p, 'resumeSessionId', w, limits, true),
    ),
  );
}

/** Valide un message `session.welcome` : `sessionId`, `protocol`, `capabilities` retenues, `heartbeatMs?`. */
export function validateSessionWelcome(value: unknown, limitsOverride?: Partial<ValidationLimits>): string | null {
  const limits = limitsOf(limitsOverride);
  const w = 'payload';
  return validateHandshake(value, 'session.welcome', limits, (p) =>
    firstError(
      () => id(p, 'sessionId', w, limits),
      () => integer(p, 'protocol', w, 1, 999),
      () => capabilityList(p, 'capabilities', w, limits),
      () => integer(p, 'heartbeatMs', w, 1, MAX_HEARTBEAT_MS, true),
    ),
  );
}
