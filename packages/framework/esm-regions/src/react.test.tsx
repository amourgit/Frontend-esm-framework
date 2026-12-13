/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, jest-dom/prefer-to-have-style, jest-dom/prefer-to-have-text-content, jest-dom/prefer-to-have-attribute */
import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { memoryPersistence } from './ports.js';
import { Region, RegionGroup } from './react/Region.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

afterEach(cleanup);

describe('rendu', () => {
  it('dessine l’arbre, applique les réglages et sélectionne pendant un brouillon', async () => {
    const system = createRegionSystem({
      persistence: memoryPersistence(),
      policy: { grants: [], adminRoles: ['admin'] },
    });
    system.propose('app', {
      regions: { 'bar.one': { layout: { gap: '4px' } }, child: { parent: 'bar.one' }, other: {} },
    });
    await system.setContext({ user: 'u', roles: ['admin'] });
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

    await act(() => system.edit('user'));
    fireEvent.click(child());
    expect(child().hasAttribute('data-selected')).toBe(true);
    fireEvent.keyDown(window, { key: 'ArrowUp', code: 'ArrowUp' });
    expect(child().hasAttribute('data-selected')).toBe(false);
    act(() => system.discard());
    expect(container.querySelector('[data-selected]')).toBeNull();
  });
});
