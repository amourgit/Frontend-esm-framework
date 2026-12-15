/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-unnecessary-act, testing-library/prefer-screen-queries, jest-dom/prefer-to-have-attribute, jest-dom/prefer-to-have-text-content */
import React from 'react';
import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { setEditMode } from './edit-mode.js';
import { memoryPersistence } from './ports.js';
import { RegionGroup } from './react/Region.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

describe('sélection après un survol', () => {
  it('ne boucle pas quand un clic arrive avant que le survol soit rendu', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', { regions: { 'bar.one': {} } });
    await system.setContext({ user: 'u' });
    const view = render(
      <RegionsProvider system={system} elementSlot={null} panel={() => <p>panneau</p>}>
        <RegionGroup prefix="bar." />
      </RegionsProvider>,
    );
    await act(async () => setEditMode(true));
    const region = view.container.querySelector<HTMLElement>('[data-region-id="bar.one"]')!;

    // Hors `act` : React garde ses vraies priorités (survol = continu, clic = immédiat), comme un navigateur.
    const flag = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    flag.IS_REACT_ACT_ENVIRONMENT = false;
    // happy-dom ne renseigne pas `window.event`, dont React déduit la priorité : on le fait comme un navigateur.
    for (const event of [
      new PointerEvent('pointermove', { bubbles: true }),
      new MouseEvent('click', { bubbles: true }),
    ]) {
      Object.defineProperty(window, 'event', { configurable: true, value: event });
      region.dispatchEvent(event);
    }
    Object.defineProperty(window, 'event', { configurable: true, value: undefined });
    await new Promise((resolve) => setTimeout(resolve, 100));
    flag.IS_REACT_ACT_ENVIRONMENT = true;

    expect(errors.mock.calls.flat().join(' ')).not.toContain('Maximum update depth');
    expect(document.body.textContent).toContain('panneau');
    errors.mockRestore();
    view.unmount();
    setEditMode(false);
  });
});
