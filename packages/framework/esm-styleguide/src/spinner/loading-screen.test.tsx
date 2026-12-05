import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOADING_SCREEN_SLOT } from '@egen-civitas/esm-extensions';
import { ExtensionSlot } from '@egen-civitas/esm-react-utils';
import { LoadingScreen, mountLoadingScreen } from './loading-screen';
import { renderLoadingSpinner } from './index';
import { showPageLoader } from './page-loader';

const mockedExtensionSlot = vi.mocked(ExtensionSlot);

/**
 * `esm-react-utils` est mocké globalement (setup-tests) : on simule le montage du slot par
 * une balise marqueur pour vérifier que l'écran de chargement l'héberge bien.
 */
function mockSlot() {
  mockedExtensionSlot.mockImplementation(({ children, fallback, ...props }: any) => (
    <div data-testid="loading-screen-slot" data-slot-props={JSON.stringify(props)}>
      {children ?? fallback ?? null}
    </div>
  ));
}

beforeEach(() => {
  mockSlot();
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('LoadingScreen', () => {
  it('héberge le slot sans aucun repli visuel (jamais l’ancien loader)', () => {
    const { container } = render(<LoadingScreen />);

    expect(screen.getByTestId('loading-screen-slot')).toBeInTheDocument();
    expect(container.querySelector('.egen-loader')).not.toBeInTheDocument();

    const props = mockedExtensionSlot.mock.calls.at(-1)?.[0] as Record<string, unknown>;
    expect(props).toMatchObject({ name: LOADING_SCREEN_SLOT });
    // Aucun fallback SVG : l'overlay reste transparent tant que l'app n'a rien fourni.
    expect(props).not.toHaveProperty('fallback');
  });

  it('transmet le state du slot (source boot/page) au ExtensionSlot', () => {
    render(<LoadingScreen state={{ source: 'boot' }} />);

    expect(mockedExtensionSlot).toHaveBeenCalledWith(
      expect.objectContaining({ name: LOADING_SCREEN_SLOT, state: { source: 'boot' } }),
      expect.anything(),
    );
  });
});

describe('mountLoadingScreen', () => {
  it('monte le contenu dans la cible et démonte proprement', async () => {
    const target = document.createElement('div');
    document.body.appendChild(target);

    let unmount: () => void = () => {};
    await act(async () => {
      unmount = mountLoadingScreen(target, { source: 'page' });
    });

    expect(target.querySelector('[data-testid="loading-screen-slot"]')).toBeInTheDocument();

    await act(async () => {
      unmount();
    });
    expect(target).toBeEmptyDOMElement();
  });
});

describe('renderLoadingSpinner', () => {
  it('affiche l’écran de chargement puis le retire après le fondu', async () => {
    // `renderLoadingSpinner` est une fonction du produit (elle renvoie `close`), pas un `render` de Testing Library.
    // eslint-disable-next-line testing-library/render-result-naming-convention
    const close = renderLoadingSpinner(document.body);

    await waitFor(() => {
      expect(
        document.querySelector('.egen-loader-overlay [data-testid="loading-screen-slot"]'),
      ).toBeInTheDocument();
    });
    expect(document.querySelector('.egen-loader-overlay .egen-loader')).not.toBeInTheDocument();

    close();
    expect(document.querySelector('.egen-loader-overlay')).toHaveClass('egen-anim-fade-out');

    await waitFor(
      () => {
        expect(document.querySelector('.egen-loader-overlay')).not.toBeInTheDocument();
      },
      { timeout: 1000 },
    );
  });
});

describe('showPageLoader', () => {
  it('affiche le loader après le délai puis le retire à la libération', async () => {
    const release = showPageLoader();

    // délai anti-clignotement de 120 ms : rien avant
    expect(document.getElementById('egen-page-loader')).not.toBeInTheDocument();

    await waitFor(
      () => {
        expect(
          document.querySelector('#egen-page-loader [data-testid="loading-screen-slot"]'),
        ).toBeInTheDocument();
      },
      { timeout: 1000 },
    );
    expect(document.querySelector('#egen-page-loader .egen-loader')).not.toBeInTheDocument();

    await act(async () => {
      release();
    });
    await waitFor(
      () => {
        expect(document.getElementById('egen-page-loader')).not.toBeInTheDocument();
      },
      { timeout: 1000 },
    );
  });
});
