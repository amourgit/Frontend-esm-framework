import { describe, expect, it, vi } from 'vitest';
// Imports statiques : le chargement du module (lent à froid en CI) n'est pas compté dans le délai du test.
import { getPageHostStore } from '@egen-civitas/esm-extensions';
import { finishRegisteringAllApps, registerApp } from './pages.js';

const apps = vi.hoisted(
  () => new Map<string, { load: () => Promise<any>; active: (l: Location) => boolean }>(),
);
vi.mock('single-spa', () => ({
  registerApplication: (name: string, load: any, active: any) => apps.set(name, { load, active }),
  pathToActiveWhen: (path: string) => (l: Location) => l.pathname.startsWith(path),
  triggerAppChange: vi.fn(),
}));
vi.mock('./load-lifecycles.js', () => ({
  loadLifeCycles: async () => ({ bootstrap: async () => {}, mount: async () => {}, unmount: async () => {} }),
}));

describe('une seule page de contenu montée', () => {
  it('exclusivité, pages de service et nœud présent seulement pendant le montage', async () => {
    window.getEgenSpaBase = () => '/spa/';
    const region = 'page.principal';
    registerApp('a-404', { pages: [{ component: 'root', routeRegex: '^(?!$)', region, fallback: true }] } as never);
    registerApp('b-home', { pages: [{ component: 'root', route: 'home', region, lifecycle: 'kept' }] } as never);
    registerApp('c-logs', { pages: [{ component: 'root', routeRegex: '.*', region: false }] } as never);
    finishRegisteringAllApps();

    const active = (path: string) =>
      [...apps].filter(([, a]) => a.active({ pathname: path, href: `http://x${path}` } as Location)).map(([n]) => n);
    expect(active('/spa/home').sort()).toEqual(['b-home-page-0', 'c-logs-page-0']);
    expect(active('/spa/ailleurs').sort()).toEqual(['a-404-page-0', 'c-logs-page-0']);

    const node = () => document.getElementById('single-spa-application:b-home-page-0')!;
    expect(node().parentElement!.id).toBe('egen-page-hosts');
    expect(document.getElementById('single-spa-application:c-logs-page-0')!.parentElement!.id).toBe('egen-service-hosts');

    const hosts = () => Object.keys(getPageHostStore().getState().hosts);
    expect(hosts()).toEqual([]);
    const page = await apps.get('b-home-page-0')!.load();
    for (const step of page.mount) await step({});
    expect(hosts()).toEqual(['page:b-home-page-0']);
    document.body.appendChild(node()); // adopté par une région
    for (const step of page.unmount) await step({});
    expect(hosts()).toEqual([]);
    expect(node().parentElement!.id).toBe('egen-page-hosts');
  });
});
