import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getConfig } from '@egen-civitas/esm-config';
import { getService, listServices, overrideService } from '@egen-civitas/esm-runtime-config';
import { egenFetch } from './egen-fetch';
import { refetchCurrentUser, userHasAccess } from './current-user';
import { authorizationService, httpTransportService, sessionService } from './services';

vi.mock('@egen-civitas/esm-navigation', () => ({ clearHistory: vi.fn(), navigate: vi.fn() }));
const mockGetConfig = vi.mocked(getConfig);

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const undos: Array<() => void> = [];
const override: typeof overrideService = ((...args: Parameters<typeof overrideService>) => {
  const undo = overrideService(...args);
  undos.push(undo);
  return undo;
}) as typeof overrideService;

beforeEach(() => {
  mockGetConfig.mockReturnValue(
    Promise.resolve({ redirectAuthFailure: { enabled: false, errors: [], url: '', resolvePromise: false } }),
  );
  window.egenBase = '/egen';
  window.getEgenSpaBase = () => '/egen/';
  window.fetch = vi.fn(() =>
    Promise.resolve(jsonResponse({ authenticated: true, sessionId: 's1', user: { uuid: 'u' } })),
  );
});
afterEach(() => {
  while (undos.length) undos.pop()!();
  // @ts-expect-error Non supprimable normalement
  delete window.egenBase;
  // @ts-expect-error Non supprimable normalement
  delete window.getEgenSpaBase;
});

describe('services du framework (FW-24)', () => {
  it('les trois services sont définis, sans surcharge par défaut', () => {
    const ids = ['authorization', 'http.transport', 'session'];
    const listed = listServices().filter((s) => ids.includes(s.id));
    expect(listed.map((s) => s.id)).toEqual(ids);
    expect(listed.every((s) => !s.overridden)).toBe(true);
  });
});

describe('http.transport', () => {
  it('défaut : appelle window.fetch tel qu’il est au moment de l’appel (les mocks de tests restent valides)', async () => {
    await egenFetch('/egen/x');
    expect(window.fetch).toHaveBeenCalledTimes(1);
    const replaced = vi.fn(() => Promise.resolve(jsonResponse({})));
    window.fetch = replaced;
    await egenFetch('/egen/y');
    expect(replaced).toHaveBeenCalledTimes(1);
  });

  it('remplacement : l’implémentation du Core est appelée à la place de window.fetch', async () => {
    const send = vi.fn(() => Promise.resolve(jsonResponse({ ok: 1 })));
    override(httpTransportService, { fetch: send }, { by: 'test' });
    const res = await egenFetch('/egen/x');
    expect(send).toHaveBeenCalledTimes(1);
    expect(window.fetch).not.toHaveBeenCalled();
    expect(res.data).toEqual({ ok: 1 });
    expect(listServices().find((s) => s.id === 'http.transport')).toEqual({
      id: 'http.transport',
      overridden: true,
      by: 'test',
    });
  });

  it('enveloppe : ajoute un comportement et conserve le défaut', async () => {
    const seen: string[] = [];
    override(httpTransportService, (previous) => ({
      fetch: (url, init) => {
        seen.push(url);
        return previous.fetch(url, { ...init, headers: { ...(init?.headers as object), 'X-Trace': '1' } });
      },
    }));
    await egenFetch('/egen/x');
    expect(seen).toEqual(['/egen/egen/x']); // apiBase + chemin, comme makeUrl
    expect(window.fetch).toHaveBeenCalledTimes(1);
    const init = (window.fetch as any).mock.calls[0][1];
    expect(init.headers['X-Trace']).toBe('1');
  });

  it('annulation : retour au défaut', async () => {
    const send = vi.fn(() => Promise.resolve(jsonResponse({})));
    const undo = override(httpTransportService, { fetch: send });
    undo();
    await egenFetch('/egen/x');
    expect(send).not.toHaveBeenCalled();
    expect(window.fetch).toHaveBeenCalledTimes(1);
  });
});

describe('session', () => {
  it('défaut : lit la session par egenFetch sur le point de terminaison de session', async () => {
    const state = await refetchCurrentUser();
    expect(state.loaded).toBe(true);
    expect(String((window.fetch as any).mock.calls[0][0])).toMatch(/\/session$/);
  });

  it('remplacement : le fournisseur du Core est appelé, window.fetch ne l’est pas', async () => {
    const fetchSession = vi.fn(() =>
      Promise.resolve({ ok: true, status: 200, data: { authenticated: true, sessionId: 'core' } } as any),
    );
    override(sessionService, { fetchSession });
    const state = await refetchCurrentUser();
    expect(fetchSession).toHaveBeenCalledTimes(1);
    expect(window.fetch).not.toHaveBeenCalled();
    expect((state.session as any).sessionId).toBe('core');
  });

  it('enveloppe : transmet les en-têtes de connexion au défaut', async () => {
    const calls: unknown[] = [];
    override(sessionService, (previous) => ({
      fetchSession: (init) => {
        calls.push(init);
        return previous.fetchSession(init);
      },
    }));
    await refetchCurrentUser('alice', 'secret');
    expect(calls).toHaveLength(1);
    expect(window.fetch).toHaveBeenCalledTimes(1);
    expect(((window.fetch as any).mock.calls[0][1].headers as any).Authorization).toMatch(/^Basic /);
  });

  it('annulation : retour au défaut', async () => {
    const fetchSession = vi.fn();
    const undo = override(sessionService, { fetchSession });
    undo();
    await refetchCurrentUser();
    expect(fetchSession).not.toHaveBeenCalled();
  });
});

describe('authorization (droits)', () => {
  const user = { privileges: [{ display: 'View Entities' }], roles: [{ display: 'Clerk' }] } as any;

  it('défaut : privilège exigé et rôle « System Developer » comme super-utilisateur', () => {
    const policy = getService(authorizationService);
    expect(policy.hasPrivilege('View Entities', user)).toBe(true);
    expect(policy.hasPrivilege('Manage', user)).toBe(false);
    expect(policy.hasPrivilege(['View Entities', 'Manage'], user)).toBe(false);
    expect(policy.hasPrivilege(undefined, user)).toBe(true);
    expect(policy.isSuperUser({ roles: [{ display: 'System Developer' }] } as any)).toBe(true);
    expect(policy.isSuperUser(user)).toBe(false);
  });

  it('remplacement : le Core définit son propre super-utilisateur, userHasAccess en tient compte', () => {
    expect(userHasAccess('Manage', user)).toBe(false);
    override(authorizationService, (previous) => ({
      ...previous,
      isSuperUser: (u) => u.roles.some((r) => r.display === 'Clerk'),
    }));
    expect(userHasAccess('Manage', user)).toBe(true);
  });

  it('enveloppe : conserve la règle de privilège par défaut', () => {
    override(authorizationService, (previous) => ({ ...previous, isSuperUser: () => false }));
    expect(userHasAccess('View Entities', user)).toBe(true);
    expect(userHasAccess('Manage', { privileges: [], roles: [{ display: 'System Developer' }] } as any)).toBe(false);
  });

  it('annulation : retour à la règle « System Developer »', () => {
    const undo = override(authorizationService, (previous) => ({ ...previous, isSuperUser: () => false }));
    undo();
    expect(userHasAccess('Manage', { privileges: [], roles: [{ display: 'System Developer' }] } as any)).toBe(true);
  });
});
