import { afterEach, describe, expect, it } from 'vitest';
import { openBench, refusal, valueOf } from './__tests__/bench.js';
import type { Bench } from './__tests__/bench.js';

let bench: Bench;
afterEach(async () => bench?.close());

const KEYS = ['keydown', 'keypress', 'keyup'];

describe('ui.press_key', () => {
  it('une touche : keydown puis keyup sur l’élément qui a le focus, avec ses codes', async () => {
    bench = openBench('<input id="i" aria-label="Recherche" />');
    bench.$('#i').focus();
    bench.record(...KEYS);
    expect(await bench.actuators.pressKey({ key: 'Escape' })).toMatchObject({ ok: true, data: { key: 'Escape' } });
    expect(bench.log).toEqual(['keydown#i', 'keyup#i']);
    expect(bench.events[0]).toMatchObject({ key: 'Escape', code: 'Escape', keyCode: 27 });
  });

  it('un raccourci : les touches de modification sont enfoncées avant, relâchées après', async () => {
    bench = openBench('<div id="d" tabindex="0"></div>');
    bench.$('#d').focus();
    const seen: string[] = [];
    bench.doc.addEventListener('keydown', (e) => seen.push(`${e.key}:${e.ctrlKey}:${e.shiftKey}`));
    bench.doc.addEventListener('keyup', (e) => seen.push(`up ${e.key}:${e.ctrlKey}`));
    await bench.actuators.pressKey({ key: 'k', modifiers: ['Control', 'Shift'] });
    expect(seen).toEqual([
      'Control:true:false',
      'Shift:true:true',
      'k:true:true',
      'up k:true',
      'up Shift:true',
      'up Control:false',
    ]);
    // plus aucune touche de modification enfoncée ensuite
    const after: boolean[] = [];
    bench.doc.addEventListener('keydown', (e) => after.push(e.ctrlKey));
    await bench.actuators.pressKey({ key: 'a' });
    expect(after).toEqual([false]);
  });

  it('Tab déplace le focus (un événement synthétique ne le fait pas), Maj+Tab revient', async () => {
    bench = openBench(
      '<button id="a">A</button><button id="b" disabled>B</button><button id="c">C</button><div hidden><button id="h">H</button></div>',
    );
    bench.$('#a').focus();
    await bench.actuators.pressKey({ key: 'Tab' });
    expect(bench.doc.activeElement).toBe(bench.$('#c'));
    await bench.actuators.pressKey({ key: 'Tab', modifiers: ['Shift'] });
    expect(bench.doc.activeElement).toBe(bench.$('#a'));
  });

  it('Tab annulé par la page : le focus ne bouge pas', async () => {
    bench = openBench('<button id="a">A</button><button id="c">C</button>');
    bench.$('#a').focus();
    bench.$('#a').addEventListener('keydown', (e) => e.preventDefault());
    await bench.actuators.pressKey({ key: 'Tab' });
    expect(bench.doc.activeElement).toBe(bench.$('#a'));
  });

  it('Entrée active un bouton ou un lien, Espace un bouton ou une case', async () => {
    bench = openBench(
      '<button id="b">Ok</button><a id="l" href="#x">Lien</a><input id="c" type="checkbox" aria-label="Case" />',
    );
    let clicks = 0;
    bench.doc.addEventListener('click', () => clicks++);
    bench.$('#b').focus();
    await bench.actuators.pressKey({ key: 'Enter' });
    await bench.actuators.pressKey({ key: 'Space' });
    expect(clicks).toBe(2);
    bench.$('#c').focus();
    await bench.actuators.pressKey({ key: 'Space' });
    expect((bench.$('#c') as HTMLInputElement).checked).toBe(true);
  });

  it('Entrée dans un champ envoie le formulaire', async () => {
    bench = openBench('<form><input id="i" aria-label="Q" /></form>');
    let submits = 0;
    bench.$('form').addEventListener('submit', (e) => (e.preventDefault(), submits++));
    bench.$('#i').focus();
    await bench.actuators.pressKey({ key: 'Enter' });
    expect(submits).toBe(1);
  });

  it('une lettre s’écrit dans un champ, Retour arrière efface, un raccourci n’écrit pas', async () => {
    bench = openBench('<input id="i" aria-label="Q" />');
    bench.$('#i').focus();
    await bench.actuators.pressKey({ key: 'a' });
    await bench.actuators.pressKey({ key: 'b' });
    expect(valueOf(bench.$('#i'))).toBe('ab');
    await bench.actuators.pressKey({ key: 'Backspace' });
    expect(valueOf(bench.$('#i'))).toBe('a');
    await bench.actuators.pressKey({ key: 'c', modifiers: ['Control'] });
    expect(valueOf(bench.$('#i'))).toBe('a');
  });

  it('sans focus, la touche part sur le corps de la page (raccourcis globaux)', async () => {
    bench = openBench('<p>x</p>');
    bench.record('keydown');
    await bench.actuators.pressKey({ key: '/' });
    expect(bench.log).toEqual(['keydown#body']);
  });

  it('la garde voit la touche et l’élément ciblé ; un refus n’envoie rien', async () => {
    bench = openBench('<input id="p" type="password" aria-label="Code" />', {
      refuse: (r) => (r.kind === 'press_key' ? refusal('SENSITIVE_FIELD') : undefined),
    });
    bench.$('#p').focus();
    bench.record(...KEYS);
    expect(await bench.actuators.pressKey({ key: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'SENSITIVE_FIELD' },
    });
    expect(bench.log).toEqual([]);
    expect(bench.guardRequests[0]).toMatchObject({ kind: 'press_key', key: 'a', element: bench.$('#p') });
    expect(valueOf(bench.$('#p'))).toBe('');
  });

  it.each([
    ['touche inconnue', { key: 'Entrée' }],
    ['plusieurs caractères', { key: 'ab' }],
    ['vide', { key: '' }],
    ['modifiers', { key: 'a', modifiers: ['Hyper'] }],
    ['pas du texte', { key: 3 }],
  ])('%s : INPUT_INVALID', async (_, params) => {
    bench = openBench('<input id="i" />');
    expect(await bench.actuators.pressKey(params as never)).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});

describe('ui.scroll', () => {
  /** Le faux navigateur n'a pas de mise en page : on donne à une zone des dimensions simulées. */
  function scrollable(b: Bench, selector: string, dims: { height: number; client: number }) {
    const el = b.$(selector);
    Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => dims.height });
    Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => dims.client });
    el.style.overflowY = 'auto';
    let top = 0;
    Object.defineProperty(el, 'scrollTop', {
      configurable: true,
      get: () => top,
      set: (v: number) => (top = Math.max(0, Math.min(v, dims.height - dims.client))),
    });
    el.scrollBy = ((o: { top?: number }) => {
      el.scrollTop += o.top ?? 0;
    }) as never;
    return el;
  }

  it('défile la zone survolée : roulette puis déplacement, et dit où l’on en est', async () => {
    bench = openBench('<div id="z"><button id="b">Ok</button></div>');
    scrollable(bench, '#z', { height: 1000, client: 400 });
    await bench.actuators.hover({ target: { name: 'Ok' } });
    bench.record('wheel');
    const result = await bench.actuators.scroll({ direction: 'down', amount: 250 });
    expect(result).toMatchObject({ ok: true, data: { moved: true, scrollTop: 250, atEnd: false } });
    expect(bench.log).toEqual(['wheel#z']);
    expect(bench.events[0]).toMatchObject({ deltaY: 250 });
    expect(await bench.actuators.scroll({ direction: 'down', amount: 9000 })).toMatchObject({
      data: { scrollTop: 600, atEnd: true },
    });
    expect(await bench.actuators.scroll({ direction: 'down', amount: 10 })).toMatchObject({
      data: { moved: false, atEnd: true },
    });
    expect(await bench.actuators.scroll({ direction: 'up', amount: 9000 })).toMatchObject({
      data: { scrollTop: 0, atEnd: true },
    });
  });

  it('une roulette annulée par la page ne défile pas', async () => {
    bench = openBench('<div id="z"><button>Ok</button></div>');
    scrollable(bench, '#z', { height: 1000, client: 400 });
    await bench.actuators.hover({ target: { name: 'Ok' } });
    bench.$('#z').addEventListener('wheel', (e) => e.preventDefault());
    expect(await bench.actuators.scroll({ direction: 'down', amount: 100 })).toMatchObject({ data: { moved: false } });
  });

  it('toTarget : amène l’élément à l’écran', async () => {
    bench = openBench('<button id="b">Loin</button>');
    let called = 0;
    bench.$('#b').scrollIntoView = (() => called++) as never;
    expect(await bench.actuators.scroll({ toTarget: { name: 'Loin' } })).toMatchObject({
      ok: true,
      data: { actionable: true },
    });
    expect(called).toBe(1);
  });

  it('toTarget absent : TARGET_NOT_FOUND ; la garde peut refuser', async () => {
    bench = openBench('<button>Ok</button>');
    expect(await bench.actuators.scroll({ toTarget: { name: 'Absent' } })).toMatchObject({
      ok: false,
      error: { code: 'TARGET_NOT_FOUND' },
    });
    await bench.close();
    bench = openBench('<button>Ok</button>', { refuse: () => refusal('FORBIDDEN_ZONE') });
    expect(await bench.actuators.scroll({ direction: 'down' })).toMatchObject({
      ok: false,
      error: { code: 'FORBIDDEN_ZONE' },
    });
  });

  it.each([
    ['ni direction ni cible', {}],
    ['les deux', { direction: 'down', toTarget: { name: 'a' } }],
    ['direction inconnue', { direction: 'bas' }],
    ['quantité négative', { direction: 'down', amount: -5 }],
  ])('%s : INPUT_INVALID', async (_, params) => {
    bench = openBench('<button>Ok</button>');
    expect(await bench.actuators.scroll(params as never)).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});
