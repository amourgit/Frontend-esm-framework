import React from 'react';
import type { RegionSystemState } from '../system.js';
import type { ResolvedTree } from '../tree.js';

// Animations communes à TOUTES les régions (aucune app n'a rien à écrire) : un nœud qui change de place glisse,
// un nœud créé apparaît, un nœud retiré s'efface et le contenant qui reçoit s'illumine.

export const MOTION_MS = 220;
const EASING = 'cubic-bezier(.2,.8,.2,1)';

export const motionAllowed = () =>
  typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** `element.animate` absent (anciens moteurs, tests) ou mouvement réduit : on n'anime pas, tout reste correct. */
export function animate(element: Element, frames: Keyframe[], duration = MOTION_MS): Animation | null {
  if (!motionAllowed() || typeof element.animate !== 'function') return null;
  const animation = element.animate(frames, { duration, easing: EASING });
  animation.id = MOTION_ID;
  // Annuler une animation rejette `finished` : c'est normal, pas une erreur.
  animation.finished?.catch(() => {});
  return animation;
}

const MOTION_ID = 'egen-region-motion';
/** Une animation encore en cours fausserait la mesure d'arrivée : on ne retire que les nôtres. */
const settle = (element: Element) =>
  element
    .getAnimations?.()
    .filter((animation) => animation.id === MOTION_ID)
    .forEach((animation) => animation.cancel());

/** Point de départ imposé (là où l'utilisateur a lâché), prioritaire sur l'ancienne place. */
const origins = new Map<string, DOMRect>();
export const setMotionOrigin = (scope: string, key: string, rect: DOMRect) => origins.set(`${scope}|${key}`, rect);

const escape = (value: string) => value.replace(/["\\]/g, '\\$&');
const keyOf = (element: HTMLElement) =>
  element.dataset.elementId ? `element:${element.dataset.elementId}` : `region:${element.dataset.regionId}`;
const nodesOf = (scope: string) =>
  Array.from(
    document.querySelectorAll<HTMLElement>(
      `[data-region-scope="${escape(scope)}"][data-region-id],[data-region-scope="${escape(scope)}"][data-element-id]`,
    ),
  );

/** Copie inerte : aucun attribut qui la ferait prendre pour une vraie région. */
export function inertClone(source: Element): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  [clone, ...Array.from(clone.querySelectorAll<HTMLElement>('*'))].forEach((node) => {
    Array.from(node.attributes)
      .filter(({ name }) => name === 'id' || /^data-(region|element|selected|hovered|drop)/.test(name))
      .forEach(({ name }) => node.removeAttribute(name));
  });
  clone.setAttribute('aria-hidden', 'true');
  return clone;
}

export function place(node: HTMLElement, rect: DOMRect): void {
  Object.assign(node.style, {
    position: 'fixed',
    boxSizing: 'border-box',
    margin: '0',
    pointerEvents: 'none',
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
}

interface Snapshot {
  rects: Map<string, DOMRect>;
  parents: Map<string, string | null>;
  removed: Array<{ clone: HTMLElement; rect: DOMRect }>;
}

interface Props {
  scope: string;
  tree: ResolvedTree;
  state: RegionSystemState;
}

/**
 * À placer APRÈS le contenu du fournisseur : ses mesures « après » suivent alors le déplacement des éléments.
 * Une classe, car React n'offre qu'à elles la mesure juste AVANT la modification du DOM.
 */
export class LayoutMotion extends React.Component<Props> {
  getSnapshotBeforeUpdate(previous: Props): Snapshot | null {
    const { scope, tree, state } = this.props;
    if (previous.tree === tree) return null;
    // Pendant l'édition (ouverture et fermeture comprises) ; hors édition, seules les régions éphémères bougent.
    const ephemeral = [...tree.index.values(), ...previous.tree.index.values()].some((n) => n.settings.lifetime);
    if (!state.draft && !previous.state.draft && !ephemeral) return null;
    const rects = new Map<string, DOMRect>();
    const parents = new Map<string, string | null>();
    const removed: Snapshot['removed'] = [];
    for (const element of nodesOf(scope)) {
      const key = keyOf(element);
      const rect = element.getBoundingClientRect();
      rects.set(key, rect);
      parents.set(key, previous.tree.index.get(key)?.parent ?? null);
      const parent = previous.tree.index.get(key)?.parent;
      // Seulement le plus haut nœud retiré : son contenu part avec lui.
      if (!tree.index.has(key) && (!parent || tree.index.has(`region:${parent}`))) {
        removed.push({ clone: inertClone(element), rect });
      }
    }
    return { rects, parents, removed };
  }

  componentDidUpdate(_props: Props, _state: unknown, snapshot: Snapshot | null) {
    const { scope, tree } = this.props;
    const own = [...origins.keys()].filter((key) => key.startsWith(`${scope}|`));
    const forget = () => own.forEach((key) => origins.delete(key));
    if (!snapshot) return forget();
    const shift = new Map<Element, { x: number; y: number }>();
    const entered: Element[] = [];
    const receiving = new Set<string>();

    const nodes = nodesOf(scope);
    nodes.forEach(settle);
    // Ordre du document : un contenant est traité avant son contenu, dont on retranche son propre mouvement.
    for (const element of nodes) {
      const key = keyOf(element);
      const before = origins.get(`${scope}|${key}`) ?? snapshot.rects.get(key);
      const after = element.getBoundingClientRect();
      const parent = tree.index.get(key)?.parent ?? null;
      if (parent && (!snapshot.parents.has(key) || snapshot.parents.get(key) !== parent)) receiving.add(parent);

      let above: Element | null = element.parentElement;
      while (above && !shift.has(above) && !entered.includes(above)) above = above.parentElement;
      if (above && entered.includes(above)) continue;
      const inherited = (above && shift.get(above)) || { x: 0, y: 0 };

      if (!before) {
        entered.push(element);
        animate(element, [
          { opacity: 0, scale: '0.85' },
          { opacity: 1, scale: '1' },
        ]);
        continue;
      }
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      const x = dx - inherited.x;
      const y = dy - inherited.y;
      shift.set(element, { x: dx, y: dy });
      const resized = Math.abs(before.width - after.width) > 1 || Math.abs(before.height - after.height) > 1;
      if (Math.abs(x) < 1 && Math.abs(y) < 1 && !resized) continue;
      const size = (rect: DOMRect) =>
        resized
          ? {
              width: `${rect.width}px`,
              height: `${rect.height}px`,
              minWidth: '0px',
              minHeight: '0px',
              flex: '0 0 auto',
            }
          : {};
      animate(element, [
        { translate: `${x}px ${y}px`, ...size(before) },
        { translate: '0px 0px', ...size(after) },
      ]);
    }

    for (const id of receiving) {
      const host = document.querySelector(`[data-region-scope="${escape(scope)}"][data-region-id="${escape(id)}"]`);
      if (host && !entered.includes(host)) {
        animate(
          host,
          [{ boxShadow: 'inset 0 0 0 3px var(--ring,Highlight)' }, { boxShadow: 'inset 0 0 0 0 transparent' }],
          MOTION_MS * 2,
        );
      }
    }

    for (const { clone, rect } of snapshot.removed) {
      if (!motionAllowed()) break;
      place(clone, rect);
      clone.style.zIndex = '1000';
      const fade = animate(clone, [
        { opacity: 1, scale: '1' },
        { opacity: 0, scale: '0.85' },
      ]);
      if (!fade) continue;
      document.body.appendChild(clone);
      fade.onfinish = fade.oncancel = () => clone.remove();
    }
    forget();
  }

  render() {
    return null;
  }
}
