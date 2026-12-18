/**
 * Voile de verrouillage de la saisie [PROPOSITION §13.7, désactivé par défaut] : pendant une action
 * brève, un voile transparent capte les pointeurs pour que l'utilisateur ne perturbe pas le geste.
 * Les gestes du moteur ne passent pas par lui (ils sont envoyés directement aux éléments) ; il
 * est invisible pour la perception et le recouvrement (`data-agent-overlay`). Les commandes de
 * l'utilisateur sur l'agent (Arrêter…) doivent être posées **au-dessus** (z-index supérieur).
 */
export const DEFAULT_VEIL_Z_INDEX = 2_147_483_000;

export interface InputLock {
  release(): void;
}

const SWALLOWED = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'contextmenu',
  'touchstart',
  'touchmove',
  'wheel',
];

export function lockInput(doc: Document, zIndex = DEFAULT_VEIL_Z_INDEX): InputLock {
  const veil = doc.createElement('div');
  veil.setAttribute('data-agent-overlay', 'input-lock');
  veil.setAttribute('aria-hidden', 'true');
  Object.assign(veil.style, {
    position: 'fixed',
    inset: '0',
    zIndex: String(zIndex),
    background: 'transparent',
    pointerEvents: 'auto',
    touchAction: 'none',
    cursor: 'default',
  });
  const stop = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
  };
  for (const type of SWALLOWED) veil.addEventListener(type, stop, { passive: false });
  doc.body.appendChild(veil);
  return {
    release() {
      veil.remove();
    },
  };
}
