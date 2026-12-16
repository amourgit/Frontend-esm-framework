/* eslint-disable jest-dom/prefer-to-have-style, jest-dom/prefer-to-have-attribute */
import { describe, expect, it } from 'vitest';
import { applyPageVisibility, createKeepAlive } from './keep-alive';

describe('vie des pages', () => {
  it('`route` : montée seulement sur sa route ; `permanent` : toujours montée', () => {
    const k = createKeepAlive();
    expect(k.isActive('a', false, 'route')).toBe(false);
    expect(k.isActive('a', true, 'route')).toBe(true);
    expect(k.isActive('p', false, 'permanent')).toBe(true);
    expect(k.isShown('p')).toBe(false);
  });

  it('`kept` : reste montée après avoir quitté sa route', () => {
    const k = createKeepAlive();
    expect(k.isActive('a', true, 'kept')).toBe(true);
    expect(k.isActive('a', false, 'kept')).toBe(true);
    expect(k.isShown('a')).toBe(false);
  });

  it('le plafond démonte la moins récemment utilisée, jamais celle qui est affichée', () => {
    const k = createKeepAlive();
    for (const name of ['a', 'b', 'c']) {
      k.isActive(name, true, 'kept', 2);
      k.isActive(name, false, 'kept', 2);
    }
    expect(k.takeEvicted()).toEqual(['a']);
    expect(k.isActive('a', false, 'kept', 2)).toBe(false);
    expect(k.kept()).toEqual(['b', 'c']);
    // Un retour sur `b` la rend la plus récente : la suivante à partir est `c`.
    k.isActive('b', true, 'kept', 2);
    k.isActive('d', true, 'kept', 2);
    expect(k.takeEvicted()).toEqual(['c']);
  });
});

describe('masquage d’une page gardée', () => {
  it('masque, rend inerte et prévient la page, puis la réaffiche', () => {
    const node = document.createElement('div');
    const events: string[] = [];
    node.addEventListener('egen:page-suspend', () => events.push('suspend'));
    node.addEventListener('egen:page-resume', () => events.push('resume'));
    applyPageVisibility(node, false);
    expect(node.style.display).toBe('none');
    expect(node.hasAttribute('inert')).toBe(true);
    applyPageVisibility(node, false);
    applyPageVisibility(node, true);
    expect(node.style.display).toBe('');
    expect(node.hasAttribute('inert')).toBe(false);
    expect(events).toEqual(['suspend', 'resume']);
  });
});
