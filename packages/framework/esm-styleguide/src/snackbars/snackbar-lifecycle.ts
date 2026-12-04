import { Subject } from 'rxjs';

/** Pourquoi un snackbar a disparu : fermeture par l'utilisateur, délai, bouton d'action, `close()` du handle, ou remplacement par un doublon. */
export type SnackbarCloseReason = 'user' | 'timeout' | 'action' | 'api' | 'replaced';

/** Suivi d'un snackbar affiché par `showSnackbar` : `closed` se résout (jamais ne rejette) une seule fois, `close()` le ferme. */
export interface SnackbarHandle {
  readonly id: number;
  readonly closed: Promise<SnackbarCloseReason>;
  close(): void;
}

const pending = new Map<number, (reason: SnackbarCloseReason) => void>();
/** Demandes de fermeture programmatique, écoutées par le rendu des snackbars. */
export const snackbarCloseRequests = new Subject<number>();
/** Identifiants dont la fermeture a été demandée avant l'affichage (le rendu est différé d'un tour). */
const cancelledBeforeShow = new Set<number>();
/** Identifiants déjà transmis au rendu : seuls ceux-là peuvent être fermés par `snackbarCloseRequests`. */
const shown = new Set<number>();

export function trackSnackbar(id: number): SnackbarHandle {
  let settle!: (reason: SnackbarCloseReason) => void;
  const closed = new Promise<SnackbarCloseReason>((resolve) => (settle = resolve));
  pending.set(id, settle);
  return {
    id,
    closed,
    close: () => {
      if (!pending.has(id)) return;
      if (shown.has(id)) snackbarCloseRequests.next(id);
      else cancelledBeforeShow.add(id);
    },
  };
}

/** Résout `closed` d'un snackbar (idempotent). */
export function settleSnackbar(id: number, reason: SnackbarCloseReason): void {
  const settle = pending.get(id);
  if (!settle) return;
  pending.delete(id);
  shown.delete(id);
  cancelledBeforeShow.delete(id);
  settle(reason);
}

/** Vrai (et résout en `api`) si la fermeture a été demandée avant que le snackbar ne soit affiché : il ne doit alors jamais apparaître. */
export function consumeCancelledBeforeShow(id: number): boolean {
  if (!cancelledBeforeShow.has(id)) return false;
  settleSnackbar(id, 'api');
  return true;
}

/** Le rendu va recevoir ce snackbar : `close()` passe désormais par `snackbarCloseRequests`. */
export function markSnackbarShown(id: number): void {
  if (pending.has(id)) shown.add(id);
}
