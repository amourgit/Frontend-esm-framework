import type { NavigationAdapter } from './navigation-sync.js';

/** Surface du `window` dont dépend l'adaptateur (injectable pour les tests). */
export interface HistoryWindow {
  location: { pathname: string; search: string };
  history: { state: unknown; pushState: History['pushState']; replaceState: History['replaceState'] };
  document: { title: string };
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
  dispatchEvent(event: Event): boolean;
  PopStateEvent?: typeof PopStateEvent;
}

export interface HistoryAdapterOptions {
  /** `window` de l'app (défaut : le `window` global). */
  window?: HistoryWindow;
  /**
   * Paramètres de la query-string qui NE définissent PAS la page (zoom, panneau ouvert, curseur…) : les modifier n'est pas
   * une navigation, le Core n'en est pas informé. Ils sont conservés quand le Core demande une page.
   */
  ignoreParams?: string[];
  /** Variante : seuls ces paramètres définissent la page, tous les autres sont ignorés (comme `ignoreParams`). */
  pageParams?: string[];
  /** Titre annoncé avec la page (défaut : `document.title`). */
  title?: () => string | undefined;
  /** Voir `NavigationAdapter.isKnown` / `resolve`. */
  isKnown?: NavigationAdapter['isKnown'];
  resolve?: NavigationAdapter['resolve'];
}

const decodeKey = (pair: string) => {
  const raw = pair.split('=')[0] ?? '';
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw;
  }
};

/** Découpe `?a=1&b=2` en paires brutes, sans les re-encoder (l'ordre et l'encodage de l'app sont conservés). */
const pairs = (search: string): string[] => search.replace(/^\?/, '').split('&').filter(Boolean);

/** Une paire de la query appartient-elle à la page (par opposition aux paramètres ignorés) ? */
function definesPage(pair: string, o: Pick<HistoryAdapterOptions, 'ignoreParams' | 'pageParams'>): boolean {
  const key = decodeKey(pair);
  if (o.pageParams) return o.pageParams.includes(key);
  return !o.ignoreParams?.includes(key);
}

/** Page vue par le Core : chemin + query-string réduite aux paramètres qui définissent la page. */
export function historyPath(win: Pick<HistoryWindow, 'location'>, o: Pick<HistoryAdapterOptions, 'ignoreParams' | 'pageParams'> = {}): string {
  const kept = pairs(win.location.search).filter((p) => definesPage(p, o));
  return `${win.location.pathname}${kept.length ? `?${kept.join('&')}` : ''}`;
}

/**
 * Adaptateur de navigation pour les apps dont le routeur utilise l'API History (`pushState` / `replaceState`) : la page est
 * le chemin ET la query-string (cas de Penpot : `/?screen=workspace&file-id=…`, toujours à la racine, seule la query change).
 *
 * `pushState` et `replaceState` ne déclenchent AUCUN événement du navigateur : pour voir le routeur de l'app changer de page,
 * on observe ces deux méthodes (en laissant leur comportement intact), plus `popstate` pour retour/avance. Dans l'autre sens,
 * un routeur relit son URL sur `popstate` : pour lui ouvrir une page, on remplace l'entrée courante (le Core gère ses propres
 * entrées d'historique, l'app n'en ajoute pas) puis on déclenche cet événement.
 */
export function createHistoryAdapter(options: HistoryAdapterOptions = {}): NavigationAdapter {
  const win = options.window ?? (globalThis as unknown as { window: HistoryWindow }).window;
  const filter = { ignoreParams: options.ignoreParams, pageParams: options.pageParams };

  return {
    current: () => historyPath(win, filter),

    go(path: string) {
      // Les paramètres ignorés (zoom, panneau…) ne font pas partie de la page demandée : on garde ceux de l'app.
      const keptByApp = pairs(win.location.search).filter((p) => !definesPage(p, filter));
      const [base, query = ''] = path.split('?') as [string, string?];
      const merged = [...pairs(query), ...keptByApp.filter((p) => !pairs(query).some((q) => decodeKey(q) === decodeKey(p)))];
      win.history.replaceState(win.history.state, '', `${base}${merged.length ? `?${merged.join('&')}` : ''}`);
      const PopState = win.PopStateEvent ?? PopStateEvent;
      win.dispatchEvent(new PopState('popstate', { state: win.history.state }));
    },

    watch(notify: () => void) {
      const history = win.history;
      const wrap =
        <A extends unknown[]>(original: (...args: A) => void) =>
        function patched(this: unknown, ...args: A) {
          original.apply(this, args);
          notify(); // l'URL est déjà à jour (écriture synchrone) : `current()` lit la nouvelle page
        };
      const originalPush = history.pushState;
      const originalReplace = history.replaceState;
      const push = wrap(originalPush.bind(history)) as History['pushState'];
      const replace = wrap(originalReplace.bind(history)) as History['replaceState'];
      history.pushState = push;
      history.replaceState = replace;
      win.addEventListener('popstate', notify);

      return () => {
        win.removeEventListener('popstate', notify);
        // On ne restitue que si personne n'a re-surchargé la méthode depuis.
        if (history.pushState === push) history.pushState = originalPush;
        if (history.replaceState === replace) history.replaceState = originalReplace;
      };
    },

    title: options.title ?? (() => win.document.title),
    isKnown: options.isKnown,
    resolve: options.resolve,
  };
}
