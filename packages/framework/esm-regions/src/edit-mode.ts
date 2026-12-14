/** @module @category Regions */
import { useSyncExternalStore, type ComponentType } from 'react';
import { createGlobalStore } from '@egen-civitas/esm-state';

// LE mode édition, commun à toute l'application. Seuls les Paramètres l'activent ; tout système configurable
// (régions, rails, à venir) LIT ce store avant de permettre une modification.

export interface EditModeState {
  active: boolean;
  /** Fournisseur de régions qui détient la sélection : un seul panneau à la fois. */
  focus: string | null;
  /** Panneau de configuration d'une région, fourni une fois pour toute l'application. */
  panel: ComponentType | null;
}

export const editModeStore = createGlobalStore<EditModeState>('egen-edit-mode', {
  active: false,
  focus: null,
  panel: null,
});

export const setEditMode = (active: boolean) => editModeStore.setState({ active, focus: null });
export const isEditMode = () => editModeStore.getState().active;
export const useEditModeStore = () =>
  useSyncExternalStore(editModeStore.subscribe, editModeStore.getState, editModeStore.getState);
/** Synchrone : la valeur change dans le même rendu que le store. */
export const useEditMode = () => useSyncExternalStore(editModeStore.subscribe, isEditMode, isEditMode);
export const registerRegionPanel = (panel: ComponentType) => editModeStore.setState({ panel });
