import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_CONTEXT } from './context.js';
import type { DimensionPorts, ScopePort } from './ports.js';
import { buildRegistry } from './registry.js';
import { getDimensionContextStore } from './store.js';
import { createDimensionSystem, type DimensionSystem } from './system.js';
import type { DimensionData, Template } from './types.js';

const template = (id: string, slug: string, parent: string | null = null): Template => ({
  id,
  slug,
  name: id,
  parent,
  versions: [{ version: '1.0.0', status: 'published', spec: { behavior: 'tree' } }],
});
const item = (id: string, templateId: string, parentId?: string, extra = {}) => ({
  id,
  templateId,
  version: '1.0.0',
  name: id,
  parentId,
  ...extra,
});
const config: DimensionData = {
  templates: [template('spaces', 'espace'), template('sites', 'site', 'spaces')],
  instances: [
    item('bu', 'spaces', undefined, { slug: 'bibliotheque-universitaire' }),
    item('salle', 'spaces', 'bu'),
    item('secret', 'spaces', undefined, { access: ['secret.read'] }),
    item('paris', 'sites', 'bu'),
  ],
  defaults: { spaces: 'bu' },
};

const BASE = 'espace/bibliotheque-universitaire/site/paris/';

function fakePort(path: string, applied = '') {
  const port = {
    path,
    base: applied,
    moves: [] as string[],
    denied: false,
    supported: () => true,
    relative: () => ({ path: port.path, suffix: '' }),
    applied: () => port.base,
    apply: (scope: string) => void (port.base = scope),
    go: (to: string) => void port.moves.push(to),
    deny: () => void (port.denied = true),
    subscribe: () => () => {},
  };
  return port satisfies ScopePort;
}

let system: DimensionSystem;
/** `start` reste en attente si l'adresse est refusée ou redirigée : on laisse la main avant de juger. */
async function boot(path: string, access: Partial<DimensionPorts['access']> = {}, applied = '', data = config) {
  const port = fakePort(path, applied);
  let ready = false;
  system = createDimensionSystem({
    sources: { config: data },
    ports: { url: port, access: { can: () => true, ...access } },
  });
  void system.start().then(() => (ready = true));
  await new Promise((resolve) => setTimeout(resolve));
  return { port, ready: () => ready };
}

beforeEach(() => {
  window.localStorage.clear();
  getDimensionContextStore().setState(EMPTY_CONTEXT, true);
});
afterEach(() => system?.stop());

describe('portée de dimension dans l’adresse', () => {
  const OTHER = 'espace/bibliotheque-universitaire/espace/salle/site/paris/';

  it('sert la dimension par défaut à la racine, sans segment', async () => {
    const { port, ready } = await boot('home');
    expect(port).toMatchObject({ base: '', moves: [], denied: false });
    expect(ready()).toBe(true);
    expect(getDimensionContextStore().getState().selection).toEqual({ spaces: 'bu', sites: 'paris' });
  });

  it('retire les segments écrits de la dimension par défaut', async () => {
    const { port } = await boot(`${BASE}home`);
    expect(port.moves).toEqual(['home']);
  });

  it('la mémoire ne détourne pas la racine', async () => {
    window.localStorage.setItem('egen:dimensions:selection', JSON.stringify({ spaces: 'salle' }));
    const { port } = await boot('home');
    expect(port.moves).toEqual([]);
    expect(getDimensionContextStore().getState().selection.spaces).toBe('bu');
  });

  it('suit le défaut choisi par la configuration', async () => {
    const { port } = await boot('home', {}, '', { ...config, defaults: { spaces: 'salle' } });
    expect(port.moves).toEqual([]);
    expect(getDimensionContextStore().getState().selection.spaces).toBe('salle');
  });

  it('écrit toute autre dimension avec ses ancêtres, et pose la base', async () => {
    const partial = await boot('espace/bibliotheque-universitaire/espace/salle/home');
    expect(partial.port.moves).toEqual([`${OTHER}home`]);
    system.stop();
    const { port, ready } = await boot(`${OTHER}home`);
    expect(port.base).toBe(OTHER);
    expect(port.moves).toEqual([]);
    expect(ready()).toBe(true);
  });

  it('envoie à son adresse explicite qui n’a pas accès au défaut', async () => {
    const restricted = { ...config, defaults: { spaces: 'secret' } };
    const { port } = await boot('home', {}, '', restricted);
    expect(port.moves).toEqual([`${BASE}home`]);
  });

  it.each([
    ['instance inconnue', 'espace/inconnu/home'],
    ['instance interdite', 'espace/secret/home'],
    ['ancêtre omis', 'espace/salle/home'],
    ['ancêtre faux', 'espace/salle/espace/bibliotheque-universitaire/home'],
  ])('refuse : %s', async (_label, path) => {
    const { port, ready } = await boot(path);
    expect(port.denied).toBe(true);
    expect(port.base).toBe('');
    expect(ready()).toBe(false);
    expect(getDimensionContextStore().getState().ready).toBe(false);
  });

  it('ouvre une instance restreinte à qui en a le droit', async () => {
    const { port } = await boot('espace/secret/home', { canEnter: () => true });
    expect(port).toMatchObject({ base: 'espace/secret/', moves: [] });
  });

  it('n’expose rien à un visiteur non connecté et garde l’adresse demandée', async () => {
    const { port, ready } = await boot('espace/secret/home', { isAuthenticated: () => false });
    expect(port).toMatchObject({ base: '', moves: [], denied: false });
    expect(ready()).toBe(true);
  });

  it('laisse les routes d’authentification hors de toute dimension', async () => {
    const { port } = await boot(`${OTHER}login`);
    expect(port.moves).toEqual(['login']);
  });

  it('bloque quand le serveur refuse ou ne répond pas', async () => {
    const { port, ready } = await boot('home', { verify: () => Promise.reject(new Error('down')) });
    expect(port.denied).toBe(true);
    expect(ready()).toBe(false);
  });

  it('recontrôle en direct : droit perdu', async () => {
    const canEnter = vi.fn(() => true);
    const { port } = await boot('espace/secret/home', { canEnter });
    canEnter.mockReturnValue(false);
    await system.revalidate();
    expect(port.denied).toBe(true);
  });

  it('changer de dimension recharge sur la même route, et revenir au défaut quitte les segments', async () => {
    const { port } = await boot('home');
    expect(system.select('spaces', 'salle')).toBe(true);
    expect(port.moves).toEqual([`${OTHER}home`]);
    system.stop();
    const back = await boot(`${OTHER}home`);
    expect(system.select('spaces', 'bu')).toBe(true);
    expect(back.port.moves).toEqual(['home']);
  });

  it('refuse les slugs réservés ou en double', () => {
    const registry = buildRegistry(
      [
        { templates: [template('a', 'login'), template('b', 'home')] },
        { instances: [item('x', 'a', undefined, { slug: 'y' }), item('y', 'a')] },
      ],
      { reservedSlugs: ['home'] },
    );
    expect(registry.templates.filter((t) => t.id !== 'default').map((t) => t.slug)).toEqual(['a', 'b']);
    expect(registry.instances.find((i) => i.id === 'x')!.slug).toBe('x');
    expect(registry.issues.map((i) => i.code)).toEqual(['INVALID_SLUG', 'INVALID_SLUG', 'INVALID_SLUG']);
  });
});
