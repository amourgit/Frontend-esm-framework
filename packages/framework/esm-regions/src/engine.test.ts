import { describe, expect, it } from 'vitest';
import { dropCommands, insertionIndex, isChordHeld, navigate } from './editor.js';
import { flattenLayers, mergeDocuments } from './layers.js';
import { memoryPersistence } from './ports.js';
import { isSafeCss, sanitizeDocument } from './schema.js';
import { createRegionSystem } from './system.js';
import { resolveTree } from './tree.js';

const SCREEN = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 800 };

const PROPOSAL = {
  regions: {
    'topbar.navigation': { order: 20, size: { width: '100%' }, layout: { mode: 'flex', direction: 'row' } },
    'topbar.navigation.tools': { parent: 'topbar.navigation', order: 10, layout: { gap: '0.5rem' } },
    'topbar.alerts': { order: 30 },
  },
  elements: { toolbar: { parent: 'topbar.navigation.tools', order: 10 } },
};

const user = async (options = {}) => {
  const system = createRegionSystem({ persistence: memoryPersistence(), ...options });
  system.propose('app', PROPOSAL);
  system.setElements([{ id: 'toolbar' }]);
  await system.setContext({ user: 'u1' });
  return system;
};

describe('document et couches', () => {
  it('ignore l’invalide et les identifiants dangereux', () => {
    const doc = sanitizeDocument(
      JSON.parse('{"regions":{"__proto__":{},"a":{"size":{"width":"red;}","height":"10cqw"},"x":1}}}'),
    );
    expect(Object.keys(doc.regions)).toEqual(['a']);
    expect(doc.regions.a).toEqual({ size: { height: '10cqw' } });
    expect(isSafeCss('url(javascript:alert(1))')).toBe(false);
  });

  it('une couche ne change que ses différences et `null` revient au défaut', () => {
    const top = sanitizeDocument({ regions: { 'topbar.navigation': { size: { width: null, height: '3rem' } } } });
    const merged = mergeDocuments(sanitizeDocument(PROPOSAL), top);
    expect(merged.regions['topbar.navigation'].size).toEqual({ height: '3rem' });
    expect(merged.regions['topbar.navigation'].order).toBe(20);
  });
});

describe('arbre', () => {
  it('place les éléments, détache les boucles et retire les régions expirées', () => {
    const tree = resolveTree(
      sanitizeDocument({
        regions: {
          a: { parent: 'b' },
          b: { parent: 'a' },
          home: {},
          gone: { lifetime: { expiresAt: '2000-01-01' } },
        },
      }),
      { elements: [{ id: 'x' }, { id: 'y', region: 'gone' }], defaultRegion: 'home' },
    );
    expect(tree.roots.length).toBeGreaterThanOrEqual(2);
    expect(tree.index.get('region:home')!.children.map((c) => c.id)).toEqual(['x', 'y']);
    expect(tree.index.has('region:gone')).toBe(false);
  });
});

describe('écrans', () => {
  const app = sanitizeDocument({
    screens: { phone: { maxWidth: 639 }, iphone: { width: 390 } },
    regions: {
      a: {
        size: { width: '50%' },
        responsive: {
          phone: { size: { width: '100%' }, appearance: { padding: '4px' } },
          iphone: { size: { width: '390px' } },
          '1024-': { visibility: { hidden: true } },
        },
      },
      b: {},
    },
    elements: { x: { parent: 'a', responsive: { phone: { parent: 'b' } } } },
  });
  const width = (viewport: { width: number; height: number }, ...layers: Array<typeof app>) =>
    flattenLayers(layers, viewport).regions.a.size?.width;

  it('applique intervalle et valeur unique, le plus précis en dernier', () => {
    expect(width(SCREEN, app)).toBe('50%');
    expect(width({ width: 500, height: 800 }, app)).toBe('100%');
    expect(width(PHONE, app)).toBe('390px');
    expect(resolveTree(flattenLayers([app], SCREEN)).roots.map((n) => n.id)).toEqual(['b']);
  });

  it('change aussi le placement selon l’écran', () => {
    const at = (viewport: typeof SCREEN) =>
      resolveTree(flattenLayers([app], viewport), { elements: [{ id: 'x' }] }).index.get('element:x')!.parent;
    expect(at({ width: 800, height: 600 })).toBe('a');
    expect(at(PHONE)).toBe('b');
  });

  it('donne le dernier mot à l’UI, même par un réglage général', () => {
    const ui = sanitizeDocument({ regions: { a: { size: { width: '10rem' } } } });
    expect(width(PHONE, app, ui)).toBe('10rem');
    expect(flattenLayers([app, ui], PHONE).regions.a.appearance).toEqual({ padding: '4px' });
  });

  it('édite un écran sans toucher aux autres, et définit des écrans dans l’UI', async () => {
    const system = await user();
    await system.edit('user');
    system.execute({ type: 'screen', name: 'small', range: { maxWidth: 500 } });
    system.execute(
      [
        { type: 'set', kind: 'region', id: 'topbar.alerts', patch: { size: { height: '1rem' } }, screen: 'small' },
        { type: 'move', kind: 'element', id: 'toolbar', parent: null, screen: 'small' },
      ],
      PHONE,
    );
    expect(system.resolve({ viewport: PHONE }).orphans).toEqual(['toolbar']);
    expect(system.resolve({ viewport: SCREEN }).orphans).toEqual([]);
    expect(system.document(PHONE).regions['topbar.alerts'].size).toEqual({ height: '1rem' });
    system.execute(
      { type: 'unset', kind: 'region', id: 'topbar.alerts', path: ['size', 'height'], screen: 'small' },
      PHONE,
    );
    expect(system.document(PHONE).regions['topbar.alerts'].size).toEqual({});
    expect(Object.keys(system.screens())).toEqual(['small']);
  });
});

describe('brouillon et publication', () => {
  it('déplace, annule, rétablit puis publie ; la proposition reste visible dessous', async () => {
    const system = await user();
    expect(system.execute({ type: 'move', kind: 'element', id: 'toolbar', parent: 'topbar.alerts' })).toEqual({
      ok: false,
      error: 'NO_DRAFT',
    });
    await system.edit('user');
    system.execute({ type: 'move', kind: 'element', id: 'toolbar', parent: 'topbar.alerts' });
    system.undo();
    expect(system.resolve().index.get('element:toolbar')!.parent).toBe('topbar.navigation.tools');
    system.redo();
    expect(system.changes()).toMatchObject({ appliesTo: 'user:u1', items: [{ id: 'toolbar', change: 'added' }] });
    expect(await system.publish()).toEqual({ ok: true });
    system.propose('other', { regions: { 'topbar.new': { order: 40 } } });
    expect(system.resolve().index.get('element:toolbar')!.parent).toBe('topbar.alerts');
    expect(system.resolve().index.has('region:topbar.new')).toBe(true);
  });

  it('détecte le conflit et le résout explicitement', async () => {
    const persistence = memoryPersistence();
    const a = await user({ persistence });
    const b = await user({ persistence });
    await a.edit('user');
    await b.edit('user');
    a.execute({ type: 'set', kind: 'region', id: 'topbar.alerts', patch: { appearance: { opacity: 0.5 } } });
    b.execute({ type: 'set', kind: 'region', id: 'topbar.alerts', patch: { size: { height: '2rem' } } });
    expect(await a.publish()).toEqual({ ok: true });
    expect(await b.publish()).toEqual({ ok: false, error: 'CONFLICT' });
    await b.resolveConflict('mine');
    expect(await b.publish()).toEqual({ ok: true });
    expect(await b.history('user:u1')).toHaveLength(2);
  });

  it('crée, imbrique et retire : le contenu remonte, même pour une région proposée', async () => {
    const system = await user();
    await system.edit('user');
    system.execute({ type: 'create', id: 'mine', parent: 'topbar.navigation' });
    system.execute({ type: 'move', kind: 'element', id: 'toolbar', parent: 'mine' });
    expect(system.execute({ type: 'move', kind: 'region', id: 'topbar.navigation', parent: 'mine' })).toEqual({
      ok: false,
      error: 'CYCLE',
    });
    system.execute({ type: 'remove', id: 'mine' });
    expect(system.resolve().index.get('element:toolbar')!.parent).toBe('topbar.navigation');
    expect(system.execute({ type: 'remove', id: 'topbar.alerts' })).toEqual({ ok: true });
    expect(system.resolve().index.has('region:topbar.alerts')).toBe(false);
  });

  it('respecte les restrictions d’adoption, que l’UI peut lever', async () => {
    const system = await user();
    system.propose('lock', { regions: { 'topbar.alerts': { rules: { accepts: [] } } } });
    await system.edit('user');
    const move = { type: 'move', kind: 'element', id: 'toolbar', parent: 'topbar.alerts' } as const;
    expect(system.execute(move)).toEqual({ ok: false, error: 'REFUSED' });
    system.execute({ type: 'set', kind: 'region', id: 'topbar.alerts', patch: { rules: { accepts: null } } });
    expect(system.execute(move)).toEqual({ ok: true });
  });
});

describe('édition', () => {
  it('navigue, calcule le rang et lit le raccourci', () => {
    const tree = resolveTree(sanitizeDocument(PROPOSAL));
    expect(navigate(tree, { kind: 'region', id: 'topbar.navigation.tools' }, 'parent').id).toBe('topbar.navigation');
    expect(navigate(tree, { kind: 'region', id: 'topbar.navigation' }, 'next').id).toBe('topbar.alerts');
    const rect = { left: 0, top: 0, width: 10, height: 10 };
    expect(insertionIndex([rect], { x: 8, y: 0 }, 'x')).toBe(1);
    expect(isChordHeld(new Set(['ControlRight', 'AltLeft']), 'Control+AltLeft')).toBe(true);
    expect(isChordHeld(new Set(['ControlLeft', 'AltRight']), 'Control+AltLeft')).toBe(false);
  });
});

describe('registre', () => {
  it('garde les éléments masqués jusqu’à leur placement, y compris dans une région créée au dépôt', async () => {
    const system = await user();
    system.setElements([{ id: 'loose', label: 'Loose' }], 'other');
    expect(system.resolve().orphans).toEqual(['loose']);
    await system.edit('user');
    const loose = { kind: 'element', id: 'loose' } as const;
    expect(system.execute(dropCommands(loose, { to: 'new', parent: null }, 'bar.'))).toEqual({ ok: true });
    const parent = system.resolve().index.get('element:loose')!.parent!;
    expect(parent.startsWith('bar.')).toBe(true);
    system.execute(dropCommands(loose, { to: 'registry' }, 'bar.'));
    expect(system.resolve().orphans).toContain('loose');
    // Une proposition d'app ne ramène pas un élément renvoyé au registre.
    system.execute({ type: 'move', kind: 'element', id: 'toolbar', parent: null });
    expect(system.resolve().orphans).toContain('toolbar');
    system.undo();
    expect(system.resolve().orphans).not.toContain('toolbar');
  });

  it('n’applique rien si une commande du lot est refusée', async () => {
    const system = await user();
    await system.edit('user');
    const result = system.execute([
      { type: 'create', id: 'tmp', parent: null },
      { type: 'move', kind: 'element', id: 'absent', parent: 'tmp' },
    ]);
    expect(result).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(system.resolve().index.has('region:tmp')).toBe(false);
  });
});

describe('règle keep', () => {
  it('une région `keep`, ou qui en contient une, ne se supprime pas', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', {
      regions: {
        page: {},
        'page.principal': { parent: 'page', rules: { keep: true } },
        wrapper: { parent: 'page' },
        inner: { parent: 'wrapper', rules: { keep: true } },
      },
    });
    await system.setContext({ user: 'u1' });
    await system.edit('user');
    expect(system.execute({ type: 'remove', id: 'page.principal' })).toEqual({ ok: false, error: 'KEPT' });
    expect(system.execute({ type: 'remove', id: 'wrapper' })).toEqual({ ok: false, error: 'KEPT' });
  });

  it('le changement de contexte garde les couches encore valables', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u1', dimension: 'a' });
    await system.edit('user');
    system.execute({ type: 'create', id: 'mine', parent: null });
    await system.publish();
    const before = system.store.getState().records['user:u1'];
    const pending = system.setContext({ user: 'u1', dimension: 'b' });
    expect(system.store.getState().records['user:u1']).toEqual(before);
    await pending;
  });
});

describe('identité des nœuds', () => {
  it('un nœud inchangé garde son identité, seul le chemin des nœuds modifiés change', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', {
      regions: {
        page: {},
        a: { parent: 'page', order: 1 },
        b: { parent: 'page', order: 2 },
        'b.inner': { parent: 'b' },
      },
    });
    await system.setContext({ user: 'u1' });
    const first = system.resolve();
    expect(system.resolve({ previous: first }).roots).toBe(first.roots);

    system.propose('app', {
      regions: {
        page: {},
        a: { parent: 'page', order: 1 },
        b: { parent: 'page', order: 2 },
        'b.inner': { parent: 'b', layout: { gap: 8 } },
      },
    });
    const second = system.resolve({ previous: first });
    const get = (tree: typeof first, id: string) => tree.index.get(`region:${id}`);
    expect(get(second, 'a')).toBe(get(first, 'a'));
    expect(get(second, 'b.inner')).not.toBe(get(first, 'b.inner'));
    expect(get(second, 'b')).not.toBe(get(first, 'b'));
    expect(get(second, 'page')).not.toBe(get(first, 'page'));
    expect(get(second, 'page')!.children[0]).toBe(get(first, 'a'));
  });
});

describe('région retirée', () => {
  it('son contenu remonte chez le plus proche ancêtre vivant, de grand-parent en grand-parent', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', {
      regions: {
        page: {},
        a: { parent: 'page' },
        b: { parent: 'a' },
        c: { parent: 'b' },
        orphan: { parent: 'gone' },
      },
    });
    system.propose('org', { regions: { a: { deleted: true }, b: { deleted: true } } }, 5);
    await system.setContext({ user: 'u1' });
    const tree = system.resolve();
    expect(tree.index.get('region:c')!.parent).toBe('page');
    expect(tree.index.get('region:page')!.children.map((n) => n.id)).toEqual(['c']);
    // Un parent jamais déclaré reste une région sans parent.
    expect(tree.roots.map((n) => n.id).sort()).toEqual(['orphan', 'page']);
  });

  it('une région éphémère expirée rend son contenu à son parent', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', {
      regions: {
        page: {},
        flash: { parent: 'page', lifetime: { expiresAt: '2000-01-01T00:00:00Z' } },
        inner: { parent: 'flash' },
      },
    });
    await system.setContext({ user: 'u1' });
    expect(system.resolve().index.get('region:inner')!.parent).toBe('page');
  });
});
