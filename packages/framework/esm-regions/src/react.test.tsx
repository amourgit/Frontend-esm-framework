/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, jest-dom/prefer-to-have-style, jest-dom/prefer-to-have-text-content, jest-dom/prefer-to-have-attribute */
import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setEditMode } from './edit-mode.js';
import { memoryPersistence } from './ports.js';
import { Region } from './react/declare.js';
import { RegionGroup } from './react/Region.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

afterEach(() => {
  cleanup();
  setEditMode(false);
});

describe('rendu', () => {
  it('dessine l’arbre, applique les réglages et sélectionne pendant un brouillon', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', {
      regions: { 'bar.one': { layout: { gap: '4px' } }, child: { parent: 'bar.one' }, other: {} },
    });
    await system.setContext({ user: 'u' });
    const { container } = render(
      <RegionsProvider system={system} elementSlot={null}>
        <RegionGroup prefix="bar." />
        <Region id="missing" fallback="rien" />
      </RegionsProvider>,
    );
    const child = () => container.querySelector<HTMLElement>('[data-region-id="child"]')!;
    expect(container.querySelector<HTMLElement>('[data-region-id="bar.one"]')!.style.gap).toBe('4px');
    expect(container.querySelector('[data-region-id="other"]')).toBeNull();
    expect(container.textContent).toContain('rien');

    await act(async () => setEditMode(true));
    fireEvent.click(child());
    expect(child().hasAttribute('data-selected')).toBe(true);
    fireEvent.keyDown(window, { key: 'ArrowUp', code: 'ArrowUp' });
    expect(child().hasAttribute('data-selected')).toBe(false);
    act(() => setEditMode(false));
    expect(container.querySelector('[data-selected]')).toBeNull();
  });

  it('ouvre le panneau à côté de la région cliquée, pas au clic droit ni hors édition', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', { regions: { solo: { name: 'Outils' } } });
    await system.setContext({ user: 'u' });
    const view = render(
      <RegionsProvider system={system} elementSlot={null} panel={() => <p>panneau</p>}>
        <Region id="solo" />
      </RegionsProvider>,
    );
    const region = () => view.container.querySelector<HTMLElement>('[data-region-id="solo"]')!;
    fireEvent.click(region());
    expect(document.body.textContent).not.toContain('panneau');
    await act(async () => setEditMode(true));
    expect(region().getAttribute('data-region-label')).toBe('Outils');
    fireEvent.click(region());
    expect(document.body.textContent).toContain('panneau');
    fireEvent.keyDown(window, { key: 'Escape', code: 'Escape' });
    expect(document.body.textContent).not.toContain('panneau');
  });
});
