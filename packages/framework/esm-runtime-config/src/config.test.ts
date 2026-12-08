import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createConfigStore } from './config.js';
import type { ConfigKeyDefinition } from './types.js';

const defs: ConfigKeyDefinition[] = [
  { path: 'paths.base', kind: 'string', default: '/base', dynamic: false, owner: 'test', since: '0.1.0' },
  {
    path: 'http.header',
    kind: 'string',
    nullable: true,
    default: 'X-Test',
    dynamic: false,
    owner: 'test',
    since: '0.1.0',
  },
  {
    path: 'http.timeoutMs',
    kind: 'number',
    default: 1000,
    min: 0,
    max: 60000,
    dynamic: false,
    owner: 'test',
    since: '0.1.0',
  },
  { path: 'flags.enabled', kind: 'boolean', default: false, dynamic: true, owner: 'test', since: '0.1.0' },
  {
    path: 'logging.level',
    kind: 'string',
    oneOf: ['silent', 'error', 'warn'],
    default: 'warn',
    dynamic: true,
    owner: 'test',
    since: '0.1.0',
  },
  { path: 'i18n.locales', kind: 'string[]', default: ['fr'], dynamic: true, owner: 'test', since: '0.1.0' },
  { path: 'http.extraHeaders', kind: 'record', default: {}, dynamic: true, owner: 'test', since: '0.1.0' },
];

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  errorSpy.mockRestore();
});

describe('valeurs par défaut', () => {
  it('expose les défauts sous forme imbriquée, avec la source « default »', () => {
    const s = createConfigStore(defs);
    expect(s.get()).toEqual({
      paths: { base: '/base' },
      http: { header: 'X-Test', timeoutMs: 1000, extraHeaders: {} },
      flags: { enabled: false },
      logging: { level: 'warn' },
      i18n: { locales: ['fr'] },
    });
    expect(s.effective().every((e) => e.source === 'default')).toBe(true);
  });

  it('gèle en profondeur la configuration retournée', () => {
    const s = createConfigStore(defs);
    const cfg = s.get() as any;
    expect(Object.isFrozen(cfg)).toBe(true);
    expect(Object.isFrozen(cfg.http)).toBe(true);
    expect(Object.isFrozen(cfg.i18n.locales)).toBe(true);
    expect(Object.isFrozen(cfg.http.extraHeaders)).toBe(true);
    expect(() => {
      cfg.paths.base = 'x';
    }).toThrow();
  });

  it('ne laisse pas modifier un défaut par référence', () => {
    const s = createConfigStore(defs);
    expect(() => ((s.get() as any).i18n.locales as string[]).push('en')).toThrow();
    expect((defs[5].default as string[]).length).toBe(1);
  });
});

describe('priorité des sources (C3)', () => {
  it('core-code > core-runtime > env-bridge > default, quel que soit l’ordre des appels', () => {
    const s = createConfigStore(defs);
    s.configure({ paths: { base: '/code' } }, { source: 'core-code' });
    s.configure({ paths: { base: '/runtime' } }, { source: 'core-runtime' });
    s.configure({ paths: { base: '/bridge' } }, { source: 'env-bridge' });
    expect(s.get().paths.base).toBe('/code');
    expect(s.effective().find((e) => e.path === 'paths.base')).toMatchObject({ value: '/code', source: 'core-code' });
  });

  it('une source plus faible ne remplace pas une source plus forte', () => {
    const s = createConfigStore(defs);
    s.configure({ http: { timeoutMs: 5 } }, { source: 'core-runtime' });
    s.configure({ http: { timeoutMs: 9 } }, { source: 'env-bridge' });
    expect(s.get().http.timeoutMs).toBe(5);
  });

  it('la source par défaut est core-code', () => {
    const s = createConfigStore(defs);
    s.configure({ paths: { base: '/a' } });
    expect(s.effective().find((e) => e.path === 'paths.base')?.source).toBe('core-code');
  });

  it('refuse la source « default » (réservée)', () => {
    const s = createConfigStore(defs);
    expect(() => s.configure({ paths: { base: '/a' } }, { source: 'default' as any })).toThrow(/réservée/);
  });
});

describe('validation', () => {
  it('refuse une clé inconnue en listant les clés valides', () => {
    const s = createConfigStore(defs);
    expect(() => s.configure({ paths: { nope: 1 } } as any)).toThrow(/\[egen\].*paths\.nope.*paths\.base/s);
    expect(() => s.configure({ inconnu: 1 } as any)).toThrow(/inconnu/);
  });

  it('est atomique : rien n’est appliqué si une clé est invalide', () => {
    const s = createConfigStore(defs);
    expect(() => s.configure({ paths: { base: '/ok' }, http: { timeoutMs: 'x' } } as any)).toThrow();
    expect(s.get().paths.base).toBe('/base');
  });

  it('contrôle le type, la nullité, les bornes et les énumérations', () => {
    const s = createConfigStore(defs);
    expect(() => s.configure({ paths: { base: 3 } } as any)).toThrow(/string/);
    expect(() => s.configure({ http: { header: null } })).not.toThrow();
    expect(s.get().http.header).toBeNull();
    expect(() => s.configure({ paths: { base: null } } as any)).toThrow();
    expect(() => s.configure({ http: { timeoutMs: -1 } })).toThrow(/>=/);
    expect(() => s.configure({ http: { timeoutMs: 99999 } })).toThrow(/<=/);
    expect(() => s.configure({ http: { timeoutMs: NaN } })).toThrow();
    expect(() => s.configure({ logging: { level: 'bruyant' } } as any)).toThrow(/silent/);
    expect(() => s.configure({ i18n: { locales: ['fr', 3] } } as any)).toThrow();
    expect(() => s.configure({ http: { extraHeaders: { a: 1 } } } as any)).toThrow();
  });

  it('traite une clé « record » comme une feuille, pas comme un sous-arbre', () => {
    const s = createConfigStore(defs);
    s.configure({ http: { extraHeaders: { 'X-A': '1', 'X-B': '2' } } });
    expect(s.get().http.extraHeaders).toEqual({ 'X-A': '1', 'X-B': '2' });
  });

  it('copie les valeurs reçues (pas de partage de référence)', () => {
    const s = createConfigStore(defs);
    const locales = ['fr', 'en'];
    s.configure({ i18n: { locales } });
    locales.push('es');
    expect(s.get().i18n.locales).toEqual(['fr', 'en']);
  });

  it('refuse des définitions incohérentes à la création', () => {
    expect(() => createConfigStore([defs[0], defs[0]])).toThrow(/doublon/);
    expect(() =>
      createConfigStore([
        { ...defs[0], path: 'a' },
        { ...defs[0], path: 'a.b' },
      ]),
    ).toThrow(/préfixe/);
    expect(() => createConfigStore([{ ...defs[0], default: 5 }])).toThrow();
  });
});

describe('verrouillage (C4)', () => {
  it('accepte tout avant le verrouillage, refuse les clés statiques après, accepte les dynamiques', () => {
    const s = createConfigStore(defs);
    s.configure({ paths: { base: '/avant' } });
    s.lock();
    expect(s.isLocked()).toBe(true);
    s.configure({ paths: { base: '/apres' }, flags: { enabled: true } });
    expect(s.get().paths.base).toBe('/avant');
    expect(s.get().flags.enabled).toBe(true);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(String(errorSpy.mock.calls[0][0])).toMatch(/^\[egen\].*paths\.base/);
  });

  it('lock est idempotent', () => {
    const s = createConfigStore(defs);
    s.lock();
    expect(() => s.lock()).not.toThrow();
  });

  it('une clé inconnue lève toujours, même après verrouillage', () => {
    const s = createConfigStore(defs);
    s.lock();
    expect(() => s.configure({ nope: 1 } as any)).toThrow();
  });
});

describe('notifications', () => {
  it('notifie à chaque changement effectif d’une clé dynamique', () => {
    const s = createConfigStore(defs);
    const fn = vi.fn();
    const off = s.onChange('flags.enabled', fn);
    s.configure({ flags: { enabled: true } });
    expect(fn).toHaveBeenCalledWith(true);
    s.configure({ flags: { enabled: true } });
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    s.configure({ flags: { enabled: false } });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('ne notifie pas quand la valeur est masquée par une source plus forte', () => {
    const s = createConfigStore(defs);
    s.configure({ logging: { level: 'error' } }, { source: 'core-code' });
    const fn = vi.fn();
    s.onChange('logging.level', fn);
    s.configure({ logging: { level: 'silent' } }, { source: 'env-bridge' });
    expect(fn).not.toHaveBeenCalled();
  });

  it('isole les erreurs d’un abonné et notifie les autres', () => {
    const s = createConfigStore(defs);
    const bad = vi.fn(() => {
      throw new Error('boom');
    });
    const good = vi.fn();
    s.onChange('flags.enabled', bad);
    s.onChange('flags.enabled', good);
    s.configure({ flags: { enabled: true } });
    expect(good).toHaveBeenCalledWith(true);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('refuse l’abonnement à une clé inconnue', () => {
    const s = createConfigStore(defs);
    expect(() => s.onChange('nope', () => {})).toThrow(/nope/);
  });

  it('une clé statique peut être observée avant le verrouillage', () => {
    const s = createConfigStore(defs);
    const fn = vi.fn();
    s.onChange('paths.base', fn);
    s.configure({ paths: { base: '/n' } });
    expect(fn).toHaveBeenCalledWith('/n');
  });
});

describe('rapport de configuration effective', () => {
  it('liste toutes les clés avec valeur, source et caractère dynamique', () => {
    const s = createConfigStore(defs);
    s.configure({ flags: { enabled: true } }, { source: 'core-runtime' });
    const rep = s.effective();
    expect(rep.map((r) => r.path)).toEqual([...defs.map((d) => d.path)].sort());
    expect(rep.find((r) => r.path === 'flags.enabled')).toEqual({
      path: 'flags.enabled',
      value: true,
      source: 'core-runtime',
      dynamic: true,
    });
    expect(rep.find((r) => r.path === 'paths.base')?.dynamic).toBe(false);
  });
});

describe('set et unset (couche d’une source)', () => {
  it('set pose une valeur par chemin pointé, avec validation et priorité', () => {
    const s = createConfigStore(defs);
    s.set('http.timeoutMs', 42, { source: 'core-runtime' });
    expect(s.get().http.timeoutMs).toBe(42);
    expect(() => s.set('http.timeoutMs', 'x')).toThrow();
    expect(() => s.set('nope.nope', 1)).toThrow(/nope/);
  });

  it('unset retire la valeur d’une source et retombe sur la source inférieure puis le défaut', () => {
    const s = createConfigStore(defs);
    s.set('http.timeoutMs', 10, { source: 'env-bridge' });
    s.set('http.timeoutMs', 20, { source: 'core-code' });
    s.unset('http.timeoutMs', 'core-code');
    expect(s.get().http.timeoutMs).toBe(10);
    s.unset('http.timeoutMs', 'env-bridge');
    expect(s.get().http.timeoutMs).toBe(1000);
    expect(s.effective().find((e) => e.path === 'http.timeoutMs')?.source).toBe('default');
  });

  it('unset notifie seulement si la valeur effective change', () => {
    const s = createConfigStore(defs);
    const fn = vi.fn();
    s.onChange('flags.enabled', fn);
    s.set('flags.enabled', true, { source: 'core-code' });
    s.set('flags.enabled', true, { source: 'env-bridge' });
    fn.mockClear();
    s.unset('flags.enabled', 'env-bridge'); // masquée par core-code : aucun changement
    expect(fn).not.toHaveBeenCalled();
    s.unset('flags.enabled', 'core-code'); // retombe sur le défaut false
    expect(fn).toHaveBeenCalledWith(false);
  });

  it('unset est sans effet si la source n’avait rien posé, et refuse les clés inconnues et la source « default »', () => {
    const s = createConfigStore(defs);
    expect(() => s.unset('flags.enabled', 'core-code')).not.toThrow();
    expect(() => s.unset('nope', 'core-code')).toThrow(/nope/);
    expect(() => s.unset('flags.enabled', 'default' as any)).toThrow(/réservée/);
  });

  it('unset d’une clé statique après verrouillage est refusé et journalisé', () => {
    const s = createConfigStore(defs);
    s.set('paths.base', '/a', { source: 'env-bridge' });
    s.lock();
    s.unset('paths.base', 'env-bridge');
    expect(s.get().paths.base).toBe('/a');
    expect(errorSpy).toHaveBeenCalledTimes(1);
  });
});
