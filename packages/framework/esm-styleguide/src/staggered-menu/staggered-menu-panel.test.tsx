import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AssignedExtension } from '@egen-civitas/esm-extensions';
import { ExtensionSlot, useAssignedExtensions } from '@egen-civitas/esm-react-utils';
import { StaggeredMenuPanel } from './staggered-menu-panel.component';

// L'animation GSAP n'est pas l'objet de ces tests : on la remplace par une doublure inerte (fonctions
// simples, pas des vi.fn, car `mockReset` vide les implémentations avant chaque test).
vi.mock('gsap', () => {
  const timeline: any = {
    fromTo: () => timeline,
    to: () => timeline,
    eventCallback: () => timeline,
    play: () => timeline,
    kill: () => {},
  };
  return {
    gsap: {
      context: (fn: () => void) => {
        fn();
        return { revert: () => {} };
      },
      set: () => {},
      timeline: () => timeline,
      to: () => ({ kill: () => {} }),
    },
  };
});

const mounted = vi.hoisted(() => ({ apps: [] as string[] }));
vi.mock('single-spa', () => ({ getMountedApps: () => mounted.apps }));

function extension(name: string, moduleName: string, meta: Record<string, unknown>): AssignedExtension {
  return { id: name, name, moduleName, meta, config: null };
}

let slots: Record<string, AssignedExtension[]> = {};
let lastState: unknown;

beforeEach(() => {
  mounted.apps = ['@egen/esm-annuaire-app-page-0'];
  slots = {
    'staggered-menu-slot': [
      extension('annuaire-raccourcis', '@egen/esm-annuaire-app', { title: 'Raccourcis', order: 2 }),
      extension('annuaire-recherche', '@egen/esm-annuaire-app', { title: 'Recherche', area: 'top', showTitle: true }),
      extension('sites-resume', '@egen/esm-sites-app', { title: 'Sites' }),
      extension('news-pied', '@egen/esm-news-app', { title: 'News', global: true, area: 'bottom' }),
      extension('invalide', '@egen/esm-annuaire-app', { global: true }),
    ],
    'autre-slot': [extension('autre', '@egen/esm-sites-app', { title: 'Autre', global: true })],
  };
  vi.mocked(useAssignedExtensions).mockImplementation((slot: string) => slots[slot] ?? []);
  vi.mocked(ExtensionSlot).mockImplementation((({ name, select, state }: any) => {
    lastState = state;
    return (
      <div data-testid={`slot-${name}`}>
        {(select ? select(slots[name] ?? []) : (slots[name] ?? [])).map((e: AssignedExtension) => (
          <span key={e.name}>{`content:${e.name}`}</span>
        ))}
      </div>
    );
  }) as any);
});

afterEach(cleanup);

/** Une entrée = un slot monté ; on identifie son contenu par le texte rendu dedans. */
const slotContents = (slot: string) =>
  screen.queryAllByTestId(`slot-${slot}`).map((el) => el.textContent);

describe('StaggeredMenuPanel — extensions', () => {
  it("n'affiche que les extensions de l'app montée et les globales, rangées par zone et par ordre", () => {
    render(<StaggeredMenuPanel isOpen items={[{ label: 'A', ariaLabel: 'A', link: '#' }]} />);
    expect(slotContents('staggered-menu-slot')).toEqual([
      'content:annuaire-recherche',
      'content:annuaire-raccourcis',
      'content:news-pied',
    ]);
  });

  it('place chaque zone au bon endroit du panneau (haut, après les liens, bas)', () => {
    const { container } = render(
      <StaggeredMenuPanel
        isOpen
        items={[{ label: 'A', ariaLabel: 'A', link: '#' }]}
        socialItems={[{ label: 'GitHub', link: '#' }]}
      />,
    );
    const inner = container.querySelector('.sm-panel-inner') as HTMLElement;
    const kinds = Array.from(inner.children).map((el) =>
      el.classList.contains('sm-ext-area') ? `area:${(el as HTMLElement).dataset.area}` : el.className,
    );
    expect(kinds).toEqual(['area:top', 'sm-panel-list', 'area:content', 'sm-socials', 'area:bottom']);
  });

  it("n'affiche pas d'entrée quand l'app n'est plus montée, sauf globale", () => {
    mounted.apps = [];
    render(<StaggeredMenuPanel isOpen />);
    expect(slotContents('staggered-menu-slot')).toEqual(['content:news-pied']);
  });

  it("ne charge le contenu des extensions qu'à la première ouverture, puis le garde monté", () => {
    const { rerender } = render(<StaggeredMenuPanel isOpen={false} />);
    expect(screen.queryByText('content:annuaire-raccourcis')).toBeNull();

    rerender(<StaggeredMenuPanel isOpen />);
    expect(screen.getByText('content:annuaire-raccourcis')).toBeTruthy();

    rerender(<StaggeredMenuPanel isOpen={false} />);
    expect(screen.getByText('content:annuaire-raccourcis')).toBeTruthy();
  });

  it('chaque entrée ne rend que sa propre extension (select par nom)', () => {
    render(<StaggeredMenuPanel isOpen />);
    const slot = screen.getByText('content:annuaire-raccourcis').closest('[data-testid]') as HTMLElement;
    expect(within(slot).getByText('content:annuaire-raccourcis')).toBeTruthy();
    expect(within(slot).queryByText('content:annuaire-recherche')).toBeNull();
  });

  it("ne rend aucun habillage : ni section, ni titre — l'app fournit tout", () => {
    const { container } = render(<StaggeredMenuPanel isOpen />);
    expect(container.querySelector('.sm-ext')).toBeNull();
    expect(container.querySelector('.sm-ext-title')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('respecte maxExtensions en écartant les moins prioritaires', () => {
    slots['staggered-menu-slot'] = [
      extension('a', 'm', { title: 'a', global: true, order: 1, priority: 1 }),
      extension('b', 'm', { title: 'b', global: true, order: 2, priority: 9 }),
      extension('c', 'm', { title: 'c', global: true, order: 3, priority: 5 }),
    ];
    const { container } = render(<StaggeredMenuPanel isOpen maxExtensions={2} />);
    expect(container.querySelectorAll('[data-testid="slot-staggered-menu-slot"]')).toHaveLength(2);
    expect(slotContents('staggered-menu-slot')).toEqual(['content:b', 'content:c']);
  });

  it('un autre slot isole le panneau ; false désactive les extensions', () => {
    render(<StaggeredMenuPanel isOpen extensionSlot="autre-slot" />);
    expect(slotContents('autre-slot')).toEqual(['content:autre']);
    expect(slotContents('staggered-menu-slot')).toEqual([]);

    cleanup();
    render(<StaggeredMenuPanel isOpen extensionSlot={false} />);
    expect(slotContents('autre-slot')).toEqual([]);
    expect(slotContents('staggered-menu-slot')).toEqual([]);
  });

  it("transmet aux extensions l'état du panneau, dont closeMenu", () => {
    const onClose = vi.fn();
    render(<StaggeredMenuPanel isOpen position="left" onClose={onClose} />);
    const state = lastState as { closeMenu: () => void; position: string; isOpen: boolean };
    expect(state).toMatchObject({ position: 'left', isOpen: true });
    state.closeMenu();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("rend le panneau inerte tant qu'il est fermé", () => {
    const { container, rerender } = render(<StaggeredMenuPanel isOpen={false} />);
    const panel = container.querySelector('aside') as HTMLElement;
    expect(panel.hasAttribute('inert')).toBe(true);
    rerender(<StaggeredMenuPanel isOpen />);
    expect(panel.hasAttribute('inert')).toBe(false);
  });
});

describe('StaggeredMenuPanel — closeOnClickAway', () => {
  it('ferme au clic hors du panneau', () => {
    const onClose = vi.fn();
    render(<StaggeredMenuPanel isOpen onClose={onClose} />);
    act(() => {
      fireEvent.mouseDown(document.body);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ne ferme pas au clic dans un menu ou une boîte de dialogue ouverts par un composant d'app", () => {
    const onClose = vi.fn();
    render(
      <>
        <StaggeredMenuPanel isOpen onClose={onClose} />
        <div role="listbox" data-testid="portal-listbox">
          <button type="button">option</button>
        </div>
        <div data-staggered-menu-keep-open data-testid="keep">
          <span>x</span>
        </div>
      </>,
    );
    act(() => {
      fireEvent.mouseDown(screen.getByText('option'));
      fireEvent.mouseDown(screen.getByText('x'));
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('StaggeredMenuPanel — bouton de fermeture', () => {
  it('ferme le panneau au clic sur le bouton', () => {
    const onClose = vi.fn();
    render(<StaggeredMenuPanel isOpen onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer le menu' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('se place dans le cadre du panneau, du côté de son ouverture', () => {
    const { container, rerender } = render(<StaggeredMenuPanel isOpen onClose={() => {}} position="right" />);
    expect(container.querySelector('.sm-close-frame')?.parentElement?.getAttribute('data-position')).toBe('right');
    expect(container.querySelector('style')?.textContent).toMatch(/\.sm-close-frame \{[^}]*right: 0;/);
    expect(container.querySelector('style')?.textContent).toMatch(/\.sm-close-btn \{[^}]*right: 0\.75rem;/);

    rerender(<StaggeredMenuPanel isOpen onClose={() => {}} position="left" />);
    expect(container.querySelector('style')?.textContent).toMatch(/\.sm-close-frame \{[^}]*left: 0;/);
    expect(container.querySelector('style')?.textContent).toMatch(/\.sm-close-btn \{[^}]*left: 0\.75rem;/);
  });

  it("suit l'état ouvert/fermé (masqué quand le panneau est fermé)", () => {
    const { container, rerender } = render(<StaggeredMenuPanel isOpen={false} onClose={() => {}} />);
    expect(container.querySelector('.sm-close-frame')?.getAttribute('data-open')).toBe('false');
    rerender(<StaggeredMenuPanel isOpen onClose={() => {}} />);
    expect(container.querySelector('.sm-close-frame')?.getAttribute('data-open')).toBe('true');
  });

  it('accepte un nom accessible, et se désactive (showCloseButton=false) ou manque sans onClose', () => {
    const { container, rerender } = render(<StaggeredMenuPanel isOpen onClose={() => {}} closeButtonLabel="Close" />);
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();

    rerender(<StaggeredMenuPanel isOpen onClose={() => {}} showCloseButton={false} />);
    expect(container.querySelector('.sm-close-btn')).toBeNull();

    rerender(<StaggeredMenuPanel isOpen />);
    expect(container.querySelector('.sm-close-btn')).toBeNull();
  });
});
