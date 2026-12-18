/**
 * Éventail des éléments où chercher une cible. Il **ne saute pas** les éléments cachés (on veut
 * pouvoir dire « présent mais masqué ») : il les marque. Il saute les zones interdites à l'agent
 * et ne dépasse jamais `maxNodes`.
 */
import { SKIPPED_TAGS, childrenOf, hidesBranch, isRenderedStyle } from '../perception/dom.js';

export interface PoolItem {
  element: Element;
  /** Caché par lui-même ou par un ancêtre (attribut, `aria-hidden`, `inert`, style). */
  hidden: boolean;
  /** Dans une zone `data-agent-sensitive`. */
  sensitive: boolean;
}

export interface Pool {
  items: PoolItem[];
  /** Vrai si le plafond a coupé le parcours : l'unicité d'un résultat n'est alors pas prouvée. */
  truncated: boolean;
}

export function collectPool(root: Element, view: Window, maxNodes: number): Pool {
  const items: PoolItem[] = [];
  let visited = 0;
  let truncated = false;

  const visit = (element: Element, hiddenAbove: boolean, sensitiveAbove: boolean): void => {
    if (truncated) return;
    if (++visited > maxNodes) {
      truncated = true;
      return;
    }
    if (SKIPPED_TAGS.has(element.tagName.toLowerCase())) return;
    if (element.hasAttribute('data-agent-forbidden') || element.hasAttribute('data-agent-overlay')) return;
    const hidden = hiddenAbove || hidesBranch(element, view) || !isRenderedStyle(element, view);
    const sensitive = sensitiveAbove || element.hasAttribute('data-agent-sensitive');
    items.push({ element, hidden, sensitive });
    // `visibility:hidden` ne se propage pas comme un blocage : un enfant peut se rendre visible.
    const branchHidden = hiddenAbove || hidesBranch(element, view);
    for (const child of childrenOf(element)) visit(child, branchHidden, sensitive);
  };

  visit(root, false, false);
  return { items, truncated };
}
