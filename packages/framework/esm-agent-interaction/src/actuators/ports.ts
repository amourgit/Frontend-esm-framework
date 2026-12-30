/**
 * Ports des actionneurs : tout ce qui vient d'ailleurs (garde F3.5, observateur F3.4, stockage de
 * fichiers, curseur visible F4) entre par ici. Les actionneurs n'en dépendent que par ces formes.
 */
import type { ErrorCode } from '@egen-civitas/esm-agent-protocol';

export type GestureKind =
  'click' | 'hover' | 'type' | 'select_option' | 'toggle' | 'press_key' | 'scroll' | 'drag' | 'upload' | 'focus';

/** Ce que l'actionneur s'apprête à faire : la garde juge **avant** tout événement. */
export interface GuardRequest {
  kind: GestureKind;
  /** Élément visé (pour `press_key` : celui qui a le focus). */
  element?: Element;
  /** Destination d'un glisser-déposer. */
  to?: Element;
  text?: string;
  key?: string;
  fileId?: string;
  /** `type` : la saisie sera validée par Entrée (envoi du formulaire). */
  submit?: boolean;
  /** Second élément touché par un geste déjà jugé : il ne compte pas dans le débit. */
  sameGesture?: boolean;
}

export interface GuardRefusal {
  code: ErrorCode;
  message: string;
}

/**
 * Garde locale (§13.8, étape F3.5). Les actionneurs l'exigent : sans elle, rien ne s'exécute.
 * Renvoie un refus, ou `undefined` pour laisser passer.
 */
export interface ActionGuard {
  check(request: GuardRequest): GuardRefusal | undefined;
}

/** Observateur (§13.7, étape F3.4) : l'écran est-il stable ? */
export interface ScreenObserver {
  /** Rend la main quand l'écran ne change plus (ou au plus tard à son propre délai). */
  settle(options?: { signal?: AbortSignal }): Promise<void>;
}

/** Fichiers du stockage de la plateforme, par identifiant : jamais un chemin. */
export interface FileSource {
  load(fileId: string, options: { signal?: AbortSignal }): Promise<File>;
}

export interface GestureInfo {
  kind: GestureKind;
  element: Element;
  /** Boîte de l'élément visé, dans le repère de la fenêtre. */
  rect: { x: number; y: number; width: number; height: number };
}

/**
 * Présentation (curseur, halo, F4). Appelée **avant** le geste réel, qui s'exécute ensuite sur
 * l'élément : le curseur ne simule jamais un geste qui n'a pas été fait.
 */
export interface Presenter {
  beforeGesture(info: GestureInfo): void | Promise<void>;
}

export interface Clock {
  now(): number;
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
  nextFrame(): Promise<void>;
}
