/** @module @category UI */
import React, { useEffect, useState, useCallback } from 'react';
import type { Subject } from 'rxjs';
import type { SnackbarMeta } from './snackbar.component.js';
import { Snackbar } from './snackbar.component.js';
import { settleSnackbar, snackbarCloseRequests, type SnackbarCloseReason } from './snackbar-lifecycle.js';

interface ActiveSnackbarProps {
  subject: Subject<SnackbarMeta>;
}

const ActiveSnackbars: React.FC<ActiveSnackbarProps> = ({ subject }) => {
  const [snackbars, setSnackbars] = useState<Array<SnackbarMeta>>([]);

  const closeSnackbar = useCallback((snackbar: SnackbarMeta, reason: SnackbarCloseReason = 'user') => {
    setSnackbars((snackbars) => snackbars.filter((t) => t !== snackbar));
    settleSnackbar(snackbar.id, reason);
  }, []);

  useEffect(() => {
    const subscription = subject.subscribe((snackbar) =>
      setSnackbars((snackbars) => {
        const isSame = (n: SnackbarMeta) =>
          n.subtitle === snackbar.subtitle &&
          n.actionButtonLabel === snackbar.actionButtonLabel &&
          n.onActionButtonClick === snackbar.onActionButtonClick &&
          n.kind === snackbar.kind &&
          n.title === snackbar.title;
        // Un doublon exact remplace le précédent : son suivi se résout en `replaced`.
        snackbars.filter(isSame).forEach((n) => settleSnackbar(n.id, 'replaced'));
        return [...snackbars.filter((n) => !isSame(n)), snackbar];
      }),
    );
    const closing = snackbarCloseRequests.subscribe((id) => {
      setSnackbars((snackbars) => snackbars.filter((t) => t.id !== id));
      settleSnackbar(id, 'api');
    });

    return () => {
      subscription.unsubscribe();
      closing.unsubscribe();
    };
  }, [subject]);

  return (
    <>
      {snackbars.map((snackbar) => (
        <Snackbar key={snackbar.id} snackbar={snackbar} closeSnackbar={(reason) => closeSnackbar(snackbar, reason)} />
      ))}
    </>
  );
};

export default ActiveSnackbars;
