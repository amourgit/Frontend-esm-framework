/** @module @category UI */
import React, { useCallback, useState, useEffect } from 'react';
import classnames from 'classnames';
import { getCoreTranslation } from '@egen-civitas/esm-translations';
import { NotificationBanner } from '../ui/index.js';
import type { SnackbarCloseReason } from './snackbar-lifecycle.js';
import styles from './snackbar.module.css';

// Design documentation for Snackbars https://egen.alpha.vercel.com/design-system
export interface SnackbarProps {
  snackbar: SnackbarMeta;
  closeSnackbar(reason?: SnackbarCloseReason): void;
}

export interface SnackbarDescriptor {
  actionButtonLabel?: string;
  isLowContrast?: boolean;
  kind?: SnackbarType | string;
  onActionButtonClick?: () => void;
  progressActionLabel?: string;
  subtitle?: React.ReactNode;
  timeoutInMs?: number;
  autoClose?: boolean;
  title: string;
}

export interface SnackbarMeta extends SnackbarDescriptor {
  id: number;
}

export type SnackbarType = 'error' | 'info' | 'info-square' | 'success' | 'warning' | 'warning-alt';

export const Snackbar: React.FC<SnackbarProps> = ({ snackbar, closeSnackbar: removeSnackBarFromDom }) => {
  const {
    actionButtonLabel = '',
    kind = 'success',
    onActionButtonClick = () => {},
    isLowContrast = kind !== 'error',
    progressActionLabel,
    subtitle = '',
    timeoutInMs = 5000,
    autoClose = kind !== 'error',
    title,
    id,
    ...props
  } = snackbar;

  const [actionText, setActionText] = useState(actionButtonLabel);
  const [applyAnimation, setApplyAnimation] = useState(true);
  const [isClosing, setIsClosing] = useState(false);

  const closeSnackbar = useCallback(
    (reason: SnackbarCloseReason) => {
      // This is to add a slide out animation before closing the snackbar
      // The animation lasts for 250ms, thus the timeout
      setTimeout(() => removeSnackBarFromDom(reason), 250);
    },
    [removeSnackBarFromDom],
  );

  const onCloseSnackbar = useCallback(
    (reason: SnackbarCloseReason) => {
      setIsClosing(true);
      closeSnackbar(reason);
    },
    [closeSnackbar],
  );

  const handleActionClick = () => {
    onActionButtonClick();
    onCloseSnackbar('action');
    if (progressActionLabel) {
      setActionText(progressActionLabel);
    }
  };

  useEffect(() => {
    if (autoClose) {
      const timeoutId = setTimeout(() => onCloseSnackbar('timeout'), timeoutInMs);
      return () => clearTimeout(timeoutId);
    }
  }, [timeoutInMs, autoClose, onCloseSnackbar]);

  useEffect(() => {
    setApplyAnimation(false);

    window.setTimeout(() => {
      setApplyAnimation(true);
    }, 0);
  }, []);

  return (
    <NotificationBanner
      actionLabel={actionText}
      statusLabel={getCoreTranslation('closeSnackbar', 'Close snackbar')}
      closeLabel={getCoreTranslation('closeSnackbar', 'Close snackbar')}
      className={classnames(styles.slideIn, {
        [styles.animated]: applyAnimation,
        [styles.slideOut]: isClosing,
      })}
      kind={kind as SnackbarType}
      onAction={handleActionClick}
      onClose={() => closeSnackbar('user')}
      subtitle={subtitle}
      title={title}
    />
  );
};
