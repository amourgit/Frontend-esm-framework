import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { AssignedExtension } from '@egen-civitas/esm-extensions';
import { getRegionSystem, type RegionSystem } from '../system.js';
import { screenRange, screenViewport } from '../screens.js';
import type { Settings, Viewport } from '../types.js';
import { type EditorUi, RegionsContext, useRegionState } from './context.js';
import { EditorController } from './EditorController.js';
import { ExtensionElements, REGION_SLOT } from './elements.js';

const viewportNow = () => (typeof window === 'undefined' ? '1280x800' : `${window.innerWidth}x${window.innerHeight}`);
const onResize = (listener: () => void) => {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
};

export interface RegionsProviderProps {
  system?: RegionSystem;
  /** Slot des éléments (`null` : aucune extension montée par ce fournisseur). */
  elementSlot?: string | null;
  /** État transmis aux extensions placées. */
  elementState?: Record<string, unknown>;
  /** Filtre d'affichage (ex. app active) ; sans effet pendant l'édition. */
  isElementAvailable?: (extension: AssignedExtension, settings: Settings) => boolean;
  /** Préfixe des régions créées en déposant sur « nouvelle région ». */
  newRegionPrefix?: string;
  /** « Voir comme » : prévisualise une autre taille d'écran. */
  preview?: Viewport;
  /** Raccourci maintenu pour trier à la souris. */
  sortChord?: string;
  children: React.ReactNode;
}

export const RegionsProvider: React.FC<RegionsProviderProps> = ({
  system = getRegionSystem(),
  elementSlot = REGION_SLOT,
  preview,
  sortChord = 'Control+AltLeft',
  elementState,
  isElementAvailable,
  newRegionPrefix = 'region.',
  children,
}) => {
  const state = useRegionState(system);
  const size = useSyncExternalStore(onResize, viewportNow, viewportNow);
  const [ui, setUi] = useState<EditorUi>({ selection: [], hover: null, sorting: false });
  const editedScreen = state.draft && ui.screen ? ui.screen : undefined;
  const viewport = useMemo(() => {
    const [width, height] = size.split('x').map(Number);
    const measured = preview ?? { width, height };
    const range = editedScreen ? screenRange(editedScreen, system.screens(state)) : null;
    return range ? screenViewport(range, measured) : measured;
  }, [size, preview, editedScreen, system, state]);
  const [now, expire] = useReducer(() => Date.now(), Date.now());
  const tree = useMemo(
    () => system.resolve({ viewport, now: Date.now(), includeHidden: false }, state),
    [system, state, viewport, now],
  );

  // Régions éphémères : un seul minuteur, sur la prochaine expiration.
  useEffect(() => {
    if (tree.nextExpiry === undefined) return;
    const timer = setTimeout(expire, Math.min(tree.nextExpiry - Date.now() + 10, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [tree.nextExpiry]);

  const hosts = useRef(new Map<string, HTMLElement>());
  const host = useCallback((id: string) => {
    let node = hosts.current.get(id);
    if (!node) {
      node = document.createElement('div');
      node.style.display = 'contents';
      hosts.current.set(id, node);
    }
    return node;
  }, []);

  const value = useMemo(
    () => ({ system, state, tree, viewport, ui, setUi, host }),
    [system, state, tree, viewport, ui, host],
  );
  return (
    <RegionsContext.Provider value={value}>
      {children}
      {elementSlot && <ExtensionElements slot={elementSlot} state={elementState} isAvailable={isElementAvailable} />}
      <EditorController sortChord={sortChord} newRegionPrefix={newRegionPrefix} />
    </RegionsContext.Provider>
  );
};
