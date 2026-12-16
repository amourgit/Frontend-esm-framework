import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerComposition } from '@egen-civitas/esm-extensions';
import { registerModuleWithConfigSystem } from '@egen-civitas/esm-config';
import { setCapabilityResolver } from '@egen-civitas/esm-globals';
import { registerApp } from './pages';
import { tryRegisterExtension } from './components';

vi.mock('@egen-civitas/esm-config', () => ({ registerModuleWithConfigSystem: vi.fn() }));
vi.mock('@egen-civitas/esm-feature-flags', () => ({ getFeatureFlag: vi.fn() }));
vi.mock('single-spa', () => ({
  registerApplication: vi.fn(),
  pathToActiveWhen: vi.fn(),
  triggerAppChange: vi.fn(),
}));
vi.mock('@egen-civitas/esm-extensions', () => ({
  isContributionVisible: () => true,
  noteContribution: vi.fn(),
  registerComposition: vi.fn(),
  subscribeVisibility: vi.fn(),
}));
vi.mock('./components', () => ({
  tryRegisterExtension: vi.fn(),
  tryRegisterFeatureFlag: vi.fn(),
  tryRegisterModal: vi.fn(),
  tryRegisterWorkspace: vi.fn(),
  tryRegisterWorkspace2: vi.fn(),
  tryRegisterWorkspaceGroup: vi.fn(),
  tryRegisterWorkspaceGroups2: vi.fn(),
  tryRegisterWorkspaceWindows2: vi.fn(),
}));

const routesWithExtension = { extensions: [{ name: 'e', component: 'c', slot: 's' }] };

describe('registerApp — filtrage plateforme / capacité (F2)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    setCapabilityResolver(null);
    delete (window as { egenTarget?: unknown }).egenTarget;
    vi.restoreAllMocks();
  });

  it('enregistre une app sans champs (comportement historique)', () => {
    registerApp('@egen/app', routesWithExtension as never);

    expect(registerModuleWithConfigSystem).toHaveBeenCalledWith('@egen/app');
    expect(tryRegisterExtension).toHaveBeenCalledTimes(1);
  });

  it('propose la sous-arborescence `regions` de l’app, sans nommer de slot', () => {
    const regions = { regions: { 'app.page': {}, 'app.page.haut': { parent: 'app.page' } } };
    registerApp('@egen/app', { ...routesWithExtension, regions } as never);
    expect(registerComposition).toHaveBeenCalledWith('@egen/app', regions, 0);
    registerApp('@egen/frame', { ...routesWithExtension, regions, regionsRank: -10 } as never);
    expect(registerComposition).toHaveBeenCalledWith('@egen/frame', regions, -10);
  });

  it("n'enregistre RIEN (ni config, ni extensions) pour une app d'une autre plateforme", () => {
    registerApp('@egen/ios-only', { ...routesWithExtension, platforms: ['ios'] } as never);

    expect(registerModuleWithConfigSystem).not.toHaveBeenCalled();
    expect(tryRegisterExtension).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('@egen/ios-only'),
      expect.objectContaining({ app: '@egen/ios-only', reason: 'platform' }),
    );
  });

  it("n'enregistre pas une app dont une capacité requise manque, mais l'enregistre quand elle est disponible", () => {
    const routes = { ...routesWithExtension, requiredCapabilities: ['camera'] } as never;

    registerApp('@egen/camera-app', routes);
    expect(registerModuleWithConfigSystem).not.toHaveBeenCalled();

    setCapabilityResolver(() => true);
    registerApp('@egen/camera-app', routes);
    expect(registerModuleWithConfigSystem).toHaveBeenCalledWith('@egen/camera-app');
    expect(tryRegisterExtension).toHaveBeenCalledTimes(1);
  });

  it("n'enregistre RIEN pour une app dont la plage de framework n'est pas satisfaite, journalise la raison", () => {
    vi.stubEnv('FRAMEWORK_VERSION', '4.0.0');
    registerApp('@egen/vieille-app', { ...routesWithExtension, frameworkRange: '^3.0.0' } as never);

    expect(registerModuleWithConfigSystem).not.toHaveBeenCalled();
    expect(tryRegisterExtension).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('@egen/vieille-app'),
      expect.objectContaining({ reason: 'framework', required: '^3.0.0', current: '4.0.0' }),
    );
    vi.unstubAllEnvs();
  });

  it('enregistre une app dont la plage de framework est satisfaite', () => {
    vi.stubEnv('FRAMEWORK_VERSION', '4.0.0');
    registerApp('@egen/app-compatible', { ...routesWithExtension, frameworkRange: '>=3.0.0' } as never);

    expect(registerModuleWithConfigSystem).toHaveBeenCalledWith('@egen/app-compatible');
    vi.unstubAllEnvs();
  });
});

describe('registerApp — alias de module (espace de noms de traduction/configuration)', () => {
  beforeEach(() => {
    vi.mocked(registerModuleWithConfigSystem).mockClear();
  });

  it("enregistre le nom du paquet ET chaque alias dans le système de configuration", () => {
    registerApp('@egen/app-alias', routesWithExtension as never, ['@egen-civitas/app-alias', '@autre/app-alias']);

    expect(vi.mocked(registerModuleWithConfigSystem).mock.calls.map((c) => c[0])).toEqual([
      '@egen/app-alias',
      '@egen-civitas/app-alias',
      '@autre/app-alias',
    ]);
  });

  it("sans alias : seul le nom du paquet est enregistré (comportement historique)", () => {
    registerApp('@egen/app-simple', routesWithExtension as never);

    expect(vi.mocked(registerModuleWithConfigSystem).mock.calls.map((c) => c[0])).toEqual(['@egen/app-simple']);
  });

  it("n'enregistre AUCUN alias pour une app écartée (autre plateforme)", () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    registerApp('@egen/ios-alias', { ...routesWithExtension, platforms: ['ios'] } as never, ['@egen-civitas/ios-alias']);

    expect(registerModuleWithConfigSystem).not.toHaveBeenCalled();
  });
});
