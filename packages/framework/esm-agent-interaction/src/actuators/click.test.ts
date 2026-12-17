import { afterEach, describe, expect, it, vi } from 'vitest';
import { allEngine, openBench, pause, refusal, trusted } from './__tests__/bench.js';
import type { Bench } from './__tests__/bench.js';

let bench: Bench;
afterEach(async () => bench?.close());

const BUTTON = '<button id="b">Enregistrer</button>';
const ALL = [
  'pointerover',
  'mouseover',
  'pointerenter',
  'mouseenter',
  'pointermove',
  'mousemove',
  'pointerdown',
  'mousedown',
  'pointerup',
  'mouseup',
  'click',
  'dblclick',
  'contextmenu',
  'auxclick',
  'pointerout',
  'mouseout',
  'pointerleave',
  'mouseleave',
];

describe('ui.click', () => {
  it('rejoue la séquence d’une souris, dans l’ordre', async () => {
    bench = openBench(BUTTON);
    bench.record(...ALL);
    const result = await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(result).toMatchObject({ ok: true, data: { button: 'left', clicks: 1, defaultPrevented: false } });
    const inOrder = bench.log.filter((e) =>
      ['pointerdown#b', 'mousedown#b', 'pointerup#b', 'mouseup#b', 'click#b'].includes(e),
    );
    expect(inOrder).toEqual(['pointerdown#b', 'mousedown#b', 'pointerup#b', 'mouseup#b', 'click#b']);
    expect(bench.log.indexOf('mouseover#b')).toBeLessThan(bench.log.indexOf('pointerdown#b'));
    expect(bench.log).toContain('mouseenter#b');
  });

  it('prend le focus comme une pression, et marque tous ses événements', async () => {
    bench = openBench(BUTTON);
    bench.record(...ALL);
    await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(bench.doc.activeElement).toBe(bench.$('#b'));
    expect(allEngine(bench.events)).toBe(true);
    expect(trusted(bench.events)).toBe(false);
  });

  it('un gestionnaire de la page reçoit un vrai clic (détail, bouton, coordonnées)', async () => {
    bench = openBench(BUTTON);
    const seen: Array<Record<string, unknown>> = [];
    bench.$('#b').addEventListener('click', (e) => seen.push({ detail: e.detail, button: e.button, ctrl: e.ctrlKey }));
    await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(seen).toEqual([{ detail: 1, button: 0, ctrl: false }]);
  });

  it('double clic : deux clics (détail 1 puis 2) puis dblclick', async () => {
    bench = openBench(BUTTON);
    const details: number[] = [];
    bench.$('#b').addEventListener('click', (e) => details.push(e.detail));
    bench.record('dblclick');
    await bench.actuators.click({ target: { name: 'Enregistrer' }, clicks: 2 });
    expect(details).toEqual([1, 2]);
    expect(bench.log).toEqual(['dblclick#b']);
  });

  it('clic droit : contextmenu puis auxclick, pas de clic', async () => {
    bench = openBench(BUTTON);
    bench.record('click', 'auxclick', 'contextmenu', 'mousedown');
    await bench.actuators.click({ target: { name: 'Enregistrer' }, button: 'right' });
    expect(bench.log).toEqual(['mousedown#b', 'contextmenu#b', 'auxclick#b']);
    expect(bench.events.at(-1)).toMatchObject({ button: 2 });
  });

  it('une touche de modification d’un clic ne reste pas enfoncée pour le geste suivant', async () => {
    bench = openBench(`${BUTTON}<input id="i" aria-label="Nom" />`);
    await bench.actuators.click({ target: { name: 'Enregistrer' }, modifiers: ['Control', 'Shift'] });
    const flags: boolean[] = [];
    bench.doc.addEventListener('keydown', (e) => flags.push(e.ctrlKey || e.shiftKey));
    await bench.actuators.type({ target: { name: 'Nom' }, text: 'a' });
    expect(flags).toEqual([false]);
  });

  it('les touches enfoncées sont lues par la page, puis relâchées', async () => {
    bench = openBench(BUTTON);
    const ctrl: boolean[] = [];
    bench.$('#b').addEventListener('click', (e) => ctrl.push(e.ctrlKey));
    await bench.actuators.click({ target: { name: 'Enregistrer' }, modifiers: ['Control'] });
    await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(ctrl).toEqual([true, false]);
  });

  it('une pression annulée par la page ne donne pas le focus', async () => {
    bench = openBench(BUTTON);
    bench.$('#b').addEventListener('mousedown', (e) => e.preventDefault());
    await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(bench.doc.activeElement).not.toBe(bench.$('#b'));
  });

  it('un clic sur du texte simple ôte le focus d’un champ', async () => {
    bench = openBench('<input id="i" aria-label="Nom" /><p id="p" tabindex="-1">Texte</p>');
    bench.$('#i').focus();
    await bench.actuators.click({ target: { text: 'Texte' } });
    expect(bench.doc.activeElement).toBe(bench.$('#p'));
  });

  it.each([
    ['bouton inconnu', { button: 'gauche' }],
    ['clics invalides', { clicks: 3 }],
    ['double clic droit', { button: 'right', clicks: 2 }],
    ['touche inconnue', { modifiers: ['Hyper'] }],
  ])('%s : INPUT_INVALID, sans aucun événement', async (_, extra) => {
    bench = openBench(BUTTON);
    bench.record(...ALL);
    const result = await bench.actuators.click({ target: { name: 'Enregistrer' }, ...(extra as object) } as never);
    expect(result).toMatchObject({ ok: false, error: { code: 'INPUT_INVALID' } });
    expect(bench.log).toEqual([]);
  });
});

describe('cible, garde, présentation', () => {
  it('une cible ambiguë n’est jamais cliquée : on rend les candidats', async () => {
    bench = openBench('<button>Supprimer</button><button>Supprimer</button>');
    bench.record('click');
    const result = await bench.actuators.click({ target: { name: 'Supprimer' } });
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'AMBIGUOUS_TARGET', retryable: true },
      data: { totalCandidates: 2 },
    });
    expect(bench.log).toEqual([]);
    expect(bench.guardRequests).toEqual([]);
  });

  it('attend une cible qui apparaît, puis abandonne après le délai', async () => {
    bench = openBench('<div id="zone"></div>');
    bench.record('click');
    setTimeout(() => (bench.$('#zone').innerHTML = '<button>Tardif</button>'), 20);
    expect(await bench.actuators.click({ target: { name: 'Tardif' } })).toMatchObject({ ok: true });
    const missing = await bench.actuators.click({ target: { name: 'Jamais' } });
    expect(missing).toMatchObject({ ok: false, error: { code: 'TARGET_NOT_FOUND' } });
    expect(missing.durationMs).toBeGreaterThanOrEqual(50);
  });

  it('un bouton désactivé : NOT_INTERACTABLE, aucun clic', async () => {
    bench = openBench('<button disabled>Archiver</button>');
    bench.record('click', 'mousedown');
    const result = await bench.actuators.click({ target: { name: 'Archiver' } });
    expect(result).toMatchObject({ ok: false, error: { code: 'NOT_INTERACTABLE' }, data: { reason: 'disabled' } });
    expect(bench.log).toEqual([]);
  });

  it('la garde juge avant tout événement, avec l’élément résolu', async () => {
    bench = openBench(BUTTON, { refuse: () => refusal('FORBIDDEN_ZONE', 'zone interdite') });
    bench.record(...ALL);
    const result = await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(result).toMatchObject({ ok: false, error: { code: 'FORBIDDEN_ZONE', message: 'zone interdite' } });
    expect(bench.log).toEqual([]);
    expect(bench.guardRequests).toMatchObject([{ kind: 'click', element: bench.$('#b') }]);
  });

  it('la présentation précède le geste réel, qui s’exécute ensuite sur l’élément', async () => {
    const order: string[] = [];
    bench = openBench(BUTTON, {
      presenter: {
        beforeGesture: async (info) => {
          order.push(`présenté:${info.kind}`);
          await pause(5);
          order.push('présentation finie');
        },
      },
    });
    bench.$('#b').addEventListener('click', () => order.push('clic'));
    await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(order).toEqual(['présenté:click', 'présentation finie', 'clic']);
  });

  it('interrompu avant de commencer : AbortError, aucun événement', async () => {
    bench = openBench(BUTTON);
    bench.record('click');
    const controller = new AbortController();
    controller.abort();
    await expect(
      bench.actuators.click({ target: { name: 'Enregistrer' } }, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(bench.log).toEqual([]);
  });

  it('l’observateur est consulté avant de chercher et après le geste', async () => {
    const settle = vi.fn(async () => undefined);
    bench = openBench(BUTTON, { observer: { settle } });
    await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(settle.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('une exception de la page n’échappe pas et ne fuit pas dans le résultat', async () => {
    bench = openBench(BUTTON);
    bench.$('#b').addEventListener('click', () => {
      throw new Error('donnée secrète de la page');
    });
    const result = await bench.actuators.click({ target: { name: 'Enregistrer' } });
    expect(JSON.stringify(result)).not.toContain('secrète');
  });
});

describe('ui.hover et ui.focus', () => {
  const MENU = '<nav id="n"><button id="a">Menu A</button><button id="b">Menu B</button></nav>';

  it('survoler change de zone : sorties de l’ancienne, entrées de la nouvelle', async () => {
    bench = openBench(MENU);
    await bench.actuators.hover({ target: { name: 'Menu A' } });
    bench.record(
      'pointerout',
      'pointerleave',
      'pointerover',
      'pointerenter',
      'mouseout',
      'mouseleave',
      'mouseover',
      'mouseenter',
    );
    await bench.actuators.hover({ target: { name: 'Menu B' } });
    expect(bench.log).toEqual([
      'pointerout#a',
      'mouseout#a',
      'pointerleave#a',
      'mouseleave#a',
      'pointerover#b',
      'mouseover#b',
      'pointerenter#b',
      'mouseenter#b',
    ]);
  });

  it('rester sur le même élément ne le quitte pas', async () => {
    bench = openBench(MENU);
    await bench.actuators.hover({ target: { name: 'Menu A' } });
    bench.record('mouseout', 'mouseenter', 'mousemove');
    await bench.actuators.hover({ target: { name: 'Menu A' } });
    expect(bench.log).toEqual(['mousemove#a']);
  });

  it('focus : donne le focus à un champ, refuse un élément qui n’en reçoit pas', async () => {
    bench = openBench('<input id="i" aria-label="Nom" /><button id="b">Ok</button><div role="status">Info</div>');
    expect(await bench.actuators.focus({ target: { name: 'Nom' } })).toMatchObject({ ok: true });
    expect(bench.doc.activeElement).toBe(bench.$('#i'));
    expect(await bench.actuators.focus({ target: { role: 'status' } })).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});
