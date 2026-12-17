/** Banc de test des actionneurs : une page, la perception, le résolveur, une garde espionne. */
import { createFakeBrowser } from '@egen-civitas/esm-agent-testing';
import type { FakeBrowser } from '@egen-civitas/esm-agent-testing';
import { createPerception } from '../../perception/perception.js';
import { createTargetResolver } from '../../targets/resolver.js';
import { createActuators } from '../index.js';
import type { ActuatorOptions } from '../context.js';
import type { Actuators } from '../index.js';
import type { ActionGuard, GuardRefusal, GuardRequest } from '../ports.js';
import { isEngineEvent } from '../engine-events.js';

export interface Bench {
  browser: FakeBrowser;
  doc: Document;
  actuators: Actuators;
  perception: ReturnType<typeof createPerception>;
  resolver: ReturnType<typeof createTargetResolver>;
  guardRequests: GuardRequest[];
  /** Événements vus par la page, dans l'ordre : `type#id`. */
  log: string[];
  /** Les événements reçus : de confiance ? produits par le moteur ? */
  events: Event[];
  $: (selector: string) => HTMLElement;
  record: (...types: string[]) => void;
  close: () => Promise<void>;
}

export interface BenchOptions extends Partial<Omit<ActuatorOptions, 'resolver' | 'perception' | 'document'>> {
  refuse?: (request: GuardRequest) => GuardRefusal | undefined;
  url?: string;
}

export function openBench(html: string, options: BenchOptions = {}): Bench {
  const { refuse, url, ...actuatorOptions } = options;
  const browser = createFakeBrowser({ html, ...(url ? { url } : {}) });
  const doc = browser.document as unknown as Document;
  const perception = createPerception({ document: doc, useLayout: false });
  const resolver = createTargetResolver({ perception, document: doc, useLayout: false });
  const guardRequests: GuardRequest[] = [];
  const guard: ActionGuard = {
    check(request) {
      guardRequests.push(request);
      return refuse?.(request);
    },
  };
  const log: string[] = [];
  const events: Event[] = [];
  const bench: Bench = {
    browser,
    doc,
    perception,
    resolver,
    guardRequests,
    log,
    events,
    actuators: createActuators({ resolver, perception, guard, document: doc, waitForTargetMs: 60, ...actuatorOptions }),
    $: (selector) => {
      const found = doc.querySelector(selector);
      if (!found) throw new Error(`absent : ${selector}`);
      return found as HTMLElement;
    },
    record: (...types) => {
      for (const type of types) {
        doc.addEventListener(
          type,
          (event) => {
            const target = event.target as Element;
            log.push(`${type}#${target.id || target.tagName.toLowerCase()}`);
            events.push(event);
          },
          true,
        );
      }
    },
    close: () => browser.close(),
  };
  return bench;
}

export const refusal = (code: GuardRefusal['code'], message = 'refusé'): GuardRefusal => ({ code, message });
export const trusted = (events: Event[]): boolean => events.some((e) => e.isTrusted);
export const allEngine = (events: Event[]): boolean => events.length > 0 && events.every(isEngineEvent);
export const pause = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms));

/** Valeur d'un champ et texte d'un élément (lus comme le ferait la page). */
export const valueOf = (element: Element): string => (element as HTMLInputElement).value;
export const textOf = (element: Element): string | null => element.textContent;
