/** Aides DOM communes à la perception et à la résolution des cibles. */

export const SKIPPED_TAGS: ReadonlySet<string> = new Set([
  'script',
  'style',
  'template',
  'noscript',
  'head',
  'meta',
  'link',
  'title',
]);

/**
 * Ce que le moteur dessine lui-même (curseur, halos, commentaires, voile de verrouillage). Il est
 * invisible pour la perception, la recherche de cibles, la stabilité et le recouvrement.
 */
export const OVERLAY_SELECTOR = '[data-agent-overlay]';

export const clean = (text: string | null | undefined, max: number): string =>
  (text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Enfants d'un élément, y compris ceux de son arbre d'ombre ouvert. */
export function childrenOf(element: Element): Element[] {
  const host = (element as Element & { shadowRoot: ShadowRoot | null }).shadowRoot;
  return [...Array.from(host ? host.children : []), ...Array.from(element.children)];
}

export function isDisabled(element: Element): boolean {
  if ((element as HTMLButtonElement).disabled === true) return true;
  if (element.getAttribute('aria-disabled') === 'true') return true;
  try {
    if (element.matches(':disabled')) return true;
  } catch {
    // sélecteur non pris en charge : les cas ci-dessus et le fieldset suffisent
  }
  return Boolean(element.closest('fieldset[disabled]'));
}

/** Vrai si l'élément retire toute sa branche de l'écran ou de l'arbre d'accessibilité. */
export function hidesBranch(element: Element, view: Window): boolean {
  if ((element as HTMLElement).hidden || element.getAttribute('aria-hidden') === 'true') return true;
  if (element.hasAttribute('inert')) return true;
  return view.getComputedStyle(element).display === 'none';
}

export function isRenderedStyle(element: Element, view: Window): boolean {
  const { visibility } = view.getComputedStyle(element);
  return visibility !== 'hidden' && visibility !== 'collapse';
}
