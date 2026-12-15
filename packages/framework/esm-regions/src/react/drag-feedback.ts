// Retour visuel d'un glissement : un « fantôme » qui suit le pointeur, l'emplacement exact d'arrivée et son nom.
import { animate, inertClone, motionAllowed, place } from './motion.js';

/** Largeur maximale du fantôme : au-delà, il masquerait la destination. */
const MAX = { width: 320, height: 120 };

export interface Landing {
  /** Trait d'insertion ou cadre de pose, en coordonnées d'écran. */
  rect: DOMRect;
  shape: 'line' | 'box';
}

export function createDragFeedback(source: Element | null, label: string, start: { x: number; y: number }) {
  const origin = source?.getBoundingClientRect() ?? new DOMRect(start.x - 60, start.y - 18, 120, 36);
  const ghost = document.createElement('div');
  ghost.setAttribute('data-region-ghost', '');
  const width = Math.min(origin.width || 120, MAX.width);
  const height = Math.min(origin.height || 36, MAX.height);
  // Le point saisi reste sous le pointeur, même quand le fantôme est plus petit que la source.
  const grab = {
    x: source && origin.width ? ((start.x - origin.left) / origin.width) * width : width / 2,
    y: source && origin.height ? ((start.y - origin.top) / origin.height) * height : height / 2,
  };
  place(ghost, new DOMRect(start.x - grab.x, start.y - grab.y, width, height));
  if (source) {
    const copy = inertClone(source);
    Object.assign(copy.style, { width: '100%', height: '100%', margin: '0', position: 'static' });
    ghost.appendChild(copy);
  }
  const caption = ghost.appendChild(document.createElement('span'));
  caption.setAttribute('data-region-ghost-label', '');
  caption.textContent = label;
  document.body.appendChild(ghost);
  source?.setAttribute('data-region-source', '');

  let landing: HTMLElement | null = null;
  const rectNow = () => {
    const x = parseFloat(ghost.style.left) || 0;
    const y = parseFloat(ghost.style.top) || 0;
    return new DOMRect(x, y, width, height);
  };

  return {
    move(x: number, y: number) {
      ghost.style.left = `${x - grab.x}px`;
      ghost.style.top = `${y - grab.y}px`;
    },
    /** `null` : aucune destination possible sous le pointeur. */
    show(next: Landing | null, text: string) {
      caption.textContent = text;
      ghost.toggleAttribute('data-refused', !next && text !== label);
      if (!next) {
        landing?.remove();
        landing = null;
        return;
      }
      landing ??= document.body.appendChild(document.createElement('div'));
      landing.setAttribute('data-region-insert', next.shape);
      const { left, top, width: w, height: h } = next.rect;
      Object.assign(landing.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
    },
    /** Rend la place actuelle du fantôme : point de départ de l'animation d'arrivée. */
    accept(): DOMRect {
      const rect = rectNow();
      this.destroy();
      return rect;
    },
    /** Dépôt impossible ou annulé : le fantôme retourne d'où il vient. */
    cancel() {
      const rect = rectNow();
      landing?.remove();
      landing = null;
      source?.removeAttribute('data-region-source');
      const back = motionAllowed()
        ? animate(ghost, [
            { translate: '0px 0px', opacity: 0.9 },
            { translate: `${origin.left - rect.left}px ${origin.top - rect.top}px`, opacity: 0 },
          ])
        : null;
      if (back) back.onfinish = back.oncancel = () => ghost.remove();
      else ghost.remove();
    },
    destroy() {
      landing?.remove();
      landing = null;
      ghost.remove();
      source?.removeAttribute('data-region-source');
    },
  };
}

export type DragFeedback = ReturnType<typeof createDragFeedback>;

export const DRAG_CSS = `
[data-region-ghost]{z-index:1002;opacity:.9;border-radius:.5rem;border:2px solid var(--ring,Highlight);background:color-mix(in srgb,var(--ring,Highlight) 14%,var(--background,Canvas));box-shadow:0 12px 32px rgb(0 0 0/.22);cursor:grabbing}
[data-region-ghost]>*:not([data-region-ghost-label]){overflow:hidden;pointer-events:none}
[data-region-ghost-label]{position:absolute;left:0;top:calc(100% + 6px);padding:.125rem .5rem;border-radius:.375rem;font:600 12px/1.5 system-ui,sans-serif;white-space:nowrap;background:var(--ring,Highlight);color:var(--background,Canvas)}
[data-region-ghost][data-refused]{border-style:dashed;border-color:var(--destructive,#c00)}
[data-region-ghost][data-refused]>[data-region-ghost-label]{background:var(--destructive,#c00);color:#fff}
[data-region-source]{opacity:.35}
[data-region-insert]{position:fixed;z-index:1001;box-sizing:border-box;pointer-events:none;border-radius:4px}
[data-region-insert=line]{background:var(--ring,Highlight);box-shadow:0 0 0 3px color-mix(in srgb,var(--ring,Highlight) 30%,transparent)}
[data-region-insert=box]{border:2px dashed var(--ring,Highlight);background:color-mix(in srgb,var(--ring,Highlight) 14%,transparent)}
@keyframes egen-region-receive{from{outline-offset:-2px;box-shadow:inset 0 0 0 2px color-mix(in srgb,var(--ring,Highlight) 45%,transparent)}to{outline-offset:-5px;box-shadow:inset 0 0 0 6px color-mix(in srgb,var(--ring,Highlight) 15%,transparent)}}
@keyframes egen-region-appear{from{opacity:0}to{opacity:1}}
[data-region-editor-ui][data-region-scope]{animation:egen-region-appear .16s ease-out}
@media (prefers-reduced-motion:no-preference){
[data-region-id][data-region-label],[data-element-id][data-region-label]{transition:background-color .2s,color .2s,border-color .2s,border-radius .2s,box-shadow .2s,opacity .2s,padding .2s,margin .2s,gap .2s,font-size .2s,outline-color .15s}
[data-region-ghost]{transition:left 60ms linear,top 60ms linear}
[data-region-insert]{transition:left .12s ease-out,top .12s ease-out,width .12s ease-out,height .12s ease-out}
[data-drop-target]{animation:egen-region-receive .7s ease-in-out infinite alternate}
}
`;
