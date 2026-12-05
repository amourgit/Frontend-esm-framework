import React, { useContext } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type AssignedExtension } from '@egen-civitas/esm-extensions';
import { ComponentContext, ExtensionSlot, useAssignedExtensions } from '@egen-civitas/esm-react-utils';
import { LeftRail, RightRail } from './tool-window-rail.component';
import { ToolWindowZone } from './tool-window-zone.component';
import {
  clampZoneSize,
  closeToolWindow,
  openToolWindow,
  DEFAULT_ZONE_SIZES,
  resetZoneSize,
  setZoneSize,
  toggleToolWindow,
  WORKBENCH_STORAGE_KEY,
  workbenchStore,
} from './workbench.store';
import { formatToolWindowBadge, setToolWindowBadge, workbenchBadgeStore } from './workbench-badges';

const mounted = vi.hoisted(() => ({ apps: [] as string[] }));
vi.mock('single-spa', () => ({ getMountedApps: () => mounted.apps }));

function extension(name: string, moduleName: string, meta: Record<string, unknown>): AssignedExtension {
  return { id: name, name, moduleName, meta, config: null };
}

let slots: Record<string, AssignedExtension[]> = {};

beforeEach(() => {
  mounted.apps = ['@egen/esm-annuaire-app-page-0'];
  slots = {
    'shell-rail-left-slot': [
      extension('annuaire-tree', '@egen/esm-annuaire-app', { title: 'Annuaire', icon: 'Users', order: 2 }),
      extension('annuaire-search', '@egen/esm-annuaire-app', { title: 'Recherche', icon: 'Search', order: 1 }),
      extension('sites-tree', '@egen/esm-sites-app', { title: 'Sites', icon: 'MapPin' }),
      extension('broken', '@egen/esm-annuaire-app', { icon: 'Users' }),
    ],
    'shell-rail-bottom-slot': [
      extension('terminal', '@egen/esm-annuaire-app', { title: 'Terminal', icon: 'Terminal' }),
    ],
    'shell-rail-right-slot': [extension('notifications', '@egen/esm-notifications-app', { title: 'Notifications' })],
  };
  vi.mocked(useAssignedExtensions).mockImplementation((slot: string) => slots[slot] ?? []);
  vi.mocked(ExtensionSlot).mockImplementation((({ name, select }: any) => (
    <div data-testid={`slot-${name}`}>
      {(select ? select(slots[name] ?? []) : (slots[name] ?? [])).map((e: AssignedExtension) => (
        <span key={e.name}>{`content:${e.name}`}</span>
      ))}
    </div>
  )) as any);
  workbenchBadgeStore.setState({}, true);
  window.localStorage.clear();
  document.documentElement.removeAttribute('style');
  workbenchStore.setState(
    {
      sizes: { ...DEFAULT_ZONE_SIZES },
      active: { left: null, right: null, bottom: null },
      compartments: { left: [], right: [] },
      heights: {},
    },
    true,
  );
});

describe('store du plan de travail', () => {
  it("ouvre puis referme une fenêtre d'outils au second clic", () => {
    toggleToolWindow('left', 'annuaire-tree');
    expect(workbenchStore.getState().active.left).toBe('annuaire-tree');
    toggleToolWindow('left', 'annuaire-tree');
    expect(workbenchStore.getState().active.left).toBeNull();
  });

  it("remplace la fenêtre active d'une zone sans toucher aux autres", () => {
    toggleToolWindow('left', 'a');
    toggleToolWindow('right', 'n');
    toggleToolWindow('left', 'b');
    expect(workbenchStore.getState().active).toEqual({ left: 'b', right: 'n', bottom: null });
  });

  it('openToolWindow ouvre sans jamais refermer', () => {
    openToolWindow('left', 'annuaire-tree');
    openToolWindow('left', 'annuaire-tree');
    expect(workbenchStore.getState().active.left).toBe('annuaire-tree');
  });

  it('closeToolWindow replie la zone', () => {
    toggleToolWindow('bottom', 'terminal');
    closeToolWindow('bottom');
    expect(workbenchStore.getState().active.bottom).toBeNull();
  });

  it('borne la taille des zones et plafonne à une part de la fenêtre', () => {
    expect(clampZoneSize('left', 10, { width: 1920, height: 1080 })).toBe(200);
    expect(clampZoneSize('left', 5000, { width: 1920, height: 1080 })).toBe(640);
    expect(clampZoneSize('left', 5000, { width: 800, height: 600 })).toBe(400); // 50 % de 800
    expect(clampZoneSize('bottom', 5000, { width: 1920, height: 600 })).toBe(420); // 70 % de 600
    expect(clampZoneSize('right', Number.NaN)).toBe(DEFAULT_ZONE_SIZES.right);
  });

  it('setZoneSize / resetZoneSize modifient la taille bornée', () => {
    setZoneSize('right', 400);
    expect(workbenchStore.getState().sizes.right).toBe(400);
    resetZoneSize('right');
    expect(workbenchStore.getState().sizes.right).toBe(DEFAULT_ZONE_SIZES.right);
  });

  it('mémorise la disposition dans le navigateur', () => {
    setZoneSize('left', 333);
    toggleToolWindow('left', 'annuaire-tree');
    const saved = JSON.parse(window.localStorage.getItem(WORKBENCH_STORAGE_KEY) ?? '{}');
    expect(saved.sizes.left).toBe(333);
    expect(saved.active.left).toBe('annuaire-tree');
  });
});

describe('rails', () => {
  it('rail droit : une option de la zone basse (meta.rail = right) vit en bas du rail droit, pas du gauche', () => {
    slots['shell-rail-bottom-slot'].push(
      extension('flash', '@egen/esm-annuaire-app', { title: 'Flash info', icon: 'Megaphone', rail: 'right' }),
    );
    const { unmount } = render(<RightRail />);
    const bottomRight = within(screen.getByRole('group', { name: 'Panneau inférieur' }));
    expect(bottomRight.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Flash info']);
    unmount();
    render(<LeftRail />);
    const bottomLeft = within(screen.getByRole('group', { name: 'Panneau inférieur' }));
    expect(bottomLeft.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Terminal']);
  });

  it("rail gauche : seulement les fenêtres de l'app active, triées, meta invalide ignorée", () => {
    render(<LeftRail />);
    const side = within(screen.getByRole('group', { name: 'Panneau latéral' }));
    expect(side.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Recherche', 'Annuaire']);
    const bottom = within(screen.getByRole('group', { name: 'Panneau inférieur' }));
    expect(bottom.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Terminal']);
  });

  it("rail gauche : le contenu change avec l'app active", () => {
    mounted.apps = ['@egen/esm-sites-app-page-0'];
    render(<LeftRail />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Sites']);
  });

  it("rail gauche : une fenêtre `global` reste affichée quelle que soit l'app active", () => {
    slots['shell-rail-left-slot'].push(
      extension('annuaire-global', '@egen/esm-annuaire-app', { title: 'Annuaire global', icon: 'Users', global: true }),
    );
    mounted.apps = ['@egen/esm-sites-app-page-0'];
    const view = render(<LeftRail />);
    // Sans `order`, l'ordre est celui du slot : l'option globale vient après `sites-tree`.
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Sites',
      'Annuaire global',
    ]);
    mounted.apps = [];
    view.unmount();
    render(<LeftRail />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Annuaire global']);
  });

  it("rail droit : global, indépendant de l'app active", () => {
    mounted.apps = [];
    render(<RightRail />);
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('un clic ouvre la zone (aria-pressed) et un second clic la referme', () => {
    render(<LeftRail />);
    const button = screen.getByRole('button', { name: 'Annuaire' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(workbenchStore.getState().active.left).toBe('annuaire-tree');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  it('un bouton du groupe bas charge la zone basse, pas la zone gauche', () => {
    render(<LeftRail />);
    fireEvent.click(screen.getByRole('button', { name: 'Terminal' }));
    expect(workbenchStore.getState().active).toEqual({ left: null, right: null, bottom: 'terminal' });
  });

  it("affiche l'initiale du titre quand l'icône est inconnue ou absente", () => {
    render(<RightRail />);
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveTextContent('N');
  });
});

describe('zones', () => {
  it("replie la zone (taille 0, masquée) tant qu'aucune fenêtre n'est active", () => {
    render(<ToolWindowZone anchor="left" />);
    expect(screen.getByTestId('workbench-zone-left')).not.toBeVisible();
    expect(document.documentElement.style.getPropertyValue('--egen-zone-left-width')).toBe('0px');
  });

  it('affiche seulement la fenêtre active, publie la taille et propose la fermeture', () => {
    workbenchStore.setState({ active: { left: 'annuaire-tree', right: null, bottom: null } });
    render(<ToolWindowZone anchor="left" />);
    expect(screen.getByRole('heading', { name: 'Annuaire' })).toBeInTheDocument();
    expect(screen.getByText('content:annuaire-tree')).toBeInTheDocument();
    expect(screen.getByTestId('workbench-zone-left').querySelector('header [data-tool-window-header]')).not.toBeNull();
    expect(screen.queryByText('content:annuaire-search')).not.toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue('--egen-zone-left-width')).toBe(
      `${DEFAULT_ZONE_SIZES.left}px`,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Fermer Annuaire' }));
    expect(workbenchStore.getState().active.left).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--egen-zone-left-width')).toBe('0px');
  });

  it("se replie seule quand la fenêtre active n'appartient plus à l'app montée", () => {
    workbenchStore.setState({ active: { left: 'sites-tree', right: null, bottom: null } });
    render(<ToolWindowZone anchor="left" />);
    expect(screen.getByTestId('workbench-zone-left')).not.toBeVisible();
    expect(document.documentElement.style.getPropertyValue('--egen-zone-left-width')).toBe('0px');
  });

  it('la zone basse publie sa hauteur', () => {
    workbenchStore.setState({ active: { left: null, right: null, bottom: 'terminal' } });
    render(<ToolWindowZone anchor="bottom" />);
    expect(document.documentElement.style.getPropertyValue('--egen-zone-bottom-height')).toBe(
      `${DEFAULT_ZONE_SIZES.bottom}px`,
    );
  });
});

describe('poignée de redimensionnement', () => {
  function openLeftZone() {
    workbenchStore.setState({ active: { left: 'annuaire-tree', right: null, bottom: null } });
    render(
      <div data-testid="cell">
        <ToolWindowZone anchor="left" />
      </div>,
    );
    return screen.getByRole('separator');
  }

  it('est un séparateur accessible avec sa valeur courante', () => {
    const handle = openLeftZone();
    expect(handle).toHaveAttribute('aria-orientation', 'vertical');
    expect(Number(handle.getAttribute('aria-valuenow'))).toBe(DEFAULT_ZONE_SIZES.left);
  });

  it('se redimensionne au clavier (flèches) et revient au défaut au double-clic', () => {
    const handle = openLeftZone();
    fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(workbenchStore.getState().sizes.left).toBe(DEFAULT_ZONE_SIZES.left + 16);
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(workbenchStore.getState().sizes.left).toBe(DEFAULT_ZONE_SIZES.left - 16);
    fireEvent.doubleClick(handle);
    expect(workbenchStore.getState().sizes.left).toBe(DEFAULT_ZONE_SIZES.left);
  });

  it('se redimensionne au glisser depuis le bord fixe de la zone', () => {
    const handle = openLeftZone();
    const cell = screen.getByTestId('cell');
    vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue({ left: 40, right: 320, top: 0, bottom: 600 } as DOMRect);

    fireEvent.pointerDown(handle, { button: 0, clientX: 320, clientY: 100 });
    expect(document.documentElement).toHaveAttribute('data-workbench-resizing', 'left');
    fireEvent.pointerMove(handle, { clientX: 440, clientY: 100 });
    expect(workbenchStore.getState().sizes.left).toBe(400); // 440 - 40
    fireEvent.pointerMove(handle, { clientX: 20, clientY: 100 });
    expect(workbenchStore.getState().sizes.left).toBe(200); // borné au minimum
    fireEvent.pointerUp(handle);
    expect(document.documentElement).not.toHaveAttribute('data-workbench-resizing');

    fireEvent.pointerMove(handle, { clientX: 500, clientY: 100 });
    expect(workbenchStore.getState().sizes.left).toBe(200); // plus de glisser en cours
  });

  it('la frontière suit le pointeur sans saut, même si la poignée est saisie à côté de son centre', () => {
    const handle = openLeftZone();
    vi.spyOn(screen.getByTestId('cell'), 'getBoundingClientRect').mockReturnValue({
      left: 40,
      right: 320,
      top: 0,
      bottom: 600,
    } as DOMRect);

    // Saisie 4px au-delà de la frontière (320) : un mouvement nul ne change pas la taille.
    fireEvent.pointerDown(handle, { button: 0, clientX: 324, clientY: 100 });
    fireEvent.pointerMove(handle, { clientX: 324, clientY: 100 });
    expect(workbenchStore.getState().sizes.left).toBe(DEFAULT_ZONE_SIZES.left);
    // Puis la frontière avance exactement comme le pointeur : +120px.
    fireEvent.pointerMove(handle, { clientX: 444, clientY: 100 });
    expect(workbenchStore.getState().sizes.left).toBe(DEFAULT_ZONE_SIZES.left + 120);
    fireEvent.pointerUp(handle);
  });

  it('zone droite : le glisser vers la gauche agrandit', () => {
    workbenchStore.setState({ active: { left: null, right: 'notifications', bottom: null } });
    render(
      <div data-testid="cell">
        <ToolWindowZone anchor="right" />
      </div>,
    );
    vi.spyOn(screen.getByTestId('cell'), 'getBoundingClientRect').mockReturnValue({
      left: 1500,
      right: 1880,
      top: 0,
      bottom: 600,
    } as DOMRect);
    const handle = screen.getByRole('separator');
    fireEvent.pointerDown(handle, { button: 0, clientX: 1500 });
    fireEvent.pointerMove(handle, { clientX: 1400 });
    expect(workbenchStore.getState().sizes.right).toBe(480); // 1880 - 1400
  });
});

describe('pastilles des boutons de rail', () => {
  it("affiche la pastille publiée pour une fenêtre d'outils et la retire à 0", () => {
    render(<RightRail />);
    expect(screen.queryByTestId('workbench-badge-notifications')).not.toBeInTheDocument();
    act(() => setToolWindowBadge('notifications', 3));
    expect(screen.getByTestId('workbench-badge-notifications')).toHaveTextContent(/^3$/);
    act(() => setToolWindowBadge('notifications', 0));
    expect(screen.queryByTestId('workbench-badge-notifications')).not.toBeInTheDocument();
    expect(workbenchBadgeStore.getState()).toEqual({});
  });

  it('plafonne les grands nombres à 99+', () => {
    expect(formatToolWindowBadge(7)).toBe('7');
    expect(formatToolWindowBadge(100)).toBe('99+');
    expect(formatToolWindowBadge('new')).toBe('new');
  });

  it('ne mémorise jamais les pastilles avec la disposition', () => {
    setToolWindowBadge('notifications', 5);
    expect(window.localStorage.getItem(WORKBENCH_STORAGE_KEY) ?? '').not.toContain('notifications');
  });
});

describe('contexte de composant des zones', () => {
  it("fournit un ComponentContext à l'ExtensionSlot de la zone (sinon useExtensionSlot lève une erreur)", () => {
    let received: { moduleName?: string } | null = null;
    vi.mocked(ExtensionSlot).mockImplementation((() => {
      received = useContext(ComponentContext) as { moduleName?: string } | null;
      return null;
    }) as any);
    workbenchStore.setState({ active: { left: null, right: 'notifications', bottom: null } });
    render(<ToolWindowZone anchor="right" />);
    expect(received?.moduleName).toBeTruthy();
  });
});

describe("poignées d'angle (intersection de trois zones)", () => {
  function openBottomWith(side: 'left' | 'right') {
    workbenchStore.setState({
      active: {
        left: side === 'left' ? 'annuaire-tree' : null,
        right: side === 'right' ? 'notifications' : null,
        bottom: 'terminal',
      },
    });
    render(<ToolWindowZone anchor="bottom" />);
  }
  const corner = (side: string) => document.querySelector(`[data-corner="${side}"]`) as HTMLElement | null;

  it("n'apparaît qu'avec la zone basse ET la zone latérale ouvertes", () => {
    openBottomWith('left');
    expect(corner('left')).not.toBeNull();
    expect(corner('right')).toBeNull();
  });

  it("zone gauche : redimensionne largeur et hauteur d'un même geste", () => {
    openBottomWith('left');
    const handle = corner('left')!;
    fireEvent.pointerDown(handle, { button: 0, clientX: 300, clientY: 500 });
    expect(document.documentElement).toHaveAttribute('data-workbench-resizing', 'corner-left');
    fireEvent.pointerMove(handle, { clientX: 360, clientY: 450 });
    expect(workbenchStore.getState().sizes.left).toBe(DEFAULT_ZONE_SIZES.left + 60);
    expect(workbenchStore.getState().sizes.bottom).toBe(DEFAULT_ZONE_SIZES.bottom + 50);
    fireEvent.pointerUp(handle);
    expect(document.documentElement).not.toHaveAttribute('data-workbench-resizing');
  });

  it('zone droite : glisser vers la gauche agrandit la zone droite', () => {
    openBottomWith('right');
    const handle = corner('right')!;
    fireEvent.pointerDown(handle, { button: 0, clientX: 1500, clientY: 500 });
    fireEvent.pointerMove(handle, { clientX: 1440, clientY: 520 });
    expect(workbenchStore.getState().sizes.right).toBe(DEFAULT_ZONE_SIZES.right + 60);
    expect(workbenchStore.getState().sizes.bottom).toBe(DEFAULT_ZONE_SIZES.bottom - 20);
  });

  it('le double-clic rétablit les deux tailles par défaut', () => {
    openBottomWith('left');
    setZoneSize('left', 500);
    setZoneSize('bottom', 400);
    fireEvent.doubleClick(corner('left')!);
    expect(workbenchStore.getState().sizes.left).toBe(DEFAULT_ZONE_SIZES.left);
    expect(workbenchStore.getState().sizes.bottom).toBe(DEFAULT_ZONE_SIZES.bottom);
  });
});

describe('icône personnalisée de rail (apps distantes)', () => {
  it("affiche iconUrl comme masque, et ignore une URL dangereuse (retour à l'initiale)", () => {
    slots['shell-rail-right-slot'] = [
      extension('remote-ok', '@remote/app', { title: 'Remote', iconUrl: 'https://cdn.example.org/a.svg' }),
      extension('remote-bad', '@remote/app', { title: 'Bad', iconUrl: 'javascript:alert(1)' }),
    ];
    render(<RightRail />);
    // meta invalide (iconUrl dangereuse) : l'entrée n'est pas affichée du tout
    expect(
      screen.getByRole('button', { name: 'Remote' }).querySelector('span[style*="--egen-rail-icon"]'),
    ).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Bad' })).not.toBeInTheDocument();
  });
});

describe('compartiments verticaux des zones latérales', () => {
  beforeEach(() => {
    slots['shell-rail-right-slot'] = [
      extension('notifications', '@egen/esm-notifications-app', { title: 'Notifications' }),
      extension('chat', '@egen/esm-chat-app', {
        title: 'Discussion',
        compartment: { height: 40, minHeight: 20, maxHeight: 70 },
      }),
      extension('agenda', '@egen/esm-agenda-app', { title: 'Agenda', compartment: { height: 30 } }),
      extension('bad', '@egen/esm-agenda-app', { title: 'Bad', compartment: { height: 500 } }),
    ];
  });

  const stack = () =>
    Array.from(screen.getByTestId('workbench-zone-right').querySelectorAll('section[data-compartment]'));

  it("un compartiment propre s'ouvre sans toucher au compartiment par défaut", () => {
    render(<RightRail />);
    fireEvent.click(screen.getByRole('button', { name: 'Discussion' }));
    expect(workbenchStore.getState().compartments.right).toEqual(['chat']);
    expect(workbenchStore.getState().active.right).toBeNull();
    expect(screen.getByRole('button', { name: 'Discussion' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Discussion' }));
    expect(workbenchStore.getState().compartments.right).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Bad' })).not.toBeInTheDocument(); // meta invalide ignorée
  });

  it('empile le compartiment par défaut et les compartiments propres, somme = 100 %', () => {
    workbenchStore.setState({
      active: { left: null, right: 'notifications', bottom: null },
      compartments: { left: [], right: ['chat', 'agenda'] },
    });
    render(<ToolWindowZone anchor="right" />);
    const sections = stack();
    expect(sections.map((s) => s.getAttribute('data-compartment'))).toEqual(['default', 'own', 'own']);
    const total = sections.reduce((acc, s) => acc + Number(s.getAttribute('data-height')), 0);
    expect(Math.round(total)).toBe(100);
    expect(screen.getByText('content:chat')).toBeInTheDocument();
    expect(screen.getByText('content:agenda')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-compartment-splitter]')).toHaveLength(2);
  });

  it('un compartiment propre seul ouvre la zone et la remplit', () => {
    workbenchStore.setState({ compartments: { left: [], right: ['chat'] } });
    render(<ToolWindowZone anchor="right" />);
    expect(screen.getByTestId('workbench-zone-right')).toBeVisible();
    expect(stack()).toHaveLength(1);
  });

  it('fermer un compartiment propre garde les autres ; closeToolWindow(zone) replie tout', () => {
    workbenchStore.setState({
      active: { left: null, right: 'notifications', bottom: null },
      compartments: { left: [], right: ['chat'] },
    });
    render(<ToolWindowZone anchor="right" />);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer Discussion' }));
    expect(workbenchStore.getState().compartments.right).toEqual([]);
    expect(workbenchStore.getState().active.right).toBe('notifications');
    act(() => openToolWindow('right', 'notifications'));
    act(() => closeToolWindow('right'));
    expect(workbenchStore.getState().active.right).toBeNull();
  });

  it('la frontière se déplace au clavier : les hauteurs restent bornées et totalisent 100', () => {
    workbenchStore.setState({
      active: { left: null, right: 'notifications', bottom: null },
      compartments: { left: [], right: ['chat'] },
    });
    render(<ToolWindowZone anchor="right" />);
    const handle = screen.getByRole('separator', { name: /Redimensionner Notifications et Discussion/ });
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    const { heights } = workbenchStore.getState();
    expect(heights['right:__default__'] + heights['right:chat']).toBeCloseTo(100, 1);
    expect(heights['right:chat']).toBeGreaterThan(40);
    for (let i = 0; i < 20; i += 1) fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(workbenchStore.getState().heights['right:chat']).toBeLessThanOrEqual(70); // maximum du compartiment
    fireEvent.doubleClick(handle);
    expect(workbenchStore.getState().heights['right:chat']).toBe(40);
  });

  it('glisser la poignée convertit les pixels en % de la zone', () => {
    workbenchStore.setState({
      active: { left: null, right: 'notifications', bottom: null },
      compartments: { left: [], right: ['chat'] },
    });
    render(<ToolWindowZone anchor="right" />);
    const handle = screen.getByRole('separator', { name: /Redimensionner Notifications et Discussion/ });
    vi.spyOn(handle.parentElement as HTMLElement, 'getBoundingClientRect').mockReturnValue({ height: 506 } as DOMRect);
    vi.spyOn(handle, 'getBoundingClientRect').mockReturnValue({ height: 6 } as DOMRect);
    fireEvent.pointerDown(handle, { button: 0, clientY: 300 });
    fireEvent.pointerMove(handle, { clientY: 250 }); // 50 px vers le haut = 10 % de 500 px
    expect(workbenchStore.getState().heights['right:chat']).toBe(50);
    fireEvent.pointerUp(handle);
  });

  it('mémorise la disposition des compartiments', () => {
    workbenchStore.setState({ compartments: { left: [], right: ['chat'] }, heights: { 'right:chat': 55 } });
    const saved = JSON.parse(window.localStorage.getItem(WORKBENCH_STORAGE_KEY) ?? '{}');
    expect(saved.compartments.right).toEqual(['chat']);
    expect(saved.heights['right:chat']).toBe(55);
  });
});
