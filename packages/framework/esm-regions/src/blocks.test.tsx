/* eslint-disable jest-dom/prefer-in-document, jest-dom/prefer-to-have-style */
/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, testing-library/prefer-screen-queries */
import React, { useEffect } from 'react';
import { act, cleanup, render } from '@testing-library/react';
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

// carte (bloc) > { corps (bloc) > { texte, bouton }, pied } ; ailleurs : page
const CARD = {
  regions: {
    page: {},
    carte: { parent: 'page', rules: { block: true } },
    'carte.corps': { parent: 'carte', order: 10, rules: { block: true } },
    'carte.pied': { parent: 'carte', order: 20 },
    'carte.libre': { parent: 'carte', order: 30 },
  },
  elements: { texte: { parent: 'carte.corps', order: 10 }, bouton: { parent: 'carte.pied', order: 10 } },
};

const build = async (proposal: object = CARD) => {
  const system = createRegionSystem({ persistence: memoryPersistence() });
  system.propose('app', proposal);
  system.setElements([{ id: 'texte' }, { id: 'bouton' }]);
  await system.setContext({ user: 'u' });
  await system.edit('user');
  return system;
};
const move = (system: Awaited<ReturnType<typeof build>>, kind: 'region' | 'element', id: string, parent: string | null) =>
  system.execute({ type: 'move', kind, id, parent });

describe('régions en bloc', () => {
  it('le contenu se réorganise dedans mais ne sort pas, à toute profondeur', async () => {
    const system = await build();
    expect(move(system, 'element', 'bouton', 'carte.libre')).toEqual({ ok: true });
    expect(move(system, 'element', 'bouton', 'page')).toEqual({ ok: false, error: 'BLOCKED' });
    expect(move(system, 'element', 'bouton', null)).toEqual({ ok: false, error: 'BLOCKED' });
    expect(move(system, 'region', 'carte.pied', 'page')).toEqual({ ok: false, error: 'BLOCKED' });
  });

  it('chaque région applique sa propre règle : un bloc interne retient SES enfants seulement', async () => {
    const system = await build();
    // `texte` est dans `carte.corps` (bloc) : il ne peut même pas rejoindre le pied de la carte.
    expect(move(system, 'element', 'texte', 'carte.pied')).toEqual({ ok: false, error: 'BLOCKED' });
    // `bouton` (pied, non bloc) peut aller dans le corps : l'entrée n'est pas régie par le bloc d'accueil.
    expect(move(system, 'element', 'bouton', 'carte.corps')).toEqual({ ok: true });
    // Le pied, simple conteneur, bouge à l'intérieur de la carte avec tout son contenu.
    expect(move(system, 'region', 'carte.libre', 'carte.corps')).toEqual({ ok: true });
  });

  it('un bloc se déplace entier, avec tout ce qu’il contient', async () => {
    const system = await build({ ...CARD, regions: { ...CARD.regions, autre: {} } });
    expect(move(system, 'region', 'carte', 'autre')).toEqual({ ok: true });
    const tree = system.resolve({ includeHidden: true });
    const ids = (id: string) => tree.index.get(`region:${id}`)!.children.map((c) => c.id);
    expect(ids('autre')).toEqual(['carte']);
    expect(ids('carte.corps')).toEqual(['texte']);
    expect(ids('carte.pied')).toEqual(['bouton']);
  });

  it('une région gelée refuse tout changement de structure mais accepte les réglages', async () => {
    const system = await build({
      regions: { ...CARD.regions, 'carte.pied': { parent: 'carte', rules: { lock: true } } },
      elements: CARD.elements,
    });
    expect(move(system, 'element', 'bouton', 'carte.libre')).toEqual({ ok: false, error: 'LOCKED' });
    expect(move(system, 'element', 'texte', 'carte.pied')).toEqual({ ok: false, error: 'LOCKED' });
    expect(system.execute({ type: 'create', id: 'x', parent: 'carte.pied' })).toEqual({ ok: false, error: 'LOCKED' });
    expect(system.execute({ type: 'set', kind: 'element', id: 'bouton', patch: { appearance: { color: 'red' } } })).toEqual({ ok: true });
    expect(move(system, 'region', 'carte.pied', 'carte.libre')).toEqual({ ok: true });
  });

  it('une règle ferme d’une app ne se désactive pas depuis l’interface', async () => {
    const system = await build();
    const off = { type: 'set', kind: 'region', id: 'carte', patch: { rules: { block: false } } } as const;
    expect(system.execute(off)).toEqual({ ok: false, error: 'PROTECTED' });
    // Même une couche déjà enregistrée ne l'emporte pas.
    const stored = createRegionSystem({ persistence: memoryPersistence() });
    stored.propose('app', CARD);
    expect(stored.document().regions.carte.rules?.block).toBe(true);
  });
});

describe('masquer garde l’état', () => {
  it('le contenu masqué reste monté avec son état et ses enfants, puis revient intact', async () => {
    const mounted = vi.fn();
    const Counter = () => {
      useEffect(() => void mounted(), []);
      const [n, setN] = React.useState(0);
      return <button onClick={() => setN(n + 1)}>n={n}</button>;
    };
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u' });
    const view = render(
      <RegionsProvider system={system} elementSlot={null}>
        <Region id="bloc">
          <Region id="interne">
            <Counter />
          </Region>
        </Region>
      </RegionsProvider>,
    );
    const button = view.getByText('n=0');
    act(() => button.click());
    expect(view.getByText('n=1')).toBeTruthy();

    await act(async () => void system.propose('ui', { regions: { bloc: { visibility: { hidden: true } } } }, 5));
    const bloc = view.container.querySelector('[data-region-id="bloc"]') as HTMLElement;
    expect(bloc.style.display).toBe('none');
    expect(view.container.querySelector('[data-region-id="interne"]')).not.toBeNull();

    await act(async () => void system.propose('ui', { regions: { bloc: { visibility: { hidden: false } } } }, 5));
    expect((view.container.querySelector('[data-region-id="bloc"]') as HTMLElement).style.display).not.toBe('none');
    expect(view.getByText('n=1')).toBe(button);
    expect(mounted).toHaveBeenCalledTimes(1);
  });
});
