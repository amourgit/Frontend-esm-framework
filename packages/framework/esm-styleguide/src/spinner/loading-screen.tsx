/** @module @category UI */
import React, { useContext } from 'react';
import { createRoot } from 'react-dom/client';
import { LOADING_SCREEN_SLOT, type LoadingScreenSlotState } from '@egen-civitas/esm-extensions';
import { ComponentContext, ExtensionSlot } from '@egen-civitas/esm-react-utils';

/**
 * Contexte de secours : `ExtensionSlot` exige un `ComponentContext`. L'écran de chargement est
 * monté par le shell, hors de toute app (même cas que le panneau du staggered menu).
 */
const FALLBACK_CONTEXT = { moduleName: '@egen-civitas/esm-styleguide', featureName: 'loading-screen' } as const;

export interface LoadingScreenProps {
  /** État transmis aux extensions du slot (`source` : `'boot'` ou `'page'`). */
  state?: LoadingScreenSlotState;
}

/**
 * Contenu de l'écran de chargement du shell : les extensions assignées au slot
 * {@link LOADING_SCREEN_SLOT} (ex. le logo glass d'`esm-branding-app`).
 *
 * Pas de repli visuel : tant qu'aucune extension n'est assignée (ou que son parcel n'est pas
 * encore monté), l'overlay reste transparent — on ne montre jamais un autre loader que celui
 * fourni par l'app.
 */
export function LoadingScreen({ state }: LoadingScreenProps) {
  const context = useContext(ComponentContext);
  const value = context?.moduleName ? context : FALLBACK_CONTEXT;

  return (
    <ComponentContext.Provider value={value}>
      <ExtensionSlot name={LOADING_SCREEN_SLOT} state={state} />
    </ComponentContext.Provider>
  );
}

/**
 * Monte l'écran de chargement React dans `target` (overlay `.egen-loader-overlay`).
 * Retourne la fonction de démontage (idempotente).
 */
export function mountLoadingScreen(target: HTMLElement, state?: LoadingScreenSlotState): () => void {
  const root = createRoot(target);
  root.render(<LoadingScreen state={state} />);
  let unmounted = false;
  return () => {
    if (unmounted) return;
    unmounted = true;
    root.unmount();
  };
}
