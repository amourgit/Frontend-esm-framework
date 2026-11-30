import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Test d'intégration : contrairement aux autres tests du package, on utilise le VRAI
// esm-react-utils (ExtensionSlot, ComponentContext, getSyncLifecycle) pour exercer toute la
// chaîne : LoadingScreen → slot → store → parcel single-spa → composant de l'app.
vi.mock('@egen-civitas/esm-react-utils', async (importOriginal) => importOriginal());

import {
  attach,
  LOADING_SCREEN_SLOT,
  registerExtension,
  updateInternalExtensionStore,
} from '@egen-civitas/esm-extensions';
import { getSyncLifecycle } from '@egen-civitas/esm-react-utils';
import { LoadingScreen } from './loading-screen';

function FakeLoader({ source }: { source?: string }) {
  return <div data-testid="custom-loader">loader:{String(source)}</div>;
}

describe('LoadingScreen (intégration, vrai ExtensionSlot)', () => {
  beforeEach(() => {
    updateInternalExtensionStore(() => ({ slots: {}, extensions: {} }));
  });

  it('reste transparent quand aucune extension n’est assignée', () => {
    const { container } = render(<LoadingScreen />);

    // Le slot est rendu mais vide : aucun pictogramme de repli n'apparaît.
    expect(container.querySelector('[data-extension-slot-name="loading-screen-slot"]')).toBeInTheDocument();
    expect(container.querySelector('.egen-loader')).not.toBeInTheDocument();
  });

  it('monte l’extension assignée au slot et lui transmet la source', async () => {
    registerExtension({
      name: 'test-loader',
      moduleName: 'test-app',
      load: getSyncLifecycle(FakeLoader, {
        moduleName: 'test-app',
        featureName: 'test',
        disableTranslations: true,
      }),
      meta: {},
      online: true,
      offline: true,
    });
    attach(LOADING_SCREEN_SLOT, 'test-loader');

    const { container } = render(<LoadingScreen state={{ source: 'page' }} />);

    expect(await screen.findByTestId('custom-loader')).toHaveTextContent('loader:page');
    expect(container.querySelector('.egen-loader')).not.toBeInTheDocument();
  });
});
