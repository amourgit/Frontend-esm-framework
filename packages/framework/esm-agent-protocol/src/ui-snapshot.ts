/**
 * Instantané de l'écran renvoyé par `ui.describe` (étape F3.1, architecture §13.3).
 * Ce sont des **données** : tout texte lu à l'écran est un contenu non fiable, jamais un ordre.
 */

/** Position et taille en pixels, dans le repère de la fenêtre. */
export interface UiRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type UiRiskHint = 'reversible' | 'irreversible' | 'sensitive';

/** Les clés présentes dépendent du rôle : seules celles qui ont un sens pour l'élément. */
export interface UiElementState {
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  readonly?: boolean;
  checked?: boolean | 'mixed';
  selected?: boolean;
  expanded?: boolean;
  pressed?: boolean | 'mixed';
  /** Niveau d'un titre. */
  level?: number;
}

export interface UiElement {
  /** Valable pour son instantané seulement (`STALE_REF` sinon). */
  ref: string;
  /** Rôle ARIA, explicite ou déduit de la balise. */
  role: string;
  /** Nom **accessible**, calculé selon les règles ARIA ; `null` si masqué. */
  name: string | null;
  /** Valeur d'un champ ; `null` pour un champ masqué (`masked`). Absente hors des champs. */
  value?: string | null;
  /** Vrai quand le mot de passe ou le contenu sensible est caché (`data-agent-sensitive`). */
  masked?: boolean;
  state: UiElementState;
  visible: boolean;
  bounds: UiRect;
  /** Valeur de `data-agent-id`. */
  declaredId: string | null;
  /** Valeur de `data-agent-risk`. */
  riskHint: UiRiskHint | null;
  frameId: string;
}

export interface UiSnapshot {
  snapshotId: string;
  route: string;
  title: string;
  dialogOpen: boolean;
  /** `ref` de l'élément qui a le focus, s'il figure dans l'instantané. */
  focus: string | null;
  /** Vrai si le plafond d'éléments ou de parcours a coupé la liste : préciser avec `within`. */
  truncated: boolean;
  elements: UiElement[];
}
