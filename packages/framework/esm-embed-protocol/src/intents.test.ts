import { describe, expect, it } from 'vitest';
import { expandIntentPath } from './intents.js';

describe('expandIntentPath', () => {
  it('remplace les paramètres et encode les valeurs', () => {
    expect(expandIntentPath('/dossiers/:id', { id: 42 })).toEqual({ ok: true, path: '/dossiers/42' });
    expect(expandIntentPath('/a/:x/b/:y', { x: 'u v', y: 'é' })).toEqual({ ok: true, path: '/a/u%20v/b/%C3%A9' });
  });

  it('une valeur ne sort jamais de son segment (/, ?, #, ..)', () => {
    const r = expandIntentPath('/dossiers/:id', { id: '../admin?x=1#h' });
    expect(r).toEqual({ ok: true, path: '/dossiers/..%2Fadmin%3Fx%3D1%23h' });
  });

  it('chemin sans paramètre : inchangé ; paramètres en trop : ignorés', () => {
    expect(expandIntentPath('/dossiers', { id: 1 })).toEqual({ ok: true, path: '/dossiers' });
    expect(expandIntentPath('/dossiers')).toEqual({ ok: true, path: '/dossiers' });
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
