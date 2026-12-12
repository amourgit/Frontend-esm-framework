import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isContributionVisible } from '@egen-civitas/esm-extensions';
import { buildRegistry } from './registry.js';
import { createDimensionSystem, type DimensionSystem } from './system.js';
import { getDimensionContextStore } from './store.js';
import { EMPTY_CONTEXT } from './context.js';
import type { DimensionData, Template, TemplateSpec } from './types.js';

const template = (id: string, spec: Partial<TemplateSpec> = {}, parent: string | null = null): Template => ({
  id,
  name: id,
  parent,
  versions: [{ version: '1.0.0', status: 'published', spec: { behavior: 'flat', ...spec } }],
});
const item = (id: string, templateId: string, parentId?: string) => ({
  id,
  templateId,
  version: '1.0.0',
  name: id,
  parentId,
});

// Fixtures neutres : zones → unités (arbre).
const config: DimensionData = {
  templates: [template('units', { behavior: 'tree', requireParent: true }, 'zones'), template('zones')],
  instances: [
    item('north', 'zones'),
    item('south', 'zones'),
    item('hub', 'units', 'north'),
    item('lab', 'units', 'hub'),
    item('dock', 'units', 'south'),
  ],
  defaults: { zones: 'north', units: 'hub' },
};

const contribution = (dimensions?: string[], dimensionScope?: string) => ({
  kind: 'extension' as const,
  name: 'x',
  moduleName: 'm',
  meta: { dimensions, dimensionScope },
});
const selection = () => getDimensionContextStore().getState().selection;

let system: DimensionSystem;
const start = async (options: Parameters<typeof createDimensionSystem>[0] = {}) => {
  system = createDimensionSystem({ sources: { config }, ...options });
  await system.start();
};

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  window.localStorage.clear();
  getDimensionContextStore().setState(EMPTY_CONTEXT, true);
});
afterEach(() => system?.stop());

describe('registre', () => {
  it('sans configuration, le défaut système existe et tout est visible', async () => {
    await start({ sources: {} });
    expect(selection()).toEqual({ default: 'default' });
    expect(isContributionVisible(contribution())).toBe(true);
  });

  it('calcule l’ordre et le niveau d’après la hiérarchie, et retire le défaut système', () => {
    const registry = buildRegistry([config]);
    expect(registry.templates.map((t) => [t.id, t.level])).toEqual([
      ['zones', 0],
      ['units', 1],
    ]);
    expect(registry.issues).toEqual([]);
  });

  it('écarte sans lever : cycle, orphelin, parent inconnu', () => {
    const registry = buildRegistry([
      {
        templates: [template('a', {}, 'b'), template('b', {}, 'a'), template('t', { behavior: 'tree' })],
        instances: [item('c1', 't', 'c2'), item('c2', 't', 'c1'), item('lost', 't', 'nowhere')],
      },
    ]);
    expect(registry.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(['TEMPLATE_CYCLE', 'INSTANCE_CYCLE', 'UNKNOWN_PARENT']),
    );
    expect(registry.instances.map((i) => i.id)).toEqual(['default']);
  });

  it('refuse de réécrire une version publiée et un champ verrouillé', () => {
    const fields = { color: { type: 'string' as const, default: 'blue' } };
    const registry = buildRegistry([
      { templates: [template('z', { fields, policy: { lockedFields: ['color'] } })] },
      {
        templates: [template('z', { behavior: 'tree' })],
        instances: [{ ...item('one', 'z'), values: { color: 'red' } }],
      },
    ]);
    expect(registry.issues.map((i) => i.code)).toEqual(['IMMUTABLE_VERSION', 'LOCKED_FIELD']);
    expect(registry.instances[0].values).toEqual({ color: 'blue' });
  });
});

describe('contexte et visibilité', () => {
  it('démarre sur les défauts et reflète le contexte dans l’adresse', async () => {
    await start();
    expect(selection()).toEqual({ zones: 'north', units: 'hub' });
    expect(window.location.search).toBe('?dim.zones=north&dim.units=hub');
  });

  it('l’adresse prime sur la mémoire', async () => {
    window.localStorage.setItem('egen:dimensions:selection', JSON.stringify({ zones: 'north' }));
    window.history.replaceState(null, '', '/?dim.zones=south');
    await start();
    expect(selection()).toEqual({ zones: 'south', units: 'dock' });
  });

  it('choisir une instance profonde entraîne ses parents', async () => {
    await start();
    expect(system.select('units', 'dock')).toBe(true);
    expect(selection()).toEqual({ zones: 'south', units: 'dock' });
    expect(system.select('units', 'unknown')).toBe(false);
  });

  it('honore les déclarations des apps quand le réglage est actif, avec portée', async () => {
    await start({ settings: { declarations: true } });
    system.select('units', 'lab');
    expect(isContributionVisible(contribution(['hub']))).toBe(true);
    expect(isContributionVisible(contribution(['hub'], 'self'))).toBe(false);
    expect(isContributionVisible(contribution(['south']))).toBe(false);
    expect(isContributionVisible(contribution(['ghost']))).toBe(false);
    expect(isContributionVisible(contribution(['*']))).toBe(true);
    expect(isContributionVisible(contribution())).toBe(true);
    system.select('zones', 'south');
    expect(isContributionVisible(contribution())).toBe(false);
  });

  it('laisse le consommateur surcharger la règle', async () => {
    await start({ settings: { declarations: true }, isVisible: (_c, _context, fallback) => !fallback() });
    expect(isContributionVisible(contribution(['*']))).toBe(false);
  });
});

describe('administration', () => {
  const allow = { can: () => true };
  const create = { type: 'createInstance' as const, instance: item('east', 'zones') };

  it('refuse par défaut, et respecte le verrou', async () => {
    await start();
    expect(await system.execute(create)).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    system.stop();
    await start({ ports: { access: allow }, settings: { locked: true } });
    expect(await system.execute(create)).toMatchObject({ ok: false, error: 'LOCKED' });
  });

  it('crée, protège les versions publiées et l’existant utilisé', async () => {
    await start({ ports: { access: allow } });
    expect((await system.execute(create)).ok).toBe(true);
    expect(system.select('zones', 'east')).toBe(true);
    expect(await system.execute({ type: 'deleteInstance', id: 'north' })).toMatchObject({ error: 'IN_USE' });
    expect(
      await system.execute({ type: 'saveDraft', templateId: 'zones', version: '1.0.0', spec: { behavior: 'tree' } }),
    ).toMatchObject({ error: 'IMMUTABLE_VERSION' });
    expect(
      await system.execute({ type: 'createInstance', instance: item('bad', 'units') }),
    ).toMatchObject({ error: 'VALIDATION' });
    expect((await system.execute({ type: 'deleteInstance', id: 'east' })).ok).toBe(true);
    expect(selection().zones).toBe('north');
  });

  it('désactiver une instance éteint sa descendance sans anomalie', async () => {
    await start({ ports: { access: allow } });
    const disable = { type: 'updateInstance' as const, id: 'hub', patch: { enabled: false } };
    // Désactiver l'instance par défaut est refusé : il faut d'abord désigner un autre défaut.
    expect(await system.execute(disable)).toMatchObject({ error: 'VALIDATION' });
    expect((await system.execute({ type: 'setDefault', templateId: 'units', instanceId: 'dock' })).ok).toBe(true);
    expect((await system.execute(disable)).ok).toBe(true);
    expect(system.getRegistry().instances.map((i) => i.id)).not.toContain('lab');
  });

  it('annule le changement quand la persistance échoue', async () => {
    const persistence = {
      load: async () => null,
      save: async () => {
        throw new Error('quota');
      },
    };
    await start({ ports: { access: allow, persistence } });
    expect(await system.execute(create)).toMatchObject({ error: 'PERSIST_FAILED' });
    expect(system.select('zones', 'east')).toBe(false);
  });
});

const named = (moduleName: string, name: string) => ({ kind: 'extension' as const, name, moduleName });

describe('placement par l’administration', () => {
  const allow = { can: () => true };

  it('une app ne se place pas elle-même : sa déclaration est ignorée par défaut', async () => {
    await start();
    expect(isContributionVisible(contribution(['south']))).toBe(true); // dans le défaut, comme toute app non placée
    system.select('zones', 'south');
    expect(isContributionVisible(contribution(['south']))).toBe(false);
    expect(system.getSettings().declarations).toBe(false);
  });

  it('place une app entière, puis une contribution précise qui prime', async () => {
    await start({
      sources: {
        config: {
          ...config,
          assignments: [
            { contribution: 'app', dimensions: ['south'] },
            { contribution: 'app/special', dimensions: ['*'] },
          ],
        },
      },
    });
    expect(isContributionVisible(named('app', 'page'))).toBe(false);
    expect(isContributionVisible(named('app', 'special'))).toBe(true);
    system.select('zones', 'south');
    expect(isContributionVisible(named('app', 'page'))).toBe(true);
    expect(isContributionVisible(named('other', 'page'))).toBe(false);
  });

  it('déplace une app à chaud par l’administration, sans recharger', async () => {
    await start({ ports: { access: allow } });
    expect(isContributionVisible(named('app', 'page'))).toBe(true);
    expect((await system.execute({ type: 'setAssignment', assignment: { contribution: 'app', dimensions: ['south'] } })).ok).toBe(true);
    expect(isContributionVisible(named('app', 'page'))).toBe(false);
    expect((await system.execute({ type: 'removeAssignment', contribution: 'app' })).ok).toBe(true);
    expect(isContributionVisible(named('app', 'page'))).toBe(true);
  });

  it('refuse un placement vers une instance inconnue', async () => {
    await start({ ports: { access: allow } });
    const result = await system.execute({ type: 'setAssignment', assignment: { contribution: 'app', dimensions: ['ghost'] } });
    expect(result).toMatchObject({ ok: false, error: 'VALIDATION', issues: [{ code: 'UNKNOWN_INSTANCE', detail: 'ghost' }] });
  });
});

describe('réglages à chaud', () => {
  const allow = { can: () => true };

  it('change la politique des contributions sans placement et recalcule aussitôt', async () => {
    await start({ ports: { access: allow } });
    system.select('zones', 'south');
    expect(isContributionVisible(named('app', 'page'))).toBe(false);
    expect((await system.execute({ type: 'updateSettings', patch: { undeclared: 'everywhere' } })).ok).toBe(true);
    expect(isContributionVisible(named('app', 'page'))).toBe(true);
    expect(getDimensionContextStore().getState().settings.undeclared).toBe('everywhere');
    expect((await system.execute({ type: 'updateSettings', patch: { undeclared: null } })).ok).toBe(true);
    expect(isContributionVisible(named('app', 'page'))).toBe(false);
  });

  it('refuse un réglage invalide, ou `locked`, et sans droit', async () => {
    await start({ ports: { access: allow } });
    expect(await system.execute({ type: 'updateSettings', patch: { undeclared: 'nope' } })).toMatchObject({ error: 'VALIDATION' });
    expect(await system.execute({ type: 'updateSettings', patch: { locked: true } })).toMatchObject({ error: 'VALIDATION' });
    system.stop();
    await start();
    expect(await system.execute({ type: 'updateSettings', patch: { remember: false } })).toMatchObject({ error: 'FORBIDDEN' });
  });

  it('transporte aussi les réglages du consommateur', async () => {
    await start({ ports: { access: allow } });
    await system.execute({ type: 'updateSettings', patch: { showSelectors: false } });
    expect(getDimensionContextStore().getState().settings.showSelectors).toBe(false);
  });
});
