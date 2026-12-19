/* eslint-disable testing-library/no-container, testing-library/no-node-access --
   le contrat vérifié est l’arbre de régions (data-region-id), pas du texte accessible. */
import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createRegionSystem } from './system.js';
import { memoryPersistence } from './ports.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { Region, RegionItem } from './react/declare.js';

describe('région déclarée sur place', () => {
  it('s’affiche sur place sans parent, puis chez son parent une fois rangée, jamais deux fois', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('shell', { regions: { page: {}, 'page.zone': { parent: 'page' } } });
    await system.setContext({ user: 'u1' });
    const { container } = render(
      <RegionsProvider system={system} elementSlot={null}>
        <section data-testid="origin">
          <Region id="widget" settings={{ size: { width: 'auto', height: 'auto' } }}>
            <b>contenu</b>
          </Region>
        </section>
        <Region id="page" />
      </RegionsProvider>,
    );
    const where = () =>
      Array.from(container.querySelectorAll<HTMLElement>('[data-region-id="widget"]')).map(
        (n) => n.parentElement?.dataset.regionId ?? n.parentElement?.dataset.testid,
      );
    expect(where()).toEqual(['origin']);
    await act(async () => {
      system.propose('ui', { regions: { widget: { parent: 'page.zone' } } }, 5);
    });
    expect(where()).toEqual(['page.zone']);
  });
});

describe('enfants d’une région déclarée', () => {
  it('des enfants fixes mêlés à un tableau (.map) restent des enfants de la région', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u1' });
    const { container } = render(
      <RegionsProvider system={system} elementSlot={null}>
        <Region id="liste">
          <RegionItem id="liste.titre">titre</RegionItem>
          {['a', 'b'].map((n) => (
            <RegionItem key={n} id={`liste.${n}`}>
              {n}
            </RegionItem>
          ))}
        </Region>
      </RegionsProvider>,
    );
    await waitFor(() => expect(container.querySelector('[data-region-id="liste"]')).not.toBeNull());
    const ids = Array.from(container.querySelectorAll('[data-region-id="liste"] > [data-element-id]')).map((n) =>
      n.getAttribute('data-element-id'),
    );
    expect(ids).toEqual(['liste.titre', 'liste.a', 'liste.b']);
  });
});
