import React, { useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react-dom';
import { useRegions } from './context.js';

/** Affiche le panneau juste à côté de la région (ou de l'élément) sélectionné. */
export const PanelHost: React.FC<{ panel: React.ComponentType }> = ({ panel: Panel }) => {
  const { ui, scope, state } = useRegions();
  const target = state.draft ? ui.selection[ui.selection.length - 1] : undefined;
  const { refs, floatingStyles } = useFloating({
    placement: 'bottom-start',
    strategy: 'fixed',
    middleware: [offset(8), flip({ padding: 8 }), shift({ padding: 8, crossAxis: true })],
    whileElementsMounted: autoUpdate,
  });

  useLayoutEffect(() => {
    if (!target) return;
    const id = target.id.replace(/["\\]/g, '\\$&');
    refs.setReference(document.querySelector(`[data-region-scope="${scope}"][data-${target.kind}-id="${id}"]`));
  });

  if (!target) return null;
  return createPortal(
    <div
      ref={refs.setFloating}
      style={{ ...floatingStyles, zIndex: 1000 }}
      data-region-editor-ui=""
      data-region-scope={scope}
    >
      <Panel />
    </div>,
    document.body,
  );
};
