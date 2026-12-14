/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/prefer-screen-queries, jest-dom/prefer-to-have-text-content */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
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
    // L'instance d'enregistrement du slot ne retient aucune extension : elle n'affiche rien.
    ExtensionSlot: ({ select }: { select: (all: Array<{ id: string }>) => unknown[] }) => {
      const shown = select([{ id: 'clock' }]).length > 0;
      useEffect(() => {
        if (shown) mounts.count++;
      }, []);
      return shown ? createElement('span', null, 'horloge') : null;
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

describe('glisser-déposer', () => {
  it('sort un élément du registre et l’y renvoie', async () => {
    const system = createRegionSystem({
      persistence: memoryPersistence(),
      policy: { grants: [], adminRoles: ['admin'] },
    });
    system.propose('app', { regions: { z: {} }, elements: { clock: { parent: null } } });
    await system.setContext({ user: 'u', roles: ['admin'] });
    const view = render(
      <RegionsProvider system={system}>
        <Region id="z" />
        <div data-region-editor-ui="">
          <span data-region-drag="element:clock">source</span>
          <span data-region-drop="registry">registre</span>
        </div>
      </RegionsProvider>,
    );
    const region = () => view.container.querySelector('[data-region-id="z"]')!;
    const drag = (from: Element, to: Element) => {
      fireEvent.pointerDown(from, { clientX: 0, clientY: 0 });
      fireEvent.pointerMove(to, { clientX: 50, clientY: 50 });
      fireEvent.pointerUp(to, { clientX: 50, clientY: 50 });
    };
    expect(region().textContent).toBe('');
    await act(() => system.edit('user'));
    act(() => drag(view.getByText('source'), region()));
    expect(region().textContent).toBe('horloge');
    act(() => drag(region().querySelector('[data-element-id]')!, view.getByText('registre')));
    expect(region().textContent).toBe('');
  });
});
