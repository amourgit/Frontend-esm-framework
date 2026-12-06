/**
 * Politique de validation des thèmes (documents rédigés par une source de confiance : studio, administrateur).
 *
 * Principe : ne JAMAIS perdre ni refuser de la donnée parce que le vocabulaire a évolué. Un groupe de tokens ou une clé
 * de premier niveau que le noyau ne connaît pas est CONSERVÉ avec un avertissement, après les mêmes contrôles de
 * sécurité que le reste (noms, grammaire des valeurs, tailles, collisions de variables). Chaque déploiement peut durcir
 * (`unknownTokenGroups: 'reject'`), déclarer ses propres groupes (`extraTokenGroups`) ou ajuster les plafonds.
 *
 * Ne s'applique PAS aux surcharges d'un utilisateur final : elles restent strictes (liste blanche) — voir les options
 * explicites de `validateTokens`.
 */
export interface ThemePolicy {
  /** Groupe de tokens absent du catalogue : 'preserve' (avertissement, conservé) ou 'reject' (erreur). */
  unknownTokenGroups: 'preserve' | 'reject';
  /** Groupes propres au déploiement, traités comme connus (aucun avertissement). */
  extraTokenGroups: string[];
  maxTokenLeaves: number;
  maxTokenDepth: number;
  /** Taille maximale de `tokens.meta` (JSON sérialisé). */
  maxMetaBytes: number;
  /** Taille cumulée maximale des clés de premier niveau hors `light`/`dark`/`tokens`. */
  maxExtensionBytes: number;
}

export const DEFAULT_THEME_POLICY: Readonly<ThemePolicy> = Object.freeze({
  unknownTokenGroups: 'preserve',
  extraTokenGroups: [],
  maxTokenLeaves: 4000,
  maxTokenDepth: 8,
  maxMetaBytes: 16 * 1024,
  maxExtensionBytes: 256 * 1024,
});

/** Plafonds absolus : une configuration ne peut pas les dépasser (protection contre les documents démesurés). */
export const HARD_LIMITS = Object.freeze({
  maxTokenLeaves: 20000,
  maxTokenDepth: 10,
  maxMetaBytes: 256 * 1024,
  maxExtensionBytes: 1024 * 1024,
});

const GROUP_RE = /^[A-Za-z][A-Za-z0-9-]{0,47}$/;
let current: ThemePolicy = { ...DEFAULT_THEME_POLICY, extraTokenGroups: [] };

export const getThemePolicy = (): Readonly<ThemePolicy> => current;

/** Valide une politique complète (fonction pure) ; lève une erreur au premier défaut. */
export function normalizeThemePolicy(next: ThemePolicy): ThemePolicy {
  if (next.unknownTokenGroups !== 'preserve' && next.unknownTokenGroups !== 'reject')
    throw new Error("unknownTokenGroups : 'preserve' ou 'reject'");
  for (const g of next.extraTokenGroups)
    if (!GROUP_RE.test(g)) throw new Error(`extraTokenGroups : nom de groupe invalide « ${g} »`);
  for (const k of ['maxTokenLeaves', 'maxTokenDepth', 'maxMetaBytes', 'maxExtensionBytes'] as const) {
    const v = next[k];
    if (!Number.isInteger(v) || v < 1 || v > HARD_LIMITS[k])
      throw new Error(`${k} : entier entre 1 et ${HARD_LIMITS[k]}`);
  }
  return { ...next, extraTokenGroups: [...new Set(next.extraTokenGroups)] };
}

export function configureThemePolicy(patch: Partial<ThemePolicy>): Readonly<ThemePolicy> {
  current = normalizeThemePolicy({ ...current, ...patch });
  return current;
}

export const resetThemePolicy = (): void => {
  current = { ...DEFAULT_THEME_POLICY, extraTokenGroups: [] };
};
