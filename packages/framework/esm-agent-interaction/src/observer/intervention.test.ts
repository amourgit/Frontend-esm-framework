import { afterEach, describe, expect, it, vi } from 'vitest';
import { createActuators } from '../actuators/index.js';
import { createPerception } from '../perception/perception.js';
import { createTargetResolver } from '../targets/resolver.js';
import { interruptionResult } from './observer.js';
import type { UserIntervention } from './observer.js';
import { openObserver, userEvent, wait } from './__tests__/bench.js';
import type { ObserverBench } from './__tests__/bench.js';

let bench: ObserverBench;
afterEach(async () => bench?.close());

const PAGE =
  '<button id="b">Ok</button><input id="i" aria-label="Nom" /><div data-agent-controls><button id="stop">Arrêter</button></div><div data-agent-overlay id="cursor"></div>';

/** Une action qui dure, que l'on peut interrompre. */
const longAction =
  (ms = 500) =>
  (signal: AbortSignal) =>
    new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => resolve('fini'), ms);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(Object.assign(new Error('interrompu'), { name: 'AbortError' }));
      });
    });

describe('reprise en main par l’utilisateur', () => {
  it('un clic réel pendant une action la coupe ; la page n’est pas touchée', async () => {
    bench = openObserver(PAGE);
    const pending = bench.observer.guard(longAction());
    await wait(10);
    userEvent(bench.$('#b'), 'click');
    const outcome = await pending;
    expect(outcome).toMatchObject({ interrupted: true, intervention: { kind: 'pointer', at: expect.any(Number) } });
  });

  it.each([
    ['pointerdown', 'pointer'],
    ['mousedown', 'pointer'],
    ['click', 'pointer'],
    ['keydown', 'keyboard'],
    ['compositionstart', 'keyboard'],
    ['wheel', 'wheel'],
    ['touchstart', 'touch'],
    ['touchmove', 'touch'],
  ])('%s réel : reprise en main de genre %s', async (type, kind) => {
    bench = openObserver(PAGE);
    const pending = bench.observer.guard(longAction());
    await wait(5);
    userEvent(bench.$('#i'), type);
    expect(await pending).toMatchObject({ interrupted: true, intervention: { kind } });
  });

  it('un seul clic fait trois événements (pointerdown, mousedown, click) : une seule reprise en main', async () => {
    bench = openObserver(PAGE);
    const heard: UserIntervention[] = [];
    bench.observer.onIntervention((i) => heard.push(i));
    const pending = bench.observer.guard(longAction());
    await wait(5);
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) userEvent(bench.$('#b'), type);
    await pending;
    expect(heard).toHaveLength(1);
    expect(heard[0].kind).toBe('pointer');
  });

  it('l’action reçoit un signal d’abandon : elle s’arrête au lieu de continuer sur une page qui a changé', async () => {
    bench = openObserver(PAGE);
    let aborted = false;
    const pending = bench.observer.guard((signal) => {
      signal.addEventListener('abort', () => (aborted = true));
      return longAction()(signal);
    });
    await wait(5);
    userEvent(bench.doc.body, 'keydown');
    await pending;
    expect(aborted).toBe(true);
  });

  it('une action qui va au bout malgré tout garde son résultat : elle a bien eu lieu', async () => {
    bench = openObserver(PAGE);
    const pending = bench.observer.guard(async () => {
      userEvent(bench.$('#b'), 'click');
      return 'fait';
    });
    expect(await pending).toMatchObject({ interrupted: true, value: 'fait' });
  });

  it('sans intervention : le résultat de l’action', async () => {
    bench = openObserver(PAGE);
    expect(await bench.observer.guard(async () => 42)).toEqual({ interrupted: false, value: 42 });
  });

  it('une autre erreur que l’interruption se propage telle quelle', async () => {
    bench = openObserver(PAGE);
    await expect(bench.observer.guard(async () => Promise.reject(new TypeError('boum')))).rejects.toThrow('boum');
    const controller = new AbortController();
    const pending = bench.observer.guard((signal) => longAction()(signal), { signal: controller.signal });
    setTimeout(() => controller.abort(), 10);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' }); // abandon demandé, pas une reprise en main
  });

  it('plusieurs actions en même temps : toutes sont coupées', async () => {
    bench = openObserver(PAGE);
    const both = Promise.all([bench.observer.guard(longAction()), bench.observer.guard(longAction())]);
    await wait(5);
    userEvent(bench.$('#b'), 'click');
    expect((await both).map((o) => o.interrupted)).toEqual([true, true]);
  });

  it('abandon déjà demandé : AbortError sans rien lancer', async () => {
    bench = openObserver(PAGE);
    const run = vi.fn(async () => 1);
    const controller = new AbortController();
    controller.abort();
    await expect(bench.observer.guard(run, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(run).not.toHaveBeenCalled();
  });
});

describe('ce qui n’est pas une reprise en main', () => {
  const notInterrupted = async (fire: () => void) => {
    const pending = bench.observer.guard(longAction(60));
    await wait(5);
    fire();
    return pending;
  };

  it('un événement non fiable (produit par un script) est ignoré', async () => {
    bench = openObserver(PAGE);
    const outcome = await notInterrupted(() =>
      bench.$('#b').dispatchEvent(new bench.win.MouseEvent('click', { bubbles: true })),
    );
    expect(outcome.interrupted).toBe(false);
  });

  it('un événement marqué du moteur est ignoré, même présenté comme fiable', async () => {
    bench = openObserver(PAGE);
    const event = new bench.win.MouseEvent('click', { bubbles: true });
    Object.defineProperty(event, 'isTrusted', { value: true });
    (event as unknown as Record<symbol, boolean>)[Symbol.for('egen.agent.engine-event')] = true;
    expect((await notInterrupted(() => bench.$('#b').dispatchEvent(event))).interrupted).toBe(false);
  });

  it('les commandes de l’agent (Arrêter, Approuver) et son affichage ne sont pas une reprise en main', async () => {
    bench = openObserver(PAGE);
    expect((await notInterrupted(() => userEvent(bench.$('#stop'), 'click'))).interrupted).toBe(false);
    expect((await notInterrupted(() => userEvent(bench.$('#cursor'), 'pointerdown'))).interrupted).toBe(false);
  });

  it('même au fond d’un arbre d’ombre, la zone des commandes est reconnue', async () => {
    bench = openObserver('<div id="host" data-agent-controls></div><button id="b">Ok</button>');
    const shadow = bench.$('#host').attachShadow({ mode: 'open' });
    shadow.innerHTML = '<button id="in">Dans l’ombre</button>';
    expect((await notInterrupted(() => userEvent(shadow.querySelector('#in') as Element, 'click'))).interrupted).toBe(
      false,
    );
    expect((await notInterrupted(() => userEvent(bench.$('#b'), 'click'))).interrupted).toBe(true);
  });

  it('l’événement scroll n’est pas une reprise en main : le navigateur en produit pour ses propres raisons', async () => {
    bench = openObserver(PAGE);
    expect((await notInterrupted(() => userEvent(bench.doc.body, 'scroll'))).interrupted).toBe(false);
  });

  it('un geste de l’utilisateur hors action ne coupe rien mais se sait : il faudra relire l’écran', async () => {
    bench = openObserver(PAGE);
    bench.observer.start();
    expect(bench.observer.needsRefresh()).toBe(false);
    expect(bench.observer.lastUserActivityAt()).toBeUndefined();
    userEvent(bench.$('#b'), 'click');
    expect(bench.observer.lastUserActivityAt()).toEqual(expect.any(Number));
    expect(bench.observer.needsRefresh()).toBe(true);
    bench.observer.acknowledgeRefresh();
    expect(bench.observer.needsRefresh()).toBe(false);
    await wait(2);
    userEvent(bench.$('#b'), 'keydown');
    expect(bench.observer.needsRefresh()).toBe(true);
  });

  it('on peut se désabonner', async () => {
    bench = openObserver(PAGE);
    const heard = vi.fn();
    const off = bench.observer.onIntervention(heard);
    off();
    const pending = bench.observer.guard(longAction());
    await wait(5);
    userEvent(bench.$('#b'), 'click');
    await pending;
    expect(heard).not.toHaveBeenCalled();
  });

  it('la touche frappée et la cible ne sont jamais conservées (confidentialité)', async () => {
    bench = openObserver(PAGE);
    const pending = bench.observer.guard(longAction());
    await wait(5);
    userEvent(bench.$('#i'), 'keydown', { key: 'M0tDeP4sse' });
    const outcome = await pending;
    expect(JSON.stringify(outcome)).not.toContain('M0tDeP4sse');
    expect(Object.keys((outcome as { intervention: object }).intervention).sort()).toEqual(['at', 'kind']);
  });

  it('le résultat d’une action interrompue : USER_INTERRUPTED, à reprendre après la reprise', () => {
    expect(interruptionResult({ kind: 'keyboard', at: 5 }, 12)).toEqual({
      ok: false,
      error: { code: 'USER_INTERRUPTED', message: 'L’utilisateur a repris la main.', retryable: false },
      data: { kind: 'keyboard' },
      durationMs: 12,
    });
  });
});

describe('avec les actionneurs', () => {
  function actuate(observer = bench.observer) {
    const perception = createPerception({ document: bench.doc, useLayout: false });
    const resolver = createTargetResolver({ perception, document: bench.doc, useLayout: false });
    return createActuators({
      resolver,
      perception,
      guard: { check: () => undefined },
      document: bench.doc,
      observer,
      typeDelayMs: 5,
      waitForTargetMs: 60,
    });
  }

  it('les gestes du moteur, de tous les genres, ne sont jamais pris pour l’utilisateur', async () => {
    bench = openObserver(
      '<button id="b">Ok</button><input id="i" aria-label="Nom" /><select aria-label="Pays"><option>Gabon</option></select><label><input type="checkbox" /> Oui</label><div id="a" draggable="true" tabindex="0">Carte</div><div id="z" data-agent-id="zone">Zone</div>',
    );
    const actuators = actuate();
    const outcome = await bench.observer.guard(async (signal) => {
      const results = [
        await actuators.hover({ target: { name: 'Ok' } }, { signal }),
        await actuators.click({ target: { name: 'Ok' }, clicks: 2 }, { signal }),
        await actuators.click({ target: { name: 'Ok' }, button: 'right' }, { signal }),
        await actuators.type({ target: { name: 'Nom' }, text: 'abc', submit: true }, { signal }),
        await actuators.selectOption({ target: { name: 'Pays' }, label: 'Gabon' }, { signal }),
        await actuators.toggle({ target: { name: 'Oui' } }, { signal }),
        await actuators.pressKey({ key: 'Tab' }),
        await actuators.pressKey({ key: 'k', modifiers: ['Control'] }),
        await actuators.scroll({ direction: 'down', amount: 50 }),
        await actuators.drag({ from: { text: 'Carte' }, to: { declaredId: 'zone' } }, { signal }),
        await actuators.focus({ target: { name: 'Nom' } }, { signal }),
      ];
      return results.map((r) => r.ok);
    });
    expect(outcome.interrupted).toBe(false);
  });

  it('l’utilisateur qui tape pendant que l’agent tape : la saisie s’arrête là, la page est laissée en l’état', async () => {
    bench = openObserver(PAGE);
    const actuators = actuate();
    const pending = bench.observer.guard((signal) =>
      actuators.type({ target: { name: 'Nom' }, text: 'abcdefghijklmnop' }, { signal }),
    );
    setTimeout(() => userEvent(bench.$('#b'), 'click'), 40);
    const outcome = await pending;
    expect(outcome).toMatchObject({ interrupted: true, intervention: { kind: 'pointer' } });
    const typed = (bench.$('#i') as HTMLInputElement).value;
    expect(typed.length).toBeGreaterThan(0);
    expect(typed.length).toBeLessThan(16);
  });

  it('les actionneurs attendent la stabilité de l’observateur avant d’agir', async () => {
    bench = openObserver('<section id="s" aria-busy="true"><button id="b">Ok</button></section>', {
      stabilizeTimeoutMs: 300,
    });
    const actuators = actuate();
    const clicked: number[] = [];
    bench.$('#b').addEventListener('click', () => clicked.push(Date.now()));
    const started = Date.now();
    setTimeout(() => bench.$('#s').setAttribute('aria-busy', 'false'), 90);
    await actuators.click({ target: { name: 'Ok' } });
    expect(clicked[0] - started).toBeGreaterThanOrEqual(85);
  });
});
