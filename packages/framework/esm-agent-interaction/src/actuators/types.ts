import type { Observation, Target } from '@egen-civitas/esm-agent-protocol';

export type ClickButton = 'left' | 'right' | 'middle';
export type Modifier = 'Control' | 'Shift' | 'Alt' | 'Meta';
export type ScrollDirection = 'up' | 'down' | 'left' | 'right';

export interface ClickParams {
  target: Target;
  button?: ClickButton;
  /** 1 (simple) ou 2 (double). */
  clicks?: 1 | 2;
  modifiers?: Modifier[];
}
export interface HoverParams {
  target: Target;
}
export interface TypeParams {
  target: Target;
  text: string;
  /** Remplace le contenu actuel. Vrai par défaut ; faux pour ajouter à la suite. */
  clear?: boolean;
  /** Appuie sur Entrée à la fin. */
  submit?: boolean;
}
export interface SelectOptionParams {
  target: Target;
  /** Valeur de l'option, ou son libellé : l'un des deux. */
  value?: string;
  label?: string;
}
export interface ToggleParams {
  target: Target;
  /** État voulu. Absent : on inverse. */
  checked?: boolean;
}
export interface PressKeyParams {
  key: string;
  modifiers?: Modifier[];
}
export interface ScrollParams {
  direction?: ScrollDirection;
  /** En pixels. Absent : 80 % de la hauteur (ou de la largeur) de la fenêtre. */
  amount?: number;
  /** Fait défiler jusqu'à cet élément, à la place d'une direction. */
  toTarget?: Target;
}
export interface DragParams {
  from: Target;
  to: Target;
}
export interface UploadParams {
  target: Target;
  /** Fichier du stockage de la plateforme : jamais un chemin ni une adresse. */
  fileId: string;
}
export interface FocusParams {
  target: Target;
}
export interface WaitForParams {
  condition: Observation;
  /** Par défaut 5 000 ms. */
  timeoutMs?: number;
}

/** Commun à tous les gestes. */
export interface GestureOptions {
  /** Abandonne le geste : il s'arrête là où il en est (la page n'est pas « défaite »). */
  signal?: AbortSignal;
}
