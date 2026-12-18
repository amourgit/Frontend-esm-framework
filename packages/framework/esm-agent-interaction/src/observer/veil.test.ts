import { afterEach, describe, expect, it } from 'vitest';
import { createActuators } from '../actuators/index.js';
import { createPerception } from '../perception/perception.js';
import { createTargetResolver } from '../targets/resolver.js';
import { openObserver, userEvent, wait } from './__tests__/bench.js';
import type { ObserverBench } from './__tests__/bench.js';

let bench: ObserverBench;
afterEach(async () => bench?.close());

const PAGE = '<button id="b">Ok</button>';
const veilOf = (b: ObserverBench) => b.doc.querySelector('[data-agent-overlay="input-lock"]') as HTMLElement | null;
const idle = (signal: AbortSignal) =>
  new Promise<void>((resolve) => (signal.aborted ? resolve() : setTimeout(resolve, 60)));

describe('verrouillage de la saisie (option)', () => {
  it('désactivé par défaut : aucun voile', async () => {
    bench = openObserver(PAGE);
    let seen: HTMLElement | null = null;
    await bench.observer.guard(async () => {
      seen = veilOf(bench);
    });
    expect(seen).toBeNull();
  });

  it('pendant l’action, un voile transparent couvre la page ; il est retiré ensuite, même en cas d’erreur', async () => {
    bench = openObserver(PAGE, { inputLock: true });
    let during: HTMLElement | null = null;
    await bench.observer.guard(async () => {
      during = veilOf(bench);
    });
    expect(during).not.toBeNull();
    expect((during as unknown as HTMLElement).style).toMatchObject({ position: 'fixed', background: 'transparent' });
    expect(veilOf(bench)).toBeNull();
    await expect(
      bench.observer.guard(async () => {
        throw new Error('boum');
      }),
    ).rejects.toThrow('boum');
    expect(veilOf(bench)).toBeNull();
  });

  it('la couche se règle', async () => {
    bench = openObserver(PAGE, { inputLock: { zIndex: 777 } });
    let z = '';
    await bench.observer.guard(async () => {
      z = veilOf(bench)?.style.zIndex ?? '';
    });
    expect(z).toBe('777');
  });

  it('un pointeur réel sur le voile est avalé, et ne coupe pas l’action : c’est le but du voile', async () => {
    bench = openObserver(PAGE, { inputLock: true });
    let swallowed = false;
    bench.doc.addEventListener('click', () => (swallowed = true));
    const outcome = await bench.observer.guard(async (signal) => {
      await idle(signal);
      return 'fini';
    });
    expect(outcome.interrupted).toBe(false);
    const pending = bench.observer.guard(async (signal) => {
      await idle(signal);
      return 'fini';
    });
    await wait(5);
    const event = userEvent(veilOf(bench) as HTMLElement, 'click');
    expect(event.defaultPrevented).toBe(true);
    expect(swallowed).toBe(false);
    expect(await pending).toMatchObject({ interrupted: false });
  });

  it('le clavier, lui, reprend la main', async () => {
    bench = openObserver(PAGE, { inputLock: true });
    const pending = bench.observer.guard(async (signal) => {
      await idle(signal);
      return 'fini';
    });
    await wait(5);
    userEvent(bench.doc.body, 'keydown');
    expect(await pending).toMatchObject({ interrupted: true, intervention: { kind: 'keyboard' } });
  });

  it('les gestes du moteur passent sous le voile : il n’est ni lu, ni un recouvrement', async () => {
    bench = openObserver(PAGE, { inputLock: true });
    const perception = createPerception({ document: bench.doc, useLayout: false });
    const resolver = createTargetResolver({ perception, document: bench.doc, useLayout: true });
    // mise en page simulée : le voile est au-dessus du bouton dans la pile de hit-test
    bench.doc
      .querySelectorAll('*')
      .forEach(
        (el) =>
          ((el as HTMLElement).getBoundingClientRect = (() => ({ x: 10, y: 10, width: 100, height: 30 })) as never),
      );
    const actuators = createActuators({
      resolver,
      perception,
      guard: { check: () => undefined },
      document: bench.doc,
      observer: bench.observer,
      waitForTargetMs: 20,
    });
    let clicks = 0;
    bench.$('#b').addEventListener('click', () => clicks++);
    const outcome = await bench.observer.guard(async () => {
      (bench.doc as unknown as { elementsFromPoint: () => Element[] }).elementsFromPoint = () => [
        veilOf(bench) as Element,
        bench.$('#b'),
        bench.doc.body,
      ];
      expect(perception.describe().elements.map((e) => e.name)).toEqual(['Ok']);
      return actuators.click({ target: { name: 'Ok' } });
    });
    expect(outcome).toMatchObject({ interrupted: false, value: { ok: true } });
    expect(clicks).toBe(1);
  });
});
