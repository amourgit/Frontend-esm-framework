/**
 * Événements produits par le moteur, **marqués** pour ne jamais être pris pour ceux de
 * l'utilisateur (§13.6, §13.7). Un événement synthétique n'est de toute façon jamais « de
 * confiance » (`isTrusted` faux) ; la marque dit en plus **qui** l'a produit.
 *
 * Le symbole est partagé par `Symbol.for` : deux copies du paquet chargées sur la même page se
 * reconnaissent.
 */
export const ENGINE_EVENT: unique symbol = Symbol.for('egen.agent.engine-event') as never;

export function markEngineEvent<T extends Event>(event: T): T {
  (event as unknown as Record<symbol, unknown>)[ENGINE_EVENT] = true;
  return event;
}

export function isEngineEvent(event: Event): boolean {
  return (event as unknown as Record<symbol, unknown>)[ENGINE_EVENT] === true;
}

export interface Modifiers {
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

export const NO_MODIFIERS: Modifiers = { ctrlKey: false, shiftKey: false, altKey: false, metaKey: false };

type Init = Record<string, unknown>;

/** Fabrique d'événements d'une fenêtre donnée (les constructeurs sont ceux de **sa** page). */
export function createEventKit(view: Window) {
  const ctor = (name: string, fallback: string): typeof Event =>
    ((view as unknown as Record<string, typeof Event>)[name] ??
      (view as unknown as Record<string, typeof Event>)[fallback]) as typeof Event;

  /** Crée, marque et envoie ; renvoie vrai si personne n'a annulé l'événement. */
  function fire(constructorName: string, fallback: string, type: string, target: EventTarget, init: Init): boolean {
    const Ctor = ctor(constructorName, fallback);
    const event = markEngineEvent(
      new Ctor(type, { bubbles: true, cancelable: true, composed: true, view, ...init } as EventInit),
    );
    // Certains environnements ignorent `dataTransfer` à la construction : on le rattache.
    const transfer = init.dataTransfer;
    if (transfer && (event as DragEvent).dataTransfer == null) {
      Object.defineProperty(event, 'dataTransfer', { value: transfer });
    }
    return target.dispatchEvent(event);
  }

  return {
    pointer: (type: string, target: EventTarget, init: Init = {}) =>
      fire('PointerEvent', 'MouseEvent', type, target, {
        pointerId: 1,
        pointerType: 'mouse',
        isPrimary: true,
        ...init,
      }),
    mouse: (type: string, target: EventTarget, init: Init = {}) => fire('MouseEvent', 'Event', type, target, init),
    key: (type: string, target: EventTarget, init: Init = {}) => fire('KeyboardEvent', 'Event', type, target, init),
    input: (type: string, target: EventTarget, init: Init = {}) => fire('InputEvent', 'Event', type, target, init),
    wheel: (target: EventTarget, init: Init = {}) => fire('WheelEvent', 'MouseEvent', 'wheel', target, init),
    drag: (type: string, target: EventTarget, init: Init = {}) => fire('DragEvent', 'MouseEvent', type, target, init),
    /** Événement simple (`change`, `submit`, ...). */
    plain: (type: string, target: EventTarget, init: Init = {}) => fire('Event', 'Event', type, target, init),
  };
}

export type EventKit = ReturnType<typeof createEventKit>;
