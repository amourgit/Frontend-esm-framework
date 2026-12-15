/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, testing-library/no-unnecessary-act, testing-library/prefer-screen-queries, jest-dom/prefer-to-have-attribute, jest-dom/prefer-to-have-text-content */
import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setEditMode } from './edit-mode.js';
import { memoryPersistence } from './ports.js';
import { RegionGroup } from './react/Region.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

type Frames = Keyframe[];
let played: Array<{ element: Element; frames: Frames }>;

beforeEach(() => {
  played = [];
  Element.prototype.animate = vi.fn(function (this: Element, frames: Frames) {
    played.push({ element: this, frames });
    return { id: '', cancel: () => {}, finished: Promise.resolve(), onfinish: null, oncancel: null };
  }) as unknown as Element['animate'];
});
afterEach(() => {
  cleanup();
  setEditMode(false);
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

async function setup() {
  const system = createRegionSystem({ persistence: memoryPersistence() });
  system.propose('app', { regions: { 'bar.a': {}, 'bar.b': { order: 20 } } });
  await system.setContext({ user: 'u' });
  const view = render(
    <RegionsProvider system={system} elementSlot={null} newRegionPrefix="bar.">
      <RegionGroup prefix="bar." />
    </RegionsProvider>,
  );
  await act(async () => setEditMode(true));
  const find = (id: string) => view.container.querySelector<HTMLElement>(`[data-region-id="${id}"]`)!;
  const of = (id: string) => played.filter((p) => p.element === find(id)).map((p) => p.frames[0]);
  return { system, find, of };
}

const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', target: Element, x: number, y: number) =>
  act(async () => void fireEvent[type](target, { button: 0, clientX: x, clientY: y }));

describe('animations communes à toutes les régions', () => {
  it('fait apparaître une région créée et illumine celle qui la reçoit', async () => {
    const { system, find, of } = await setup();
    act(() => void system.execute({ type: 'create', id: 'bar.new', parent: 'bar.a' }));
    expect(of('bar.new')).toEqual([{ opacity: 0, scale: '0.85' }]);
    expect(of('bar.a').some((frame) => 'boxShadow' in frame)).toBe(true);
    expect(find('bar.new')).not.toBeNull();
  });

  it('fait glisser une région de son ancienne place vers la nouvelle', async () => {
    const { system, find, of } = await setup();
    const rect = (y: number) => new DOMRect(0, y, 100, 40);
    const a = vi.spyOn(find('bar.a'), 'getBoundingClientRect').mockReturnValue(rect(0));
    a.mockReturnValueOnce(rect(0)).mockReturnValue(rect(40));
    act(() => void system.execute({ type: 'move', kind: 'region', id: 'bar.a', parent: null, index: 1 }));
    expect(of('bar.a')).toContainEqual({ translate: '0px -40px' });
  });

  it('suit la souris avec un fantôme, nomme la destination et nettoie après le dépôt', async () => {
    const { find } = await setup();
    const [a, b] = [find('bar.a'), find('bar.b')];
    vi.spyOn(a, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 100));
    document.elementFromPoint = () => a;
    await pointer('pointerDown', b, 0, 100);
    await pointer('pointerMove', b, 200, 50);
    const ghost = document.querySelector<HTMLElement>('[data-region-ghost]')!;
    expect(ghost.textContent).toContain('Dans « bar.a »');
    expect(ghost.querySelector('[data-region-id]')).toBeNull();
    expect(document.querySelector('[data-region-insert=box]')).not.toBeNull();
    expect(b.hasAttribute('data-region-source')).toBe(true);

    await pointer('pointerUp', b, 200, 50);
    expect(document.querySelector('[data-region-ghost]')).toBeNull();
    expect(document.querySelector('[data-region-insert]')).toBeNull();
    expect(find('bar.a').contains(find('bar.b'))).toBe(true);
  });

  it('n’anime rien si l’utilisateur demande moins de mouvement', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const { system } = await setup();
    act(() => void system.execute({ type: 'create', id: 'bar.new', parent: 'bar.a' }));
    expect(played).toEqual([]);
  });
});
