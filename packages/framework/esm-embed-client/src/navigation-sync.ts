import { isInternalPath } from '@egen-civitas/esm-embed-protocol';

/** Ce que `bindNavigation` attend de l'app : ses pages, vues par son propre routeur. Rien du protocole n'y apparaît. */
export interface NavigationAdapter {
  /** Chemin interne de la page affichée (`/…`, requête incluse). */
  current(): string;

  /**
   * Chemin que le Core demande à l'ouverture (URL chargée dans l'iframe : lien partagé, actualisation, favori).
   * Défaut : `current()`. À fournir quand la page se décide AVANT le routeur (hash de l'URL, paramètre…).
   */
  initial?(): string;

  /** Affiche `path` (routeur de l'app). N'est appelé que pour un chemin interne, connu, et différent de la page affichée. */
  go(path: string): void;

  /**
   * S'abonne aux changements de page DE L'APP (clic, retour, redirection) : appeler `notify()` après chacun.
   * Retourne le désabonnement.
   */
  watch(notify: () => void): () => void;

  /** `path` désigne-t-il une page de l'app ? Faux : page introuvable, le Core affiche SA 404. Défaut : oui. */
  isKnown?(path: string): boolean;

  /**
   * Page réellement affichée pour `path` : identité par défaut. À fournir quand certaines pages ne s'ouvrent pas
   * par lien (état requis) : retourner la page de repli. Le Core est alors corrigé avec le chemin effectif.
   */
  resolve?(path: string): string;

  /** Titre de la page affichée (annoncé au Core avec le chemin). */
  title?(): string | undefined;
}

/** Surface minimale du client dont dépend la synchronisation (testable sans hôte). */
export interface NavigationHandle {
  connected: boolean;
  has(capability: 'navigation'): boolean;
  navigation: {
    report(path: string, opts?: { replace?: boolean; title?: string }): Promise<void>;
    notFound(path?: string): Promise<void>;
    onGoto(cb: (msg: { path: string; seq: number }) => void): Promise<() => void>;
  };
}

const noop = () => undefined;
const swallow = () => undefined;
const TITLE_MAX = 300;

/**
 * Synchronise la navigation de l'app avec celle du Core, dans les DEUX sens, avec une seule logique pour toutes les apps :
 *
 * - **app → Core** : à l'ouverture puis à chaque changement de page (`watch`), la page courante est annoncée
 *   (`navigation.report`) ; le Core la reflète dans son URL (actualisation, retour/avance, lien partageable) ;
 * - **Core → app** : l'URL ouverte (`initial`) puis chaque `goto` (retour/avance, lien) est appliqué avec le routeur de
 *   l'app (`go`), jamais pour un chemin non interne ;
 * - **page introuvable** : un chemin que l'app ne connaît pas (`isKnown`) n'affiche pas de 404 locale, il est signalé
 *   (`navigation.notFound`) et le Core affiche la sienne ;
 * - **pas d'écho** : une page demandée par le Core n'est pas ré-annoncée au Core ; deux annonces identiques de suite
 *   n'en font qu'une ;
 * - **correction** : si l'app affiche une autre page que celle demandée (`resolve`), le Core est corrigé (remplacement
 *   de l'entrée d'historique, sans empiler).
 *
 * Sans hôte ou sans la capacité `navigation` : ne fait rien. Retourne la fonction d'arrêt.
 */
export async function bindNavigation(egen: NavigationHandle, adapter: NavigationAdapter): Promise<() => void> {
  if (!egen.connected || !egen.has('navigation')) return noop;

  const known = (path: string) => (adapter.isKnown ? adapter.isKnown(path) : true);
  const effective = (path: string) => {
    const resolved = adapter.resolve ? adapter.resolve(path) : path;
    return isInternalPath(resolved) ? resolved : adapter.current();
  };
  let stopped = false;
  let last: string | null = null;

  /** Annonce `path` (par défaut la page affichée) ; une page tout juste ouverte est annoncée explicitement : le routeur peut être asynchrone. */
  const announce = (replace: boolean, path: string = adapter.current()) => {
    if (stopped) return;
    if (!isInternalPath(path) || (path === last && !replace)) return;
    last = path;
    const title = adapter.title?.()?.slice(0, TITLE_MAX);
    const opts: { replace?: boolean; title?: string } = {};
    if (replace) opts.replace = true;
    if (title) opts.title = title;
    void egen.navigation.report(path, Object.keys(opts).length ? opts : undefined).catch(swallow);
  };

  /** Applique une page demandée par le Core ; `replace` : le Core est corrigé si l'app affiche autre chose. */
  const open = (requested: string, replace: boolean) => {
    if (!isInternalPath(requested)) return;
    if (!known(requested)) {
      void egen.navigation.notFound(requested).catch(swallow);
      return;
    }
    const target = effective(requested);
    if (target !== adapter.current()) {
      last = target; // le Core connaît déjà cette page : pas d'écho en retour
      adapter.go(target);
    }
    if (replace || target !== requested) announce(true, target);
  };

  open(adapter.initial ? adapter.initial() : adapter.current(), true);
  const unwatch = adapter.watch(() => announce(false));
  const unsubscribeGoto = await egen.navigation.onGoto(({ path }) => open(path, false));

  return () => {
    stopped = true;
    unwatch();
    unsubscribeGoto();
  };
}
