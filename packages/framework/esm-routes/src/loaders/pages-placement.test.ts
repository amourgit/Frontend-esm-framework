import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RegisteredPageDefinition } from '@egen-civitas/esm-globals';
import { LEGACY_CONTAINER_REGIONS, pageRegion } from './pages.js';

const page = (extra: Record<string, unknown>) =>
  ({ appName: 'app', component: 'c', ...extra }) as RegisteredPageDefinition;

describe('placement des pages', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('une région déclarée l’emporte', () => {
    expect(pageRegion(page({ region: 'notes.zone' }))).toEqual({ parent: 'notes.zone' });
    expect(pageRegion(page({ region: { parent: 'x', order: 2 } }))).toEqual({ parent: 'x', order: 2 });
  });

  it('`region: false` : page de service, aucune région', () => {
    expect(pageRegion(page({ region: false }))).toBeNull();
  });

  it('sans région, le conteneur par défaut devient page.principal', () => {
    expect(pageRegion(page({}))).toEqual({ parent: 'page.principal' });
  });

  it('un ancien conteneur est traduit en région, avec un avertissement une seule fois', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(pageRegion(page({ containerDomId: 'egen-rail-left-container' }))).toEqual({ parent: 'page.rail-gauche' });
    pageRegion(page({ containerDomId: 'egen-rail-left-container' }));
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('un élément du DOM qui porte l’identifiant garde la main', () => {
    const own = document.createElement('div');
    own.id = 'egen-apps-container';
    document.body.appendChild(own);
    expect(pageRegion(page({}))).toBeNull();
  });

  it('un conteneur inconnu n’est pas traduit', () => {
    expect(pageRegion(page({ containerDomId: 'mon-conteneur' }))).toBeNull();
    expect(Object.values(LEGACY_CONTAINER_REGIONS).every((id) => id.startsWith('page.'))).toBe(true);
  });
});
