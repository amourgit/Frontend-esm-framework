/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, testing-library/prefer-screen-queries, jest-dom/prefer-to-have-text-content */
import React, { useEffect } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setEditMode } from './edit-mode.js';
import { memoryPersistence } from './ports.js';
import { Region } from './react/declare.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

afterEach(() => {
  cleanup();
  setEditMode(false);
});

describe('dossiers et fichiers', () => {
  it('range tout contenu, le déplace sans le remonter et laisse ses commandes utilisables', async () => {
    const mounted = vi.fn();
    const clicked = vi.fn();
    const Editor = ({ id }: { id: string }) => {
      useEffect(() => void mounted(), []);
      return (
        <p id={id}>
          texte<button onClick={clicked}>Envoyer</button>
        </p>
      );
    };
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u' });
    const view = render(
      <RegionsProvider system={system} elementSlot={null}>
        <Region id="body">
          <Region id="centre">
            <Editor id="main" />
          </Region>
          <Region id="bas">
            <footer>pied</footer>
          </Region>
        </Region>
      </RegionsProvider>,
    );
    const text = (id: string) => view.container.querySelector(`[data-region-id="${id}"]`)!.textContent;
    expect(text('body')).toBe('texteEnvoyerpied');
    expect(text('centre')).toBe('texteEnvoyer');

    await act(async () => setEditMode(true));
    act(() => void system.execute({ type: 'move', kind: 'element', id: 'main', parent: 'bas' }));
    expect(text('bas')).toContain('texteEnvoyer');
    act(() => void system.execute({ type: 'move', kind: 'region', id: 'bas', parent: 'centre' }));
    expect(text('centre')).toContain('pied');
    expect(mounted).toHaveBeenCalledTimes(1);

    fireEvent.click(view.getByText('Envoyer'));
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('[data-selected]')).toBeNull();
    fireEvent.click(view.getByText('texte', { exact: false, selector: 'p' }));
    expect(view.container.querySelector('[data-element-id="main"][data-selected]')).not.toBeNull();
  });
});
