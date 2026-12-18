import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeClock, openObserver, wait } from './__tests__/bench.js';
import type { ObserverBench } from './__tests__/bench.js';

let bench: ObserverBench;
afterEach(async () => bench?.close());

describe('stabilité de l’écran', () => {
  it('une page calme est stable au bout du délai de calme', async () => {
    bench = openObserver('<p>x</p>');
    const report = await bench.observer.waitUntilStable();
    expect(report).toMatchObject({ stable: true });
    expect(report.waitedMs).toBeGreaterThanOrEqual(25);
    expect(bench.observer.lastReport()).toEqual(report);
  });

  it('chaque changement de la page repousse la stabilité', async () => {
    bench = openObserver('<div id="z"></div>');
    const pending = bench.observer.waitUntilStable();
    for (let i = 1; i <= 4; i++) setTimeout(() => bench.$('#z').append(bench.doc.createElement('i')), i * 20);
    const report = await pending;
    expect(report.stable).toBe(true);
    expect(report.waitedMs).toBeGreaterThanOrEqual(80 + 25);
  });

  it('une page qui ne cesse de changer : on rend la main à l’échéance, en le disant', async () => {
    bench = openObserver('<div id="z"></div>', { stabilizeTimeoutMs: 150 });
    const ticker = setInterval(() => bench.$('#z').append(bench.doc.createElement('i')), 5);
    const report = await bench.observer.waitUntilStable();
    clearInterval(ticker);
    expect(report).toMatchObject({ stable: false, reason: 'mutations' });
    expect(report.waitedMs).toBeGreaterThanOrEqual(150); // jamais plus tôt, et il a bien rendu la main
  });

  it('un changement juste avant l’appel compte quand l’observation est déjà en cours', async () => {
    const clock = fakeClock();
    bench = openObserver('<div id="z"></div>', { quietMs: 60, clock });
    bench.observer.start();
    clock.advance(10);
    bench.$('#z').textContent = 'changé';
    await Promise.resolve(); // l'observateur de la page a livré le changement
    clock.advance(5);
    const report = await bench.observer.waitUntilStable();
    expect(report.stable).toBe(true);
    expect(report.waitedMs).toBeGreaterThanOrEqual(55); // 60 ms de calme depuis le changement, dont 5 déjà passées
  });

  it('settle rend la main sans rien renvoyer et garde le rapport', async () => {
    bench = openObserver('<p>x</p>');
    expect(await bench.observer.settle()).toBeUndefined();
    expect(bench.observer.lastReport()?.stable).toBe(true);
  });

  it('interrompu : AbortError', async () => {
    bench = openObserver('<p>x</p>', { quietMs: 500 });
    const controller = new AbortController();
    const pending = bench.observer.waitUntilStable({ signal: controller.signal });
    setTimeout(() => controller.abort(), 15);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('le délai et le calme se règlent à l’appel', async () => {
    bench = openObserver('<p>x</p>', { quietMs: 5_000, stabilizeTimeoutMs: 5_000 });
    const report = await bench.observer.waitUntilStable({ quietMs: 10, timeoutMs: 100 });
    expect(report.stable).toBe(true);
  });
});

describe('indicateurs de chargement', () => {
  it('aria-busy="true" empêche la stabilité tant qu’il est là', async () => {
    bench = openObserver('<section id="s" aria-busy="true"><p>…</p></section>');
    setTimeout(() => bench.$('#s').setAttribute('aria-busy', 'false'), 80);
    const report = await bench.observer.waitUntilStable();
    expect(report.stable).toBe(true);
    expect(report.waitedMs).toBeGreaterThanOrEqual(80);
  });

  it('à l’échéance, la raison est donnée', async () => {
    bench = openObserver('<section aria-busy="true">…</section>', { stabilizeTimeoutMs: 80 });
    expect(await bench.observer.waitUntilStable()).toMatchObject({ stable: false, reason: 'aria-busy' });
    await bench.close();
    bench = openObserver('<section data-agent-busy>…</section>', { stabilizeTimeoutMs: 80 });
    expect(await bench.observer.waitUntilStable()).toMatchObject({ stable: false, reason: 'data-agent-busy' });
  });

  it('data-agent-busy="false" ne bloque pas ; une zone masquée non plus', async () => {
    bench = openObserver(
      '<div data-agent-busy="false"></div><div hidden aria-busy="true"></div><div style="display:none" data-agent-busy></div>',
    );
    expect((await bench.observer.waitUntilStable()).stable).toBe(true);
  });

  it('une zone « volatile » ou l’affichage du moteur ne bloquent pas', async () => {
    bench = openObserver(
      '<div data-agent-volatile aria-busy="true"></div><div data-agent-overlay data-agent-busy></div>',
    );
    expect((await bench.observer.waitUntilStable()).stable).toBe(true);
  });

  it('une sonde d’activité de l’application (requêtes en cours)', async () => {
    let inFlight = true;
    bench = openObserver('<p>x</p>', { busyProbes: [() => inFlight] });
    setTimeout(() => (inFlight = false), 70);
    const report = await bench.observer.waitUntilStable();
    expect(report.stable).toBe(true);
    expect(report.waitedMs).toBeGreaterThanOrEqual(70);
    inFlight = true;
    expect(await bench.observer.waitUntilStable({ timeoutMs: 50 })).toMatchObject({ stable: false, reason: 'probe' });
  });
});

describe('animations', () => {
  const animation = (endTime: number, playState = 'running', target?: Element) =>
    ({ playState, effect: { getComputedTiming: () => ({ endTime }), target } }) as unknown as Animation;

  it('une animation finie en cours : on attend sa fin', async () => {
    bench = openObserver('<p>x</p>');
    let running = [animation(300)];
    (bench.doc as unknown as { getAnimations: () => Animation[] }).getAnimations = () => running;
    setTimeout(() => (running = []), 80);
    const report = await bench.observer.waitUntilStable();
    expect(report.stable).toBe(true);
    expect(report.waitedMs).toBeGreaterThanOrEqual(80);
  });

  it('une animation sans fin (indicateur qui tourne) ou en pause ne bloque pas', async () => {
    bench = openObserver('<p>x</p>');
    (bench.doc as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [
      animation(Infinity),
      animation(100, 'paused'),
    ];
    expect((await bench.observer.waitUntilStable()).stable).toBe(true);
  });

  it('une animation dans une zone volatile est ignorée ; l’option peut tout couper', async () => {
    bench = openObserver('<div id="v" data-agent-volatile></div><p id="p">x</p>');
    (bench.doc as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [
      animation(500, 'running', bench.$('#v')),
    ];
    expect((await bench.observer.waitUntilStable()).stable).toBe(true);
    (bench.doc as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [
      animation(500, 'running', bench.$('#p')),
    ];
    expect(await bench.observer.waitUntilStable({ timeoutMs: 50 })).toMatchObject({
      stable: false,
      reason: 'animation',
    });
    await bench.close();
    bench = openObserver('<p id="p">x</p>', { waitForAnimations: false });
    (bench.doc as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [animation(500)];
    expect((await bench.observer.waitUntilStable()).stable).toBe(true);
  });
});

describe('changements qui ne comptent pas, et ceux qu’on ne voit pas d’habitude', () => {
  it('l’affichage du moteur et les zones volatiles ne repoussent pas la stabilité', async () => {
    bench = openObserver('<div id="o" data-agent-overlay></div><div id="v" data-agent-volatile></div><p>x</p>', {
      stabilizeTimeoutMs: 300,
    });
    const ticker = setInterval(() => {
      bench.$('#o').textContent = String(Math.random());
      bench.$('#v').append(bench.doc.createElement('b'));
    }, 5);
    const report = await bench.observer.waitUntilStable();
    clearInterval(ticker);
    expect(report.stable).toBe(true);
  });

  it('un élément du moteur ajouté ou retiré de la page n’est pas un changement', async () => {
    bench = openObserver('<p>x</p>', { stabilizeTimeoutMs: 300 });
    const ticker = setInterval(() => {
      const mark = bench.doc.createElement('div');
      mark.setAttribute('data-agent-overlay', '');
      bench.doc.body.append(mark);
      setTimeout(() => mark.remove(), 2);
    }, 4);
    const report = await bench.observer.waitUntilStable();
    clearInterval(ticker);
    expect(report.stable).toBe(true);
  });

  it('un changement dans un arbre d’ombre repousse la stabilité, y compris dans un arbre ajouté après coup', async () => {
    bench = openObserver('<div id="host"></div>', { stabilizeTimeoutMs: 120 });
    const shadow = bench.$('#host').attachShadow({ mode: 'open' });
    shadow.innerHTML = '<div id="in"></div>';
    const pending = bench.observer.waitUntilStable();
    const ticker = setInterval(
      () => (shadow.querySelector('#in') as HTMLElement).append(bench.doc.createElement('i')),
      5,
    );
    expect(await pending).toMatchObject({ stable: false, reason: 'mutations' });
    clearInterval(ticker);
    await bench.close();

    bench = openObserver('<div id="slot"></div>', { stabilizeTimeoutMs: 120 });
    bench.observer.start();
    const host = bench.doc.createElement('div');
    bench.$('#slot').append(host);
    const late = host.attachShadow({ mode: 'open' });
    late.innerHTML = '<div id="in"></div>';
    await wait(40); // l'arbre est découvert à l'ajout du nœud
    const inner = late.querySelector('#in') as HTMLElement;
    const ticker2 = setInterval(() => inner.append(bench.doc.createElement('i')), 5);
    try {
      inner.append(bench.doc.createElement('i'));
      expect(await bench.observer.waitUntilStable()).toMatchObject({ stable: false, reason: 'mutations' });
    } finally {
      clearInterval(ticker2);
    }
  });

  it('aria-busy dans un arbre d’ombre bloque aussi', async () => {
    bench = openObserver('<div id="host"></div>', { stabilizeTimeoutMs: 80 });
    bench.$('#host').attachShadow({ mode: 'open' }).innerHTML = '<div aria-busy="true"></div>';
    bench.observer.start();
    await wait(1);
    expect(await bench.observer.waitUntilStable()).toMatchObject({ stable: false, reason: 'aria-busy' });
  });

  it('start et stop se comptent : l’observation ne s’arrête qu’avec le dernier', async () => {
    const clock = fakeClock();
    bench = openObserver('<div id="z"></div>', { quietMs: 40, clock });
    bench.observer.start();
    bench.observer.start();
    bench.observer.stop();
    bench.$('#z').textContent = 'a';
    await Promise.resolve();
    clock.advance(5);
    const report = await bench.observer.waitUntilStable();
    expect(report.waitedMs).toBeGreaterThanOrEqual(35); // toujours suivi : le changement compte
    bench.observer.stop();
  });

  it('rend les écouteurs qu’il a posés', async () => {
    bench = openObserver('<p>x</p>');
    const add = vi.spyOn(bench.win, 'addEventListener');
    const remove = vi.spyOn(bench.win, 'removeEventListener');
    bench.observer.start();
    bench.observer.stop();
    const added = add.mock.calls.filter(([type]) => ['click', 'keydown', 'wheel'].includes(type as string)).length;
    const removed = remove.mock.calls.filter(([type]) => ['click', 'keydown', 'wheel'].includes(type as string)).length;
    expect(added).toBe(3);
    expect(removed).toBe(added);
  });
});
