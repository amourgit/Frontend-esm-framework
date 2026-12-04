/** @module @category UI */
import React from 'react';
import { createRoot } from 'react-dom/client';
import { Subject } from 'rxjs';

import type { SnackbarDescriptor, SnackbarMeta } from './snackbar.component.js';
import ActiveSnackbars from './active-snackbar.component.js';
import { consumeCancelledBeforeShow, markSnackbarShown, trackSnackbar, type SnackbarHandle } from './snackbar-lifecycle.js';

export { type SnackbarDescriptor, type SnackbarType, type SnackbarMeta } from './snackbar.component.js';
export { type SnackbarCloseReason, type SnackbarHandle } from './snackbar-lifecycle.js';

const snackbarsSubject = new Subject<SnackbarMeta>();
let snackbarId = 0;

/**
 * Starts a rendering host for snack bar notifications. Should only be used by the app shell.
 * Under normal conditions there is no need to use this function.
 * @param target The container target that hosts the snack bar notifications.
 */
export function renderSnackbars(target: HTMLElement | null) {
  if (target) {
    const root = createRoot(target);
    root.render(<ActiveSnackbars subject={snackbarsSubject} />);
  }
}

function isNotEmpty(title: string) {
  return typeof title === 'string' ? title.trim().length > 0 : false;
}

/**
 * Displays a snack bar notification in the UI.
 * @param snackbar The description of the snack bar to display.
 * @returns A handle to follow (`closed`, resolved with the reason) or close (`close()`) the snack bar; `undefined` when the descriptor is invalid.
 * Existing callers that ignore the return value are unaffected.
 */
export function showSnackbar(snackbar: SnackbarDescriptor): SnackbarHandle | undefined {
  if (snackbar && isNotEmpty(snackbar.title)) {
    const id = snackbarId++;
    const handle = trackSnackbar(id);
    setTimeout(() => {
      if (consumeCancelledBeforeShow(id)) return;
      markSnackbarShown(id);
      snackbarsSubject.next({ ...snackbar, id });
    }, 0);
    return handle;
  }
  console.error(`showSnackbar must be called with an object having a 'title' property that is a non-empty string`);
  return undefined;
}
