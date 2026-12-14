import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { AssignedExtension } from '@egen-civitas/esm-extensions';
import { getRegionSystem, type RegionSystem } from '../system.js';
import type { Device } from '../types.js';
import { type EditorUi, RegionsContext, useRegionState } from './context.js';
import { EditorController } from './EditorController.js';
import { ExtensionElements, REGION_SLOT } from './elements.js';

const deviceNow = (): Device => {
  const width = typeof window === 'undefined' ? 1200 : window.innerWidth;
  return width < 640 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
};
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
  isElementAvailable?: (extension: AssignedExtension) => boolean;
  /** Préfixe des régions créées en déposant sur « nouvelle région ». */
  newRegionPrefix?: string;
  /** « Voir comme » : prévisualise un autre appareil ou d'autres rôles. */
  preview?: { device?: Device; roles?: string[] };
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
  const measured = useSyncExternalStore(onResize, deviceNow, deviceNow);
  const device = preview?.device ?? measured;
  const [now, expire] = useReducer(() => Date.now(), Date.now());
  const tree = useMemo(
    () => system.resolve({ device, now: Date.now(), ...(preview?.roles && { roles: preview.roles }) }, state),
    [system, state, device, preview?.roles, now],
  );

  // Régions éphémères : un seul minuteur, sur la prochaine expiration.
  useEffect(() => {
    if (tree.nextExpiry === undefined) return;
    const timer = setTimeout(expire, Math.min(tree.nextExpiry - Date.now() + 10, 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [tree.nextExpiry]);

  const [ui, setUi] = useState<EditorUi>({ selection: [], hover: null, sorting: false });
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
    () => ({ system, state, tree, device, ui, setUi, host }),
    [system, state, tree, device, ui, host],
  );
  return (
    <RegionsContext.Provider value={value}>
      {children}
      {elementSlot && <ExtensionElements slot={elementSlot} state={elementState} isAvailable={isElementAvailable} />}
      <EditorController sortChord={sortChord} newRegionPrefix={newRegionPrefix} />
    </RegionsContext.Provider>
  );
};
