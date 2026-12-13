/* eslint-disable testing-library/no-container, testing-library/no-node-access */
import React from 'react';
import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { memoryPersistence } from './ports.js';
import { Region } from './react/Region.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

const mounts = vi.hoisted(() => ({ count: 0 }));
const EXTENSIONS = vi.hoisted(() => [{ id: 'clock', meta: { region: { parent: 'a' } } }]);

vi.mock('@egen-civitas/esm-react-utils', async () => {
  const { createElement, useEffect } = await import('react');
  return {
    useAssignedExtensions: () => EXTENSIONS,
    ExtensionSlot: () => {
      useEffect(() => void mounts.count++, []);
      return createElement('span', null, 'horloge');
    },
  };
});

describe('éléments', () => {
  it('déplace une extension sans la remonter', async () => {
    const system = createRegionSystem({
      persistence: memoryPersistence(),
      policy: { grants: [], adminRoles: ['admin'] },
    });
    system.propose('app', { regions: { a: {}, b: {} } });
    await system.setContext({ user: 'u', roles: ['admin'] });
    const { container } = render(
      <RegionsProvider system={system}>
        <Region id="a" />
        <Region id="b" />
      </RegionsProvider>,
    );
    const inside = (id: string) => container.querySelector(`[data-region-id="${id}"]`)!.textContent;
    expect(inside('a')).toBe('horloge');
    await act(() => system.edit('user'));
    act(() => void system.execute({ type: 'move', kind: 'element', id: 'clock', parent: 'b' }));
    expect(inside('b')).toBe('horloge');
    expect(mounts.count).toBe(1);
  });
});
