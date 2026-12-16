/* eslint-disable jest-dom/prefer-to-have-attribute, testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, testing-library/prefer-screen-queries */
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { registerComposition } from '@egen-civitas/esm-extensions';
import { afterEach, describe, expect, it } from 'vitest';
import { memoryPersistence } from './ports.js';
import { Region } from './react/declare.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { createRegionSystem } from './system.js';

afterEach(cleanup);

const deep = (depth: number) => ({
  regions: Object.fromEntries(
    Array.from({ length: depth }, (_, i) => [`n${i}`, i === 0 ? {} : { parent: `n${i - 1}`, order: 10 }]),
  ),
});

describe('contributions de sous-arborescences', () => {
  it('une app enrichit l’arbre global à toute profondeur, et le retire en se retirant', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u' });
    const view = render(
      <RegionsProvider system={system} elementSlot={null}>
        <Region id="n0" />
      </RegionsProvider>,
    );
    expect(view.container.querySelector('[data-region-id="n0"]')).toBeNull();

    let remove = () => {};
    act(() => {
      remove = registerComposition('app-a', deep(40));
    });
    expect(view.container.querySelectorAll('[data-region-id]').length).toBe(40);
    expect(view.container.querySelector('[data-region-id="n39"]')!.closest('[data-region-id="n0"]')).not.toBeNull();

    act(() => remove());
    expect(view.container.querySelector('[data-region-id="n0"]')).toBeNull();
  });

  it('deux apps composent le même arbre : l’une y ajoute des régions sous celles de l’autre', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u' });
    registerComposition('app-b', { regions: { page: {}, 'page.haut': { parent: 'page', order: 10 } } });
    registerComposition('app-c', { regions: { 'page.haut.outils': { parent: 'page.haut' } } });
    const view = render(
      <RegionsProvider system={system} elementSlot={null}>
        <Region id="page" />
      </RegionsProvider>,
    );
    const outils = view.container.querySelector('[data-region-id="page.haut.outils"]');
    expect(outils!.parentElement!.getAttribute('data-region-id')).toBe('page.haut');
  });

  it('une disposition par défaut (rang négatif) cède devant toute autre proposition, quel que soit le nom', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u' });
    // Nom alphabétiquement APRÈS l'app : sans rang, il l'emporterait.
    registerComposition('z-defaut', { regions: { page: { layout: { direction: 'column' } } } }, -10);
    registerComposition('a-app', { regions: { page: { layout: { direction: 'row' } } } });
    render(
      <RegionsProvider system={system} elementSlot={null}>
        <Region id="page" />
      </RegionsProvider>,
    );
    expect(system.document().regions.page.layout?.direction).toBe('row');
  });
});
