/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, testing-library/no-unnecessary-act, testing-library/prefer-screen-queries, jest-dom/prefer-to-have-attribute, jest-dom/prefer-to-have-text-content */
import React from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dropCommands, edgeZone } from './editor.js';
import { setEditMode } from './edit-mode.js';
import { memoryPersistence } from './ports.js';
import { RegionGroup } from './react/Region.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

afterEach(() => {
  cleanup();
  setEditMode(false);
  vi.restoreAllMocks();
});

const ROW = { layout: { direction: 'row' as const } };

async function setup(regions: Record<string, object>) {
  const system = createRegionSystem({ persistence: memoryPersistence() });
  system.propose('app', { regions });
  await system.setContext({ user: 'u' });
  const view = render(
    <RegionsProvider system={system} elementSlot={null} newRegionPrefix="bar.">
      <RegionGroup prefix="bar." />
      <button data-region-drag="new" data-region-editor-ui="">
        nouvelle
      </button>
    </RegionsProvider>,
  );
  await act(async () => setEditMode(true));
  const find = (id: string) => view.container.querySelector<HTMLElement>(`[data-region-id="${id}"]`)!;
  const place = (id: string, x: number, y: number, width: number, height: number) =>
    vi.spyOn(find(id), 'getBoundingClientRect').mockReturnValue(new DOMRect(x, y, width, height));
  const drag = (from: Element, to: Element, x: number, y: number) =>
    act(async () => {
      document.elementFromPoint = () => to;
      fireEvent.pointerDown(from, { button: 0, clientX: 0, clientY: 0 });
      fireEvent.pointerMove(from, { clientX: x, clientY: y });
      fireEvent.pointerUp(from, { button: 0, clientX: x, clientY: y });
    });
  const tree = () => system.resolve({ includeHidden: true });
  return { system, view, find, place, drag, tree };
}

describe('glisser-déposer libre', () => {
  it('distingue les bords (à côté) du milieu (dedans)', () => {
    const rect = { left: 0, top: 0, width: 100, height: 40 };
    expect(edgeZone(rect, { x: 3, y: 20 }, 'x')).toBe('before');
    expect(edgeZone(rect, { x: 50, y: 20 }, 'x')).toBe('inside');
    expect(edgeZone(rect, { x: 97, y: 20 }, 'x')).toBe('after');
    expect(edgeZone(rect, { x: 50, y: 38 }, 'y')).toBe('after');
  });

  it('crée une région là où on la dépose, en cascade sans limite', async () => {
    const { view, find, place, drag, tree } = await setup({ 'bar.a': ROW });
    place('bar.a', 0, 0, 400, 100);
    const source = view.getByText('nouvelle');
    await drag(source, find('bar.a'), 200, 50);
    let parent = 'bar.a';
    for (let depth = 0; depth < 5; depth++) {
      const [child] = tree().index.get(`region:${parent}`)!.children;
      expect(child.parent).toBe(parent);
      expect(find(child.id).hasAttribute('data-selected')).toBe(true);
      place(child.id, 0, 0, 400, 100);
      parent = child.id;
      await drag(source, find(parent), 200, 50);
    }
  });

  it('déplace une région existante dans une autre, ou à côté, jamais dans elle-même', async () => {
    const { find, place, drag, tree } = await setup({ 'bar.a': ROW, 'bar.b': { ...ROW, order: 20 } });
    place('bar.a', 0, 0, 400, 100);
    place('bar.b', 0, 100, 400, 100);
    await drag(find('bar.b'), find('bar.a'), 200, 50);
    expect(tree().index.get('region:bar.b')!.parent).toBe('bar.a');

    place('bar.b', 10, 10, 100, 80);
    await drag(find('bar.a'), find('bar.b'), 50, 50);
    expect(tree().index.get('region:bar.a')!.parent).toBeNull();

    await drag(find('bar.b'), find('bar.a'), 200, 2);
    expect(tree().roots.map((node) => node.id)).toEqual(['bar.b', 'bar.a']);
  });

  it('pose aux coordonnées du pointeur dans une région à placement libre', async () => {
    const { view, find, place, drag, tree } = await setup({ 'bar.a': { layout: { mode: 'free' } } });
    place('bar.a', 100, 0, 400, 300);
    await drag(view.getByText('nouvelle'), find('bar.a'), 220, 90);
    const [child] = tree().index.get('region:bar.a')!.children;
    expect(child.settings.position).toEqual({ x: '120px', y: '90px' });
  });

  it('crée puis remplit quand on dépose un élément sur « nouvelle région »', () => {
    const commands = dropCommands({ kind: 'element', id: 'clock' }, { to: 'new', parent: null }, 'bar.');
    expect(commands.map((command) => command.type)).toEqual(['create', 'move', 'move']);
  });
});
