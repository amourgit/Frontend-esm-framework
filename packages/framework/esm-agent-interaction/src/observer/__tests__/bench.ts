/** Banc de test de l'observateur : une page, un observateur, de vrais délais courts. */
import { createFakeBrowser } from '@egen-civitas/esm-agent-testing';
import type { FakeBrowser } from '@egen-civitas/esm-agent-testing';
import { createObserver } from '../observer.js';
import type { Observer, ObserverOptions } from '../observer.js';

export interface ObserverBench {
  browser: FakeBrowser;
  doc: Document;
  win: Window & typeof globalThis;
  observer: Observer;
  $: (selector: string) => HTMLElement;
  close: () => Promise<void>;
}

export function openObserver(html: string, options: ObserverOptions = {}): ObserverBench {
  const browser = createFakeBrowser({ html });
  const doc = browser.document as unknown as Document;
  const observer = createObserver({ document: doc, quietMs: 30, stabilizeTimeoutMs: 400, pollMs: 5, ...options });
  return {
    browser,
    doc,
    win: doc.defaultView as Window & typeof globalThis,
    observer,
    $: (selector) => {
      const found = doc.querySelector(selector);
      if (!found) throw new Error(`absent : ${selector}`);
      return found as HTMLElement;
    },
    close: async () => {
      observer.stop();
      await browser.close();
    },
  };
}

/** Un événement « de l'utilisateur » : le navigateur le marque de confiance, un script ne le peut pas. */
export function userEvent(target: EventTarget, type: string, init: Record<string, unknown> = {}): Event {
  const win = ((target as Node).ownerDocument ?? (target as Document)).defaultView as unknown as Record<
    string,
    typeof Event
  >;
  const ctor = type.startsWith('key')
    ? win.KeyboardEvent
    : type === 'wheel'
      ? win.WheelEvent
      : type.startsWith('touch')
        ? win.Event
        : type === 'compositionstart'
          ? win.Event
          : win.MouseEvent;
  const event = new ctor(type, { bubbles: true, cancelable: true, composed: true, ...init });
  Object.defineProperty(event, 'isTrusted', { value: true });
  target.dispatchEvent(event);
  return event;
}

export const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Horloge simulée : le temps n'avance que quand l'observateur attend, jamais à cause de la charge. */
export function fakeClock() {
  let time = 0;
  const abort = () => Object.assign(new Error('Geste interrompu'), { name: 'AbortError' });
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
    sleep: async (ms: number, signal?: AbortSignal) => {
      if (signal?.aborted) throw abort();
      time += ms;
      await Promise.resolve();
    },
    nextFrame: async () => {
      time += 16;
      await Promise.resolve();
    },
  };
}

/**
 * Une action qui dure jusqu'à ce qu'on la libère ou qu'on la coupe : aucune durée à deviner.
 * `guard` appelle l'action dès son appel, donc un événement envoyé juste après est bien « pendant ».
 */
export function hold() {
  let finish: () => void = () => undefined;
  return {
    run: (signal: AbortSignal) =>
      new Promise<string>((resolve, reject) => {
        finish = () => resolve('fini');
        signal.addEventListener('abort', () => reject(Object.assign(new Error('interrompu'), { name: 'AbortError' })));
      }),
    release: () => finish(),
  };
}
