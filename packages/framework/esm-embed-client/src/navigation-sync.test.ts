import { describe, expect, it, vi } from 'vitest';
import { bindNavigation, type NavigationAdapter, type NavigationHandle } from './navigation-sync.js';

function fakeHandle(over: { connected?: boolean; granted?: boolean } = {}) {
  let goto: (m: { path: string; seq: number }) => void = () => undefined;
  const unsubscribe = vi.fn();
  const handle: NavigationHandle & { goto: (path: string) => void; unsubscribe: typeof unsubscribe } = {
    connected: over.connected ?? true,
    has: () => over.granted ?? true,
    navigation: {
      report: vi.fn(async () => undefined),
      notFound: vi.fn(async () => undefined),
      onGoto: vi.fn(async (cb) => {
        goto = cb;
        return unsubscribe;
      }),
    },
    goto: (path) => goto({ path, seq: 1 }),
    unsubscribe,
  };
  return handle;
}

/** App factice : un routeur minimal dont la page change par `navigate` (clic) ou `go` (demande du Core). */
function fakeApp(start = '/', over: Partial<NavigationAdapter> = {}) {
  let page = start;
  let notify: () => void = () => undefined;
  const unwatch = vi.fn();
  const adapter: NavigationAdapter = {
    current: () => page,
    go: vi.fn((p: string) => {
      page = p;
      notify(); // un routeur réel notifie aussi les changements qu'on lui demande
    }),
    watch: (cb) => {
      notify = cb;
      return unwatch;
    },
    ...over,
  };
  return { adapter, unwatch, navigate: (p: string) => { page = p; notify(); }, page: () => page };
}

describe('bindNavigation : sans hôte', () => {
  it('hôte absent ou capacité refusée : aucun appel, aucun abonnement', async () => {
    for (const opts of [{ connected: false }, { granted: false }]) {
      const egen = fakeHandle(opts);
      const app = fakeApp('/a');
      const stop = await bindNavigation(egen, app.adapter);
      stop();
      expect(egen.navigation.report).not.toHaveBeenCalled();
      expect(egen.navigation.onGoto).not.toHaveBeenCalled();
    }
  });
});

describe('app → Core', () => {
  it('annonce la page d’ouverture (remplacement) puis chaque changement', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/dashboard');
    await bindNavigation(egen, app.adapter);
    expect(egen.navigation.report).toHaveBeenNthCalledWith(1, '/dashboard', { replace: true });
    app.navigate('/projects?id=2');
    expect(egen.navigation.report).toHaveBeenNthCalledWith(2, '/projects?id=2', undefined);
  });

  it('deux notifications pour la même page n’en font qu’une annonce', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/a');
    await bindNavigation(egen, app.adapter);
    app.navigate('/b');
    app.navigate('/b');
    expect(egen.navigation.report).toHaveBeenCalledTimes(2);
  });

  it('titre annoncé avec la page, borné à 300, omis s’il est vide', async () => {
    const egen = fakeHandle();
    let title: string | undefined = 'x'.repeat(500);
    const app = fakeApp('/a', { title: () => title });
    await bindNavigation(egen, app.adapter);
    expect((egen.navigation.report as any).mock.calls[0][1].title).toHaveLength(300);
    title = undefined;
    app.navigate('/b');
    expect((egen.navigation.report as any).mock.calls[1][1]).toBeUndefined();
  });

  it('une annonce refusée par le Core n’interrompt jamais l’app', async () => {
    const egen = fakeHandle();
    (egen.navigation.report as any).mockRejectedValue(new Error('RATE_LIMITED'));
    const app = fakeApp('/a');
    await bindNavigation(egen, app.adapter);
    expect(() => app.navigate('/b')).not.toThrow();
  });
});

describe('Core → app', () => {
  it('ouverture sur un lien : la page demandée est affichée puis annoncée (remplacement), une seule fois', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/', { initial: () => '/create' });
    await bindNavigation(egen, app.adapter);
    expect(app.adapter.go).toHaveBeenCalledWith('/create');
    expect(egen.navigation.report).toHaveBeenCalledTimes(1);
    expect(egen.navigation.report).toHaveBeenCalledWith('/create', { replace: true });
  });

  it('goto du Core (retour/avance) : la page est affichée, sans écho vers le Core', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/a');
    await bindNavigation(egen, app.adapter);
    egen.goto('/b');
    expect(app.page()).toBe('/b');
    expect(app.adapter.go).toHaveBeenCalledTimes(1);
    expect(egen.navigation.report).toHaveBeenCalledTimes(1); // l'annonce d'ouverture seulement : le Core connaît /b
  });

  it('goto vers la page déjà affichée : rien à faire', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/a');
    await bindNavigation(egen, app.adapter);
    egen.goto('/a');
    expect(app.adapter.go).not.toHaveBeenCalled();
    expect(egen.navigation.report).toHaveBeenCalledTimes(1);
  });

  it.each(['https://evil.example', '//evil.example', 'javascript:alert(1)', '/a\\b', '', 'relatif'])('chemin non interne %j : ignoré', async (bad) => {
    const egen = fakeHandle();
    const app = fakeApp('/a');
    await bindNavigation(egen, app.adapter);
    egen.goto(bad);
    expect(app.adapter.go).not.toHaveBeenCalled();
    expect(egen.navigation.notFound).not.toHaveBeenCalled();
  });

  it('la page demandée se décide avant le routeur (routeur asynchrone) : annoncée explicitement, pas l’ancienne', async () => {
    const egen = fakeHandle();
    let page = '/';
    const adapter: NavigationAdapter = { current: () => page, initial: () => '/wallet', go: vi.fn(), watch: () => () => undefined };
    await bindNavigation(egen, adapter);
    expect(adapter.go).toHaveBeenCalledWith('/wallet');
    expect(page).toBe('/'); // le routeur n'a pas encore changé
    expect(egen.navigation.report).toHaveBeenCalledWith('/wallet', { replace: true });
  });
});

describe('page introuvable : déléguée au Core', () => {
  const known = (p: string) => ['/', '/a', '/b'].includes(p.split('?')[0]);

  it('à l’ouverture : signalée, rien d’annoncé, aucune navigation', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/', { initial: () => '/inconnu', isKnown: known });
    await bindNavigation(egen, app.adapter);
    expect(egen.navigation.notFound).toHaveBeenCalledWith('/inconnu');
    expect(egen.navigation.report).not.toHaveBeenCalled();
    expect(app.adapter.go).not.toHaveBeenCalled();
  });

  it('sur un goto : signalée, l’app reste où elle est', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/a', { isKnown: known });
    await bindNavigation(egen, app.adapter);
    egen.goto('/n-existe-pas?x=1');
    expect(egen.navigation.notFound).toHaveBeenCalledWith('/n-existe-pas?x=1');
    expect(app.page()).toBe('/a');
  });

  it('une page connue ne sollicite jamais la 404 du Core', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/a', { isKnown: known });
    await bindNavigation(egen, app.adapter);
    egen.goto('/b');
    expect(egen.navigation.notFound).not.toHaveBeenCalled();
  });
});

describe('pages qui ne s’ouvrent pas par lien (resolve) : le Core est corrigé', () => {
  const resolve = (p: string) => (p === '/appearance' ? '/' : p);

  it('à l’ouverture sur une page de repli : affichée et annoncée avec le chemin effectif', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/', { initial: () => '/appearance', resolve });
    await bindNavigation(egen, app.adapter);
    expect(app.adapter.go).not.toHaveBeenCalled(); // déjà sur le repli
    expect(egen.navigation.report).toHaveBeenCalledWith('/', { replace: true });
  });

  it('sur un goto : l’app ne bouge pas et le Core est corrigé par un remplacement', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/create', { resolve: (p) => (p === '/appearance' ? '/create' : p) });
    await bindNavigation(egen, app.adapter);
    (egen.navigation.report as any).mockClear();
    egen.goto('/appearance');
    expect(app.adapter.go).not.toHaveBeenCalled();
    expect(egen.navigation.report).toHaveBeenCalledWith('/create', { replace: true });
  });
});

describe('arrêt', () => {
  it('désabonne l’app et le Core, et plus rien n’est annoncé', async () => {
    const egen = fakeHandle();
    const app = fakeApp('/a');
    const stop = await bindNavigation(egen, app.adapter);
    stop();
    expect(app.unwatch).toHaveBeenCalled();
    expect(egen.unsubscribe).toHaveBeenCalled();
    app.navigate('/b');
    expect(egen.navigation.report).toHaveBeenCalledTimes(1);
  });
});
