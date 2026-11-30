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
 * `esm-react-utils` est mocké globalement (setup-tests) : on simule ici le comportement
 * « slot sans extension » en rendant le fallback, comme le fait le vrai composant.
 */
function mockEmptySlot() {
  mockedExtensionSlot.mockImplementation(({ fallback, children }: any) => <>{children ?? fallback}</>);
}

beforeEach(() => {
  mockEmptySlot();
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('LoadingScreen', () => {
  it('rend le pictogramme de repli quand le slot est vide', () => {
    const { container } = render(<LoadingScreen />);

    expect(container.querySelector('.egen-loader')).toBeInTheDocument();
    expect(mockedExtensionSlot).toHaveBeenCalledWith(
      expect.objectContaining({ name: LOADING_SCREEN_SLOT }),
      expect.anything(),
    );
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

    expect(target.querySelector('.egen-loader')).toBeInTheDocument();

    await act(async () => {
      unmount();
    });
    expect(target.innerHTML).toBe('');
  });
});

describe('renderLoadingSpinner', () => {
  it('affiche l’écran de chargement puis le retire après le fondu', async () => {
    const close = renderLoadingSpinner(document.body);

    await waitFor(() => {
      expect(document.querySelector('.egen-loader-overlay .egen-loader')).toBeInTheDocument();
    });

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
        expect(document.querySelector('#egen-page-loader .egen-loader')).toBeInTheDocument();
      },
      { timeout: 1000 },
    );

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
