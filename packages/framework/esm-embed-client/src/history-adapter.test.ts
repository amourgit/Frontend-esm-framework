import { describe, expect, it, vi } from 'vitest';
import { createHistoryAdapter, historyPath, type HistoryWindow } from './history-adapter.js';
import { bindNavigation, type NavigationHandle } from './navigation-sync.js';

/**
 * `window` fidèle sur le point qui compte : `pushState`/`replaceState` écrivent l'URL SANS déclencher le moindre
 * événement ; `popstate` n'est émis que par le navigateur ou à la main.
 */
function fakeWindow(url = 'https://penpot.exemple.org/?screen=dashboard-projects&team-id=t1') {
  let current = new URL(url);
  const entries = [current.href];
  const listeners = new Set<() => void>();
  const win = {
    location: {
      get pathname() { return current.pathname; },
      get search() { return current.search; },
    },
    document: { title: 'Penpot' },
    history: {
      state: null as unknown,
      pushState(state: unknown, _t: string, target?: string | URL | null) {
        current = new URL(String(target), current);
        this.state = state;
        entries.push(current.href);
      },
      replaceState(state: unknown, _t: string, target?: string | URL | null) {
        current = new URL(String(target), current);
        this.state = state;
        entries[entries.length - 1] = current.href;
      },
    },
    PopStateEvent: class { constructor(public type: string, public init?: { state?: unknown }) {} } as unknown as typeof PopStateEvent,
    addEventListener: (_t: string, fn: () => void) => void listeners.add(fn),
    removeEventListener: (_t: string, fn: () => void) => void listeners.delete(fn),
    dispatchEvent: (_e: Event) => (listeners.forEach((fn) => fn()), true),
    entries,
    listeners,
    url: () => current.pathname + current.search,
  };
  return win as unknown as HistoryWindow & { entries: string[]; listeners: Set<() => void>; url: () => string; history: typeof win.history };
}

describe('historyPath : la page = chemin + query-string', () => {
  it('Penpot : toujours à la racine, seule la query change', () => {
    const w = fakeWindow('https://penpot.exemple.org/?screen=workspace&team-id=t1&file-id=f1&page-id=p1');
    expect(historyPath(w)).toBe('/?screen=workspace&team-id=t1&file-id=f1&page-id=p1');
    expect(historyPath(fakeWindow('https://x.org/app/projets'))).toBe('/app/projets');
  });

  it('ignoreParams : les paramètres qui ne définissent pas la page sont écartés, ordre et encodage conservés', () => {
    const w = fakeWindow('https://x.org/?screen=workspace&zoom=1.5&file-id=a%20b&panel=layers');
    expect(historyPath(w, { ignoreParams: ['zoom', 'panel'] })).toBe('/?screen=workspace&file-id=a%20b');
  });

  it('pageParams : seuls ces paramètres définissent la page', () => {
    const w = fakeWindow('https://x.org/?screen=workspace&zoom=1.5&file-id=f1&panel=layers');
    expect(historyPath(w, { pageParams: ['screen', 'file-id'] })).toBe('/?screen=workspace&file-id=f1');
    expect(historyPath(w, { pageParams: [] })).toBe('/');
  });

  it('le nom des paramètres est comparé décodé', () => {
    expect(historyPath(fakeWindow('https://x.org/?my%20zoom=3&a=1'), { ignoreParams: ['my zoom'] })).toBe('/?a=1');
  });
});

describe('watch : observer le routeur de l’app (écritures silencieuses)', () => {
  it('pushState, replaceState et popstate préviennent, après l’écriture de l’URL', () => {
    const w = fakeWindow();
    const seen: string[] = [];
    const adapter = createHistoryAdapter({ window: w });
    adapter.watch(() => seen.push(adapter.current()));
    w.history.pushState(null, '', '/?screen=workspace&team-id=t1&file-id=f1');
    w.history.replaceState(null, '', '/?screen=workspace&team-id=t1&file-id=f2');
    w.dispatchEvent(new Event('popstate'));
    expect(seen).toEqual(['/?screen=workspace&team-id=t1&file-id=f1', '/?screen=workspace&team-id=t1&file-id=f2', '/?screen=workspace&team-id=t1&file-id=f2']);
  });

  it('le routeur de l’app garde les mêmes effets et valeurs : l’observation est transparente', () => {
    const w = fakeWindow();
    createHistoryAdapter({ window: w }).watch(() => undefined);
    w.history.pushState({ k: 1 }, '', '/?screen=viewer');
    expect(w.url()).toBe('/?screen=viewer');
    expect(w.history.state).toEqual({ k: 1 });
    expect(w.entries).toHaveLength(2);
  });

  it('l’arrêt restitue les méthodes d’origine et retire l’écouteur ; il n’écrase pas une surcharge ultérieure', () => {
    const w = fakeWindow();
    const { pushState, replaceState } = w.history;
    const notify = vi.fn();
    const stop = createHistoryAdapter({ window: w }).watch(notify);
    stop();
    expect(w.history.pushState).toBe(pushState);
    expect(w.history.replaceState).toBe(replaceState);
    expect(w.listeners.size).toBe(0);
    w.history.pushState(null, '', '/?screen=x');
    expect(notify).not.toHaveBeenCalled();

    const stop2 = createHistoryAdapter({ window: w }).watch(notify);
    const other = vi.fn();
    w.history.pushState = other as never;
    stop2();
    expect(w.history.pushState).toBe(other);
  });
});

describe('go : ouvrir une page à la demande du Core', () => {
  it('remplace l’entrée courante (aucune entrée en plus) puis déclenche popstate, que le routeur relit', () => {
    const w = fakeWindow();
    const reread = vi.fn();
    w.addEventListener('popstate', () => reread(w.url()));
    createHistoryAdapter({ window: w }).go('/?screen=workspace&team-id=t1&file-id=f9');
    expect(w.entries).toHaveLength(1);
    expect(reread).toHaveBeenCalledExactlyOnceWith('/?screen=workspace&team-id=t1&file-id=f9'); // URL écrite AVANT l’événement
  });

  it('les paramètres ignorés de l’app (zoom, panneau) sont conservés, sauf si la page demandée les fixe', () => {
    const w = fakeWindow('https://x.org/?screen=dashboard&zoom=2&panel=layers');
    const adapter = createHistoryAdapter({ window: w, ignoreParams: ['zoom', 'panel'] });
    adapter.go('/?screen=workspace&file-id=f1');
    expect(w.url()).toBe('/?screen=workspace&file-id=f1&zoom=2&panel=layers');
    adapter.go('/?screen=workspace&file-id=f2&zoom=1');
    expect(w.url()).toBe('/?screen=workspace&file-id=f2&zoom=1&panel=layers');
  });

  it('page sans query : chemin seul', () => {
    const w = fakeWindow('https://x.org/a?x=1');
    createHistoryAdapter({ window: w }).go('/b');
    expect(w.url()).toBe('/b');
  });
});

/** Hôte factice : `bind` réel du SDK au-dessus. */
function handle(): NavigationHandle & { goto: (p: string) => void } {
  let goto: (m: { path: string; seq: number }) => void = () => undefined;
  return {
    connected: true,
    has: () => true,
    navigation: {
      report: vi.fn(async () => undefined),
      notFound: vi.fn(async () => undefined),
      onGoto: vi.fn(async (cb) => ((goto = cb), () => undefined)),
    },
    goto: (path) => goto({ path, seq: 1 }),
  };
}

describe('bout en bout avec navigation.bind : une app qui ne change que sa query-string', () => {
  it('annonce chaque page, applique les goto sans écho, ignore les paramètres hors page', async () => {
    const w = fakeWindow('https://penpot.exemple.org/?screen=dashboard-projects&team-id=t1');
    const egen = handle();
    await bindNavigation(egen, createHistoryAdapter({ window: w, ignoreParams: ['zoom'] }));
    const report = egen.navigation.report as ReturnType<typeof vi.fn>;
    expect(report).toHaveBeenNthCalledWith(1, '/?screen=dashboard-projects&team-id=t1', { replace: true, title: 'Penpot' });

    w.history.pushState(null, '', '/?screen=workspace&team-id=t1&file-id=f1&page-id=p1'); // l'éditeur
    expect(report).toHaveBeenNthCalledWith(2, '/?screen=workspace&team-id=t1&file-id=f1&page-id=p1', { title: 'Penpot' });

    w.history.replaceState(null, '', '/?screen=workspace&team-id=t1&file-id=f1&page-id=p1&zoom=3'); // hors page
    expect(report).toHaveBeenCalledTimes(2);

    egen.goto('/?screen=dashboard-projects&team-id=t1'); // retour du Core
    expect(w.url()).toBe('/?screen=dashboard-projects&team-id=t1&zoom=3');
    expect(report).toHaveBeenCalledTimes(2); // pas d'écho
    expect(w.entries).toHaveLength(2); // l'app n'a pas ajouté d'entrée
  });
});
