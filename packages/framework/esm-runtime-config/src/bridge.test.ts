import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createConfigStore } from './config.js';
import { createEnvBridge } from './bridge.js';
import type { ConfigKeyDefinition } from './types.js';

const defs: ConfigKeyDefinition[] = [
  {
    path: 'offline.enabled',
    kind: 'boolean',
    default: false,
    dynamic: false,
    owner: 't',
    since: '0.1.0',
    bridge: { global: 'offlineEnabled', transform: 'truthy' },
  },
  {
    path: 'dev.authBypass',
    kind: 'boolean',
    default: false,
    dynamic: false,
    owner: 't',
    since: '0.1.0',
    bridge: { global: 'devNoAuth', transform: 'strict-true' },
  },
  {
    path: 'dev.environment',
    kind: 'string',
    oneOf: ['development', 'production'],
    default: 'production',
    dynamic: false,
    owner: 't',
    since: '0.1.0',
    bridge: { global: 'env', transform: 'environment' },
  },
  {
    path: 'flags.live',
    kind: 'boolean',
    default: false,
    dynamic: true,
    owner: 't',
    since: '0.1.0',
    bridge: { global: 'live', transform: 'truthy' },
  },
  { path: 'plain.value', kind: 'string', default: 'x', dynamic: true, owner: 't', since: '0.1.0' },
];

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => errorSpy.mockRestore());

function setup(target: Record<string, unknown> | undefined) {
  const store = createConfigStore(defs);
  const state = { target };
  const bridge = createEnvBridge(store, defs, () => state.target);
  return { store, bridge, state };
}

describe('pont d’environnement (env-bridge)', () => {
  it('sans globale, les défauts restent en place', () => {
    const { store, bridge } = setup({});
    bridge.sync();
    expect(store.get()).toMatchObject({
      offline: { enabled: false },
      dev: { authBypass: false, environment: 'production' },
    });
    expect(store.effective().every((e) => e.source === 'default')).toBe(true);
  });

  it('convertit les globales en clés avec la source « env-bridge »', () => {
    const { store, bridge } = setup({ offlineEnabled: true, devNoAuth: true, env: 'development' });
    bridge.sync();
    expect(store.get()).toMatchObject({
      offline: { enabled: true },
      dev: { authBypass: true, environment: 'development' },
    });
    expect(store.effective().find((e) => e.path === 'offline.enabled')?.source).toBe('env-bridge');
  });

  it('truthy : reproduit la lecture historique `if (window.x)`', () => {
    const { store, bridge, state } = setup({ offlineEnabled: 1 });
    bridge.sync();
    expect(store.get().offline.enabled).toBe(true);
    state.target!.offlineEnabled = '';
    bridge.sync();
    expect(store.get().offline.enabled).toBe(false);
    state.target!.offlineEnabled = 'false'; // chaîne non vide : vraie, comme `if ('false')`
    bridge.sync();
    expect(store.get().offline.enabled).toBe(true);
  });

  it('strict-true : reproduit `window.x === true` (une valeur truthy autre que true reste fausse)', () => {
    const { store, bridge, state } = setup({ devNoAuth: 1 });
    bridge.sync();
    expect(store.get().dev.authBypass).toBe(false);
    state.target!.devNoAuth = 'true';
    bridge.sync();
    expect(store.get().dev.authBypass).toBe(false);
    state.target!.devNoAuth = true;
    bridge.sync();
    expect(store.get().dev.authBypass).toBe(true);
  });

  it('environment : seul « development » est development ; toute autre valeur vaut production', () => {
    const { store, bridge, state } = setup({ env: 'development' });
    bridge.sync();
    expect(store.get().dev.environment).toBe('development');
    for (const v of ['production', 'staging', 'test', '', 'Development']) {
      state.target!.env = v;
      bridge.sync();
      expect(store.get().dev.environment, `valeur « ${v} »`).toBe('production');
    }
  });

  it('suit les changements de globales et revient au défaut quand elles disparaissent', () => {
    const { store, bridge, state } = setup({ offlineEnabled: true });
    bridge.sync();
    expect(store.get().offline.enabled).toBe(true);
    delete state.target!.offlineEnabled;
    bridge.sync();
    expect(store.get().offline.enabled).toBe(false);
    expect(store.effective().find((e) => e.path === 'offline.enabled')?.source).toBe('default');
  });

  it('une valeur posée par le Core l’emporte sur la globale (C3)', () => {
    const { store, bridge } = setup({ offlineEnabled: false });
    store.configure({ offline: { enabled: true } }, { source: 'core-code' });
    bridge.sync();
    expect(store.get().offline.enabled).toBe(true);
    expect(store.effective().find((e) => e.path === 'offline.enabled')?.source).toBe('core-code');
  });

  it('ne notifie pas deux fois pour une même valeur (idempotent)', () => {
    const { store, bridge } = setup({ live: true });
    const fn = vi.fn();
    store.onChange('flags.live', fn);
    bridge.sync();
    bridge.sync();
    bridge.sync();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(true);
  });

  it('après verrouillage, une globale qui change sur une clé statique est refusée et journalisée, sans lever', () => {
    const { store, bridge, state } = setup({ offlineEnabled: false });
    bridge.sync();
    store.lock();
    state.target!.offlineEnabled = true;
    expect(() => bridge.sync()).not.toThrow();
    expect(store.get().offline.enabled).toBe(false);
    expect(errorSpy).toHaveBeenCalled();
    // une clé dynamique, elle, suit
    state.target!.live = true;
    bridge.sync();
    expect(store.get().flags.live).toBe(true);
  });

  it('ne lève jamais : un échec de conversion est journalisé et la clé garde sa valeur', () => {
    const bad: ConfigKeyDefinition[] = [
      {
        path: 'a.b',
        kind: 'number',
        default: 1,
        min: 0,
        max: 5,
        dynamic: true,
        owner: 't',
        since: '0.1.0',
        bridge: { global: 'n', transform: 'truthy' },
      },
    ];
    const store = createConfigStore(bad);
    const bridge = createEnvBridge(store, bad, () => ({ n: 1 }));
    expect(() => bridge.sync()).not.toThrow(); // truthy donne un booléen : invalide pour une clé number
    expect(store.get().a.b).toBe(1);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('sans objet global (rendu serveur), ne fait rien et ne lève pas', () => {
    const { store, bridge } = setup(undefined);
    expect(() => bridge.sync()).not.toThrow();
    expect(store.get().offline.enabled).toBe(false);
  });

  it('refuse une définition de pont inconnue ou en doublon', () => {
    const store = createConfigStore(defs);
    expect(() =>
      createEnvBridge(store, [{ ...defs[0], bridge: { global: 'g', transform: 'inconnu' as any } }], () => ({})),
    ).toThrow(/inconnu/);
    expect(() =>
      createEnvBridge(
        store,
        [defs[0], { ...defs[1], bridge: { global: 'offlineEnabled', transform: 'truthy' } }],
        () => ({}),
      ),
    ).toThrow(/doublon/);
  });

  it('les clés sans pont ne sont jamais touchées', () => {
    const { store, bridge } = setup({ plain: 'z', value: 'z' });
    bridge.sync();
    expect(store.get().plain.value).toBe('x');
  });

  it('string : transmet une chaîne telle quelle (même vide) ; toute autre valeur est traitée comme absente', () => {
    const d: ConfigKeyDefinition[] = [
      {
        path: 'p.base',
        kind: 'string',
        nullable: true,
        default: null,
        dynamic: false,
        owner: 't',
        since: '0.1.0',
        bridge: { global: 'base', transform: 'string' },
      },
    ];
    const store = createConfigStore(d);
    const state: { target: Record<string, unknown> } = { target: { base: '/egen' } };
    const bridge = createEnvBridge(store, d, () => state.target);
    bridge.sync();
    expect(store.get().p.base).toBe('/egen');
    state.target.base = '';
    bridge.sync();
    expect(store.get().p.base).toBe(''); // vide reste vide : `!base` reste vrai comme avant
    for (const v of [42, true, {}, null, undefined]) {
      state.target.base = v;
      bridge.sync();
      expect(store.get().p.base, `valeur ${String(v)}`).toBeNull(); // absente : retour au défaut
    }
  });

  it('target : android et ios sont conservés, toute autre valeur vaut web (comme getEgenTarget)', () => {
    const d: ConfigKeyDefinition[] = [
      {
        path: 'p.target',
        kind: 'string',
        oneOf: ['web', 'android', 'ios'],
        default: 'web',
        dynamic: false,
        owner: 't',
        since: '0.1.0',
        bridge: { global: 'tgt', transform: 'target' },
      },
    ];
    const store = createConfigStore(d);
    const state: { target: Record<string, unknown> } = { target: {} };
    const bridge = createEnvBridge(store, d, () => state.target);
    const cases: Array<[unknown, string]> = [
      ['android', 'android'],
      ['ios', 'ios'],
      ['web', 'web'],
      ['IOS', 'web'],
      ['desktop', 'web'],
      [3, 'web'],
      [null, 'web'],
    ];
    for (const [raw, expected] of cases) {
      state.target.tgt = raw;
      bridge.sync();
      expect(store.get().p.target, `valeur ${String(raw)}`).toBe(expected);
    }
  });
});
