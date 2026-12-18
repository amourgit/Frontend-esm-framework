/* eslint-disable testing-library/no-container, testing-library/no-node-access, testing-library/no-manual-cleanup, testing-library/prefer-screen-queries, jest-dom/prefer-in-document, jest-dom/prefer-to-have-style */
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { registerComposition, registerPageHost } from '@egen-civitas/esm-extensions';
import { afterEach, describe, expect, it } from 'vitest';
import { setEditMode } from './edit-mode.js';
import { memoryPersistence } from './ports.js';
import { Region } from './react/declare.js';
import { RegionsProvider } from './react/RegionsProvider.js';
import { evaluateRouteRule, normalizePath } from './routes.js';
import { createRegionSystem } from './system.js';

afterEach(() => {
  cleanup();
  setEditMode(false);
});

describe('règles de route', () => {
  it('motifs simples, sans expression régulière', () => {
    expect(evaluateRouteRule({ route: '/notes*' }, '/notes/12')).toBe(true);
    expect(evaluateRouteRule({ route: '/notes*' }, '/agenda')).toBe(false);
    expect(evaluateRouteRule({ notRoute: ['/login*', '/logout*'] }, '/login')).toBe(false);
    expect(evaluateRouteRule({ notRoute: ['/login*'] }, '/home')).toBe(true);
    expect(evaluateRouteRule({ route: '/(a+)+$' }, '/aaaa!')).toBe(false);
    expect(evaluateRouteRule({ route: 3 }, '/x')).toBe(false);
    expect(evaluateRouteRule({ other: true }, '/x')).toBeUndefined();
    expect(normalizePath('/spa/notes', '/spa')).toBe('/notes');
    expect(normalizePath('/spa/notes', '/spa/')).toBe('/notes');
    expect(normalizePath('/spa', '/spa/')).toBe('/');
    expect(normalizePath('/spaghetti', '/spa')).toBe('/spaghetti');
  });

  it('une région à règle de route suit la navigation', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    system.propose('app', { regions: { chrome: { visibility: { rule: { notRoute: '/login*' } } } } });
    await system.setContext({ user: 'u' });
    system.setPath('/home');
    expect(system.resolve().roots.map((n) => n.id)).toEqual(['chrome']);
    system.setPath('/login');
    expect(system.resolve().roots).toEqual([]);
  });
});

describe('règles de route et dimension', () => {
  it('la règle vaut dans toute dimension : le préfixe de la dimension n’entre pas dans le chemin', async () => {
    const win = window as { getEgenSpaBase?: () => string };
    win.getEgenSpaBase = () => '/spa/espace/bibliotheque/';
    try {
      const system = createRegionSystem({ persistence: memoryPersistence() });
      system.propose('app', { regions: { chrome: { visibility: { rule: { notRoute: '/login*' } } } } });
      await system.setContext({ user: 'u' });
      system.setPath('/spa/espace/bibliotheque/home');
      expect(system.resolve().roots.map((n) => n.id)).toEqual(['chrome']);
      system.setPath('/spa/espace/bibliotheque/login');
      expect(system.resolve().roots).toEqual([]);
    } finally {
      delete win.getEgenSpaBase;
    }
  });
});

describe('pages dans les régions', () => {
  it('le nœud permanent d’une page est adopté par sa région et suit ses déplacements', async () => {
    const system = createRegionSystem({ persistence: memoryPersistence() });
    await system.setContext({ user: 'u' });
    const node = document.createElement('div');
    node.id = 'single-spa-application:notes-page-0';
    node.textContent = 'page notes';
    document.body.appendChild(node);
    registerPageHost({ id: 'page:notes', node, app: 'notes', label: 'notes' });
    registerComposition('page:notes', { elements: { 'page:notes': { parent: 'page.principal' } } });
    registerComposition('layout', { regions: { page: {}, 'page.principal': { parent: 'page' }, 'page.autre': { parent: 'page' } } });
    const view = render(
      <RegionsProvider system={system} elementSlot={null}>
        <Region id="page" />
      </RegionsProvider>,
    );
    const inside = (id: string) => view.container.querySelector(`[data-region-id="${id}"]`)!.contains(node);
    expect(inside('page.principal')).toBe(true);

    let result: unknown;
    await act(async () => {
      setEditMode(true);
      await system.edit('user');
      result = system.execute({ type: 'move', kind: 'element', id: 'page:notes', parent: 'page.autre' });
    });
    expect(result).toEqual({ ok: true });
    expect(inside('page.autre')).toBe(true);
    expect(document.getElementById('single-spa-application:notes-page-0')).toBe(node);
    node.remove();
  });
});
