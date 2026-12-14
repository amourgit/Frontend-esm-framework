import { describe, expect, it } from 'vitest';
import { dropCommands, insertionIndex, isChordHeld, navigate } from './editor.js';
import { mergeDocuments } from './layers.js';
import { memoryPersistence } from './ports.js';
import { isSafeCss, sanitizeDocument } from './schema.js';
import { createRegionSystem } from './system.js';
import { resolveTree } from './tree.js';

const PROPOSAL = {
  regions: {
    'topbar.navigation': { order: 20, size: { width: '100%' }, layout: { mode: 'flex', direction: 'row' } },
    'topbar.navigation.tools': { parent: 'topbar.navigation', order: 10, layout: { gap: '0.5rem' } },
    'topbar.alerts': { order: 30 },
  },
  elements: { toolbar: { parent: 'topbar.navigation.tools', order: 10 } },
};

const user = async (options = {}) => {
  const system = createRegionSystem({
    persistence: memoryPersistence(),
    policy: {
      grants: [{ role: '*', actions: ['arrange', 'add', 'move', 'style'], scopes: ['user'] }],
      adminRoles: ['admin'],
    },
    ...options,
  });
  system.propose('app', PROPOSAL);
  system.setElements([{ id: 'toolbar' }]);
  await system.setContext({ user: 'u1', roles: ['staff'] });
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

  it('masque selon l’appareil et applique la surcharge de taille d’écran', () => {
    const doc = sanitizeDocument({
      regions: {
        a: { visibility: { hideOn: ['mobile'] } },
        b: { size: { width: '50%' }, responsive: { mobile: { size: { width: '100%' } } } },
      },
    });
    const tree = resolveTree(doc, { device: 'mobile' });
    expect(tree.roots.map((n) => n.id)).toEqual(['b']);
    expect(tree.roots[0].settings.size).toEqual({ width: '100%' });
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

  it('crée, imbrique et retire : le contenu remonte ; une région proposée ne se retire pas', async () => {
    const system = await user();
    await system.edit('user');
    system.execute({ type: 'create', id: 'mine', parent: 'topbar.navigation' });
    system.execute({ type: 'move', kind: 'element', id: 'toolbar', parent: 'mine' });
    expect(system.execute({ type: 'move', kind: 'region', id: 'topbar.navigation', parent: 'mine' })).toEqual({
      ok: false,
      error: 'CYCLE',
    });
    expect(system.execute({ type: 'remove', id: 'topbar.alerts' })).toEqual({ ok: false, error: 'PROPOSED' });
    system.execute({ type: 'remove', id: 'mine' });
    expect(system.resolve().index.get('element:toolbar')!.parent).toBe('topbar.navigation');
  });

  it('applique droits et adoption, sans jamais verrouiller l’administrateur', async () => {
    const system = await user();
    system.propose('lock', { regions: { 'topbar.alerts': { rules: { accepts: [] } } } });
    await system.edit('user');
    expect(system.execute({ type: 'move', kind: 'element', id: 'toolbar', parent: 'topbar.alerts' })).toEqual({
      ok: false,
      error: 'REFUSED',
    });
    expect(
      system.execute({ type: 'set', kind: 'region', id: 'topbar.alerts', patch: { rules: { keep: true } } }),
    ).toEqual({ ok: false, error: 'FORBIDDEN' });
    expect(await system.edit('organization', 'org')).toEqual({ ok: false, error: 'FORBIDDEN' });
    await system.setContext({ user: 'root', roles: ['admin'] });
    await system.edit('user');
    expect(system.execute({ type: 'move', kind: 'element', id: 'toolbar', parent: 'topbar.alerts' })).toEqual({
      ok: true,
    });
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
