/** @module @category Dimensions */
import type { Scope } from './types.js';

/** Réglages du moteur. Modifiables à chaud par l'administration (sauf `locked`, réservé au déploiement). */
export interface DimensionSettings {
  /** Nom affiché du template et de l'instance système. */
  defaultName: string;
  /** Contribution sans placement : rattachée à la dimension par défaut (`default`) ou affichée partout (`everywhere`). */
  undeclared: 'default' | 'everywhere';
  defaultScope: Scope;
  urlSync: boolean;
  remember: boolean;
  /**
   * Honorer aussi `meta.dimensions` déclaré par les apps. Faux par défaut : une app ne connaît pas les identifiants
   * des instances, son placement ne vient que de l'administration.
   */
  declarations: boolean;
  /** Verrouille toute écriture d'administration. Jamais modifiable par une commande. */
  locked: boolean;
}

export const DEFAULT_SETTINGS: DimensionSettings = {
  defaultName: 'Default',
  undeclared: 'default',
  defaultScope: 'subtree',
  urlSync: true,
  remember: true,
  declarations: false,
  locked: false,
};

/** Clés que l'administration peut changer. */
export const EDITABLE_SETTINGS = [
  'defaultName',
  'undeclared',
  'defaultScope',
  'urlSync',
  'remember',
  'declarations',
] as const;

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

const VALIDATORS: Record<(typeof EDITABLE_SETTINGS)[number], (value: unknown) => boolean> = {
  defaultName: (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 64,
  undeclared: (v) => v === 'default' || v === 'everywhere',
  defaultScope: (v) => v === 'self' || v === 'subtree',
  urlSync: (v) => typeof v === 'boolean',
  remember: (v) => typeof v === 'boolean',
  declarations: (v) => typeof v === 'boolean',
};

/**
 * Contrôle un lot de réglages. Les clés du moteur sont typées ; les autres (réglages du consommateur) doivent être des
 * valeurs JSON. `null` retire la clé (retour à la couche inférieure). Retourne les clés refusées.
 */
export function checkSettings(patch: Record<string, unknown>): string[] {
  const refused: string[] = [];
  for (const [key, value] of Object.entries(patch)) {
    if (FORBIDDEN.has(key) || key === 'locked') refused.push(key);
    else if (value === null) continue;
    else if (key in VALIDATORS) {
      if (!VALIDATORS[key as keyof typeof VALIDATORS](value)) refused.push(key);
    } else {
      try {
        JSON.stringify(value);
      } catch {
        refused.push(key);
      }
    }
  }
  return refused;
}

/** Réglages effectifs du moteur : défauts < base du consommateur < couches de données. Les valeurs invalides sont ignorées. */
export function effectiveSettings(
  base: Partial<DimensionSettings>,
  layered: Record<string, unknown>,
): DimensionSettings {
  const result: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const source of [base as Record<string, unknown>, layered]) {
    for (const key of EDITABLE_SETTINGS) {
      if (source[key] !== undefined && VALIDATORS[key](source[key])) result[key] = source[key];
    }
  }
  result.locked = base.locked ?? DEFAULT_SETTINGS.locked;
  return result as unknown as DimensionSettings;
}
