/**
 * Un élément trouvé doit être **actionnable** : visible, activé, non recouvert (§13.4). Sinon
 * `NOT_INTERACTABLE`, avec la raison.
 */
import { OVERLAY_SELECTOR, isDisabled } from '../perception/dom.js';

export type NotInteractableReason = 'detached' | 'hidden' | 'disabled' | 'covered';

export interface Covering {
  tag: string;
  /** Vrai si c'est une fenêtre (dialog, modale) qui recouvre. */
  dialog: boolean;
}

export type Actionability =
  | { ok: true; /** Le centre est hors de la fenêtre : défiler avant d'agir. */ needsScroll: boolean }
  | { ok: false; reason: NotInteractableReason; coveredBy?: Covering };

const DIALOG = 'dialog, [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

/**
 * Élément réellement touché en un point, y compris au fond d'un arbre d'ombre. L'affichage du
 * moteur (curseur, voile) est transparent : on regarde ce qu'il y a dessous.
 */
function deepElementFromPoint(doc: Document, x: number, y: number): Element | null {
  const stack = typeof doc.elementsFromPoint === 'function' ? doc.elementsFromPoint(x, y) : [];
  const own = (el: Element): boolean => el.closest(OVERLAY_SELECTOR) !== null;
  let top = stack.length ? (stack.find((el) => !own(el)) ?? null) : doc.elementFromPoint(x, y);
  if (top && own(top)) return null; // pas de pile à consulter : on ne peut rien affirmer sous le voile
  while (top) {
    const inner = (top as Element & { shadowRoot: ShadowRoot | null }).shadowRoot?.elementFromPoint(x, y);
    if (!inner || inner === top) break;
    top = inner;
  }
  return top;
}

/** `outer` contient `inner`, en traversant les arbres d'ombre. */
function composedContains(outer: Element, inner: Element): boolean {
  let node: Node | null = inner;
  while (node) {
    if (node === outer) return true;
    node = node.parentNode ?? (node as ShadowRoot).host ?? null;
  }
  return false;
}

/** Un clic sur l'étiquette d'une case, ou sur un enfant de l'élément, atteint bien l'élément. */
function reaches(element: Element, top: Element): boolean {
  if (composedContains(element, top)) return true;
  const label = top.closest('label');
  return Boolean(label && (label as HTMLLabelElement).control === element);
}

export function checkActionable(
  element: Element,
  options: { document: Document; hidden: boolean; useLayout: boolean },
): Actionability {
  if (!element.isConnected) return { ok: false, reason: 'detached' };
  if (options.hidden) return { ok: false, reason: 'hidden' };
  const rect = element.getBoundingClientRect();
  if (options.useLayout && rect.width === 0 && rect.height === 0) return { ok: false, reason: 'hidden' };
  if (isDisabled(element)) return { ok: false, reason: 'disabled' };
  if (!options.useLayout) return { ok: true, needsScroll: false };

  const view = options.document.defaultView as Window;
  const x = rect.x + rect.width / 2;
  const y = rect.y + rect.height / 2;
  if (x < 0 || y < 0 || x >= view.innerWidth || y >= view.innerHeight) return { ok: true, needsScroll: true };
  const top = deepElementFromPoint(options.document, x, y);
  if (top && !reaches(element, top)) {
    return {
      ok: false,
      reason: 'covered',
      coveredBy: { tag: top.tagName.toLowerCase(), dialog: Boolean(top.closest(DIALOG)) },
    };
  }
  return { ok: true, needsScroll: false };
}
