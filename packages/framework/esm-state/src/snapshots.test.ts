// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearSnapshots, loadSnapshot, removeSnapshot, saveSnapshot, setSnapshotScope } from './snapshots';

beforeEach(() => {
  setSnapshotScope(null);
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('instantanés d’état', () => {
  it('sans utilisateur, rien n’est lu ni écrit', () => {
    expect(saveSnapshot('k', 1)).toBe(false);
    expect(loadSnapshot('k')).toBeUndefined();
  });

  it('sauve et restaure, par version et par onglet ou durablement', () => {
    setSnapshotScope('u1');
    saveSnapshot('notes', { a: 1 }, { version: 2 });
    saveSnapshot('prefs', 'x', { durable: true });
    expect(loadSnapshot('notes', { version: 2 })).toEqual({ a: 1 });
    expect(loadSnapshot('notes', { version: 3 })).toBeUndefined();
    expect(window.localStorage.length).toBe(1);
    expect(loadSnapshot('prefs', { durable: true })).toBe('x');
    removeSnapshot('notes');
    expect(loadSnapshot('notes', { version: 2 })).toBeUndefined();
  });

  it('un autre utilisateur n’hérite de rien, et la déconnexion efface tout', () => {
    setSnapshotScope('u1');
    saveSnapshot('k', 'privé');
    setSnapshotScope('u2');
    expect(loadSnapshot('k')).toBeUndefined();
    expect(window.sessionStorage.length).toBe(0);
    saveSnapshot('k', 'deux', { durable: true });
    setSnapshotScope(null);
    expect(window.localStorage.length).toBe(0);
    setSnapshotScope('u2');
    clearSnapshots();
    expect(loadSnapshot('k', { durable: true })).toBeUndefined();
  });

  it('refuse un état trop gros ou illisible', () => {
    setSnapshotScope('u1');
    expect(saveSnapshot('gros', 'x'.repeat(300_000))).toBe(false);
    window.sessionStorage.setItem('egen:snapshot:u1:cassé', '{pas du json');
    expect(loadSnapshot('cassé')).toBeUndefined();
  });
});
