import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createServiceRegistry } from './services.js';

interface Greeter {
  greet(name: string): string;
}
const base = (): Greeter => ({ greet: (n) => `bonjour ${n}` });

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => errorSpy.mockRestore());

describe('defineService et getService', () => {
  it('retourne l’implémentation par défaut', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    expect(r.get(token).greet('a')).toBe('bonjour a');
    expect(token.id).toBe('demo');
  });

  it('accepte l’identifiant en chaîne', () => {
    const r = createServiceRegistry();
    r.define('demo', base());
    expect((r.get('demo') as Greeter).greet('b')).toBe('bonjour b');
  });

  it('refuse une implémentation qui n’est pas un objet (fonction, null, primitive)', () => {
    const r = createServiceRegistry();
    expect(() => r.define('f', (() => {}) as any)).toThrow(/objet/);
    expect(() => r.define('n', null as any)).toThrow(/objet/);
    expect(() => r.define('s', 'x' as any)).toThrow(/objet/);
  });

  it('refuse un identifiant vide ou en doublon avec un autre défaut, tolère la même définition', () => {
    const r = createServiceRegistry();
    const impl = base();
    r.define('demo', impl);
    expect(() => r.define('demo', base())).toThrow(/déjà défini/);
    expect(() => r.define('demo', impl)).not.toThrow(); // idempotent : même référence
    expect(() => r.define('', base())).toThrow(/identifiant/);
  });

  it('refuse un service inconnu en listant les identifiants valides', () => {
    const r = createServiceRegistry();
    r.define('a.one', base());
    r.define('b.two', base());
    expect(() => r.get('inconnu')).toThrow(/inconnu.*a\.one.*b\.two/s);
    expect(() => r.override('inconnu', base())).toThrow(/inconnu/);
  });

  it('retourne la même référence tant que rien ne change', () => {
    const r = createServiceRegistry();
    const token = r.define('demo', base());
    expect(r.get(token)).toBe(r.get(token));
  });
});

describe('overrideService : remplacer', () => {
  it('remplace le défaut et l’annulation le restaure', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    const undo = r.override(token, { greet: (n) => `salut ${n}` });
    expect(r.get(token).greet('a')).toBe('salut a');
    undo();
    expect(r.get(token).greet('a')).toBe('bonjour a');
  });

  it('l’annulation est idempotente', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    const undo = r.override(token, { greet: () => 'x' });
    undo();
    expect(() => undo()).not.toThrow();
    expect(r.get(token).greet('a')).toBe('bonjour a');
  });

  it('refuse un remplaçant qui n’est pas un objet, sans toucher à l’état', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    expect(() => r.override(token, null as any)).toThrow(/objet/);
    expect(() => r.override(token, 42 as any)).toThrow(/objet/);
    expect(r.get(token).greet('a')).toBe('bonjour a');
    expect(r.list()[0].overridden).toBe(false);
  });
});

describe('overrideService : envelopper', () => {
  it('une fonction reçoit l’implémentation précédente et peut la déléguer', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    r.override(token, (previous: Greeter) => ({ greet: (n) => previous.greet(n).toUpperCase() }));
    expect(r.get(token).greet('a')).toBe('BONJOUR A');
  });

  it('les enveloppes s’empilent dans l’ordre des appels', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    r.override(token, (p: Greeter) => ({ greet: (n) => `[${p.greet(n)}]` }));
    r.override(token, (p: Greeter) => ({ greet: (n) => `<${p.greet(n)}>` }));
    expect(r.get(token).greet('a')).toBe('<[bonjour a]>');
  });

  it('annuler une couche intermédiaire reconstruit la chaîne', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    const undoA = r.override(token, (p: Greeter) => ({ greet: (n) => `[${p.greet(n)}]` }));
    r.override(token, (p: Greeter) => ({ greet: (n) => `<${p.greet(n)}>` }));
    undoA();
    expect(r.get(token).greet('a')).toBe('<bonjour a>');
  });

  it('un remplacement placé au-dessus d’une enveloppe ignore ce qui est dessous', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    r.override(token, (p: Greeter) => ({ greet: (n) => `[${p.greet(n)}]` }));
    r.override(token, { greet: () => 'neuf' });
    expect(r.get(token).greet('a')).toBe('neuf');
  });

  it('une enveloppe qui lève ou ne retourne pas un objet est refusée, l’état est inchangé', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter>('demo', base());
    expect(() =>
      r.override(token, () => {
        throw new Error('boom');
      }),
    ).toThrow(/boom/);
    expect(() => r.override(token, (() => 'pas un objet') as any)).toThrow(/objet/);
    expect(r.get(token).greet('a')).toBe('bonjour a');
    expect(r.list()[0].overridden).toBe(false);
  });

  it('si une enveloppe échoue lors d’une reconstruction, la couche est ignorée et l’erreur journalisée', () => {
    const r = createServiceRegistry();
    const token = r.define<Greeter & { extra?: () => string }>('demo', base());
    const undoA = r.override(token, (p) => ({ ...p, extra: () => 'x' }));
    r.override(token, (p) => {
      if (!p.extra) throw new Error('dépend de la couche A');
      return { greet: p.greet };
    });
    expect(() => undoA()).not.toThrow(); // l'annulation ne lève jamais
    expect(r.get(token).greet('a')).toBe('bonjour a'); // la couche B, devenue invalide, est ignorée
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe('listServices', () => {
  it('liste les services triés, avec l’état de surcharge et l’auteur de la dernière couche', () => {
    const r = createServiceRegistry();
    r.define('b.two', base());
    const a = r.define('a.one', base());
    expect(r.list()).toEqual([
      { id: 'a.one', overridden: false },
      { id: 'b.two', overridden: false },
    ]);
    const undo = r.override(a, { greet: () => 'x' }, { by: 'noyau' });
    expect(r.list()[0]).toEqual({ id: 'a.one', overridden: true, by: 'noyau' });
    undo();
    expect(r.list()[0]).toEqual({ id: 'a.one', overridden: false });
  });
});
