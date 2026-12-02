import { isPlainObject } from './guards.js';

export const TELEMETRY_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type TelemetryLevel = (typeof TELEMETRY_LEVELS)[number];
export const HEALTH_STATUSES = ['ok', 'degraded', 'failing'] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

/** Plafonds de confidentialité par défaut (spec §12) : message, pile, détail et contexte sont tronqués, jamais transmis en entier. */
export const TELEMETRY_LIMITS = Object.freeze({ message: 2000, stack: 4096, detail: 500, contextBytes: 8 * 1024 });

/**
 * Politique de télémétrie d'une app, fixée par l'opérateur dans le grant `telemetry`.
 * - `levels` : niveaux de `log` acceptés (défaut : tous) ; les autres sont ignorés sans erreur.
 * - `sampleRate` : fraction (0–1) des `metric`, `trace` et `log` debug/info conservés (défaut 1). Les erreurs, avertissements et
 *   `health` ne sont JAMAIS échantillonnés : on ne perd pas un signal de panne.
 */
export interface TelemetryPolicy {
  levels: readonly TelemetryLevel[];
  sampleRate: number;
}

export const TELEMETRY_DEFAULTS: Readonly<TelemetryPolicy> = Object.freeze({ levels: TELEMETRY_LEVELS, sampleRate: 1 });

/** Politique effective ; toute valeur invalide retombe sur le défaut (jamais d'erreur). */
export function telemetryPolicy(config: unknown): TelemetryPolicy {
  const c = isPlainObject(config) ? config : {};
  const levels = Array.isArray(c.levels) ? TELEMETRY_LEVELS.filter((l) => (c.levels as unknown[]).includes(l)) : TELEMETRY_DEFAULTS.levels;
  const sampleRate = typeof c.sampleRate === 'number' && Number.isFinite(c.sampleRate) && c.sampleRate >= 0 && c.sampleRate <= 1 ? c.sampleRate : 1;
  return { levels, sampleRate };
}

/** Erreurs d'une config de grant `telemetry` (outils de validation de l'opérateur). */
export function validateTelemetryConfig(config: unknown): string[] {
  if (!isPlainObject(config)) return ['telemetry : objet attendu'];
  const errors: string[] = [];
  if (config.levels !== undefined && !(Array.isArray(config.levels) && config.levels.every((l) => (TELEMETRY_LEVELS as readonly unknown[]).includes(l)))) errors.push(`telemetry.levels : sous-ensemble de ${TELEMETRY_LEVELS.join(' | ')}`);
  if (config.sampleRate !== undefined && !(typeof config.sampleRate === 'number' && config.sampleRate >= 0 && config.sampleRate <= 1)) errors.push('telemetry.sampleRate : nombre de 0 à 1');
  return errors;
}

/** Tronque un texte à `max` caractères (avec marqueur) ; ne lève jamais. */
export function truncateText(v: unknown, max: number): string {
  const s = typeof v === 'string' ? v : String(v);
  return s.length <= max ? s : `${s.slice(0, Math.max(0, max - 1))}…`;
}

/** Contexte plafonné : au-delà de 8 Kio de JSON (ou non sérialisable), il est REMPLACÉ par un marqueur plutôt que transmis. */
export function capContext(ctx: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (ctx === undefined) return undefined;
  try {
    return JSON.stringify(ctx).length <= TELEMETRY_LIMITS.contextBytes ? ctx : { _truncated: true };
  } catch {
    return { _truncated: true };
  }
}
