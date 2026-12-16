/** Vie des pages à la navigation : `route` (démontée), `kept` (gardée montée, plafonnée), `permanent`. */
export type PageLifecycle = 'route' | 'kept' | 'permanent';

export const DEFAULT_MAX_KEPT = 5;

/**
 * Décide quelles pages restent montées. Pure : le routage lui fournit, page par page, « la route correspond-elle ? ».
 * Une page `kept` qui correspond est marquée récente ; au-delà du plafond, la moins récente qui ne correspond pas
 * est démontée (`evicted`).
 */
export function createKeepAlive() {
  const kept: string[] = []; // de la moins récente à la plus récente
  const shown = new Map<string, boolean>();
  const evicted: string[] = [];

  return {
    /** La page doit-elle être montée ? */
    isActive(name: string, matches: boolean, lifecycle: PageLifecycle = 'route', max = DEFAULT_MAX_KEPT): boolean {
      shown.set(name, matches);
      if (lifecycle === 'permanent') return true;
      if (lifecycle === 'route') return matches;
      const at = kept.indexOf(name);
      if (matches) {
        if (at >= 0) kept.splice(at, 1);
        kept.push(name);
        while (kept.length > max) {
          const victim = kept.find((n) => !shown.get(n));
          if (!victim) break;
          kept.splice(kept.indexOf(victim), 1);
          evicted.push(victim);
        }
        return true;
      }
      return at >= 0;
    },
    /** La route de cette page est-elle celle de l'écran ? (sinon la page montée est masquée) */
    isShown: (name: string) => shown.get(name) ?? false,
    /** Pages démontées par le plafond depuis le dernier appel. */
    takeEvicted: () => evicted.splice(0),
    kept: () => [...kept],
  };
}

export type KeepAlive = ReturnType<typeof createKeepAlive>;

/** Affiche ou masque le nœud d'une page gardée montée, et prévient la page (`suspendre` / `reprendre`). */
export function applyPageVisibility(node: HTMLElement, visible: boolean): void {
  const was = node.dataset.egenPageHidden !== 'true';
  if (visible === was) return;
  node.dataset.egenPageHidden = visible ? 'false' : 'true';
  node.style.display = visible ? '' : 'none';
  if (visible) node.removeAttribute('inert');
  else node.setAttribute('inert', '');
  node.dispatchEvent(new CustomEvent(visible ? 'egen:page-resume' : 'egen:page-suspend'));
}
