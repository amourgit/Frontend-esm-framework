import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Target } from '../editor.js';
import type { RegionSystem, RegionSystemState } from '../system.js';
import type { ResolvedTree } from '../tree.js';
import type { Viewport } from '../types.js';

export interface EditorUi {
  selection: Target[];
  hover: Target | null;
  /** Le raccourci de tri est maintenu. */
  sorting: boolean;
  /** Écran en cours d'édition : les changements ne valent que pour lui. */
  screen?: string;
}

export interface RegionsContextValue {
  system: RegionSystem;
  /** Identifiant du fournisseur : distingue ses régions de celles des autres. */
  scope: string;
  /** Ferme le panneau ; le mode édition reste actif. */
  closePanel: () => void;
  state: RegionSystemState;
  tree: ResolvedTree;
  /** Taille réelle, ou celle de l'écran prévisualisé. */
  viewport: Viewport;
  ui: EditorUi;
  setUi: (update: (ui: EditorUi) => EditorUi) => void;
  /** Nœud DOM stable d'un élément : le déplacer ne le démonte pas. */
  host: (id: string) => HTMLElement;
}

export const RegionsContext = createContext<RegionsContextValue | null>(null);

export function useRegions(): RegionsContextValue {
  const value = useContext(RegionsContext);
  if (!value) throw new Error('`useRegions` doit être utilisé sous `<RegionsProvider>`.');
  return value;
}

export const useRegionState = (system: RegionSystem) =>
  useSyncExternalStore(system.store.subscribe, system.store.getState, system.store.getState);
