import { describe, expect, it } from 'vitest';
import { expandIntentPath } from './intents.js';

describe('expandIntentPath', () => {
  it('remplace les paramètres et encode les valeurs', () => {
    expect(expandIntentPath('/dossiers/:id', { id: 42 })).toEqual({ ok: true, path: '/dossiers/42', ignored: [] });
    expect(expandIntentPath('/a/:x/b/:y', { x: 'u v', y: 'é' })).toEqual({ ok: true, path: '/a/u%20v/b/%C3%A9', ignored: [] });
  });

  it('une valeur ne sort jamais de son segment (/, ?, #, ..)', () => {
    const r = expandIntentPath('/dossiers/:id', { id: '../admin?x=1#h' });
    expect(r).toEqual({ ok: true, path: '/dossiers/..%2Fadmin%3Fx%3D1%23h', ignored: [] });
  });

  it('chemin sans paramètre : inchangé ; paramètres en trop : ignorés', () => {
    expect(expandIntentPath('/dossiers', { id: 1 })).toEqual({ ok: true, path: '/dossiers', ignored: ['id'] });
    expect(expandIntentPath('/dossiers')).toEqual({ ok: true, path: '/dossiers', ignored: [] });
  });

  it.each([[{}], [{ id: '' }], [{ id: null }], [{ id: {} }], [{ id: NaN }], [{ id: true }]])('paramètre manquant ou de type refusé : %j', (p) => {
    expect(expandIntentPath('/dossiers/:id', p as Record<string, unknown>)).toMatchObject({ ok: false });
  });

  it('un paramètre hérité du prototype n’est pas une valeur', () => {
    expect(expandIntentPath('/x/:constructor', {})).toMatchObject({ ok: false });
  });

  it('gabarit non interne : refusé', () => {
    for (const t of ['dossiers/:id', '//evil.example/:id', '/javascript:alert(1)', '']) expect(expandIntentPath(t, { id: 1 })).toMatchObject({ ok: false });
  });
});

describe('expandIntentPath — paramètres de requête (liste fermée)', () => {
  const Q = ['onglet', 'page'];

  it('seuls les noms listés passent, dans l’ordre de la liste, encodés', () => {
    expect(expandIntentPath('/dossiers/:id', { id: 7, page: 2, onglet: 'a b&c=d' }, Q)).toEqual({ ok: true, path: '/dossiers/7?onglet=a%20b%26c%3Dd&page=2', ignored: [] });
  });

  it('les paramètres non listés sont écartés et signalés (jamais dans l’adresse)', () => {
    const r = expandIntentPath('/dossiers/:id', { id: 7, onglet: 'x', token: 'secret', autre: 1 }, Q);
    expect(r).toEqual({ ok: true, path: '/dossiers/7?onglet=x', ignored: ['token', 'autre'] });
  });

  it('paramètre listé absent, null ou undefined : omis ; type refusé : erreur', () => {
    expect(expandIntentPath('/d', {}, Q)).toEqual({ ok: true, path: '/d', ignored: [] });
    expect(expandIntentPath('/d', { onglet: null, page: undefined }, Q)).toEqual({ ok: true, path: '/d', ignored: ['onglet', 'page'] });
    for (const v of [{}, true, NaN, '']) expect(expandIntentPath('/d', { onglet: v }, Q)).toMatchObject({ ok: false });
  });

  it('requête déjà présente dans le gabarit : suite avec « & » ; fragment conservé à la fin', () => {
    expect(expandIntentPath('/d?vue=liste#haut', { onglet: 'x' }, Q)).toEqual({ ok: true, path: '/d?vue=liste&onglet=x#haut', ignored: [] });
    expect(expandIntentPath('/d#haut', { onglet: 'x' }, Q)).toEqual({ ok: true, path: '/d?onglet=x#haut', ignored: [] });
  });

  it('un nom listé hérité du prototype n’est pas une valeur', () => {
    expect(expandIntentPath('/d', {}, ['constructor'])).toEqual({ ok: true, path: '/d', ignored: [] });
  });

  it('une valeur ne casse jamais la requête (=, &, #, retours à la ligne)', () => {
    const r = expandIntentPath('/d', { onglet: 'a=1&b=2#x\n' }, Q);
    expect(r).toEqual({ ok: true, path: '/d?onglet=a%3D1%26b%3D2%23x%0A', ignored: [] });
  });
});

