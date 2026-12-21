import { afterEach, describe, expect, it } from 'vitest';
import { openBench, refusal, textOf, valueOf } from './__tests__/bench.js';
import type { Bench } from './__tests__/bench.js';

let bench: Bench;
afterEach(async () => bench?.close());

const FIELD = '<label for="n">Nom</label><input id="n" />';
const KEYS = ['keydown', 'keypress', 'beforeinput', 'input', 'keyup', 'change'];

describe('ui.type', () => {
  it('écrit caractère par caractère, avec les événements d’un clavier', async () => {
    bench = openBench(FIELD);
    bench.record(...KEYS);
    const result = await bench.actuators.type({ target: { label: 'Nom' }, text: 'Ob' });
    expect(result).toMatchObject({ ok: true, data: { length: 2 } });
    expect(valueOf(bench.$('#n'))).toBe('Ob');
    expect(bench.log).toEqual([
      'keydown#n',
      'keypress#n',
      'beforeinput#n',
      'input#n',
      'keyup#n',
      'keydown#n',
      'keypress#n',
      'beforeinput#n',
      'input#n',
      'keyup#n',
    ]);
    const first = bench.events.find((e) => e.type === 'keydown') as KeyboardEvent;
    expect(first).toMatchObject({ key: 'O', code: 'KeyO' });
    const inputs = bench.events.filter((e) => e.type === 'input') as InputEvent[];
    expect(inputs.map((e) => [e.inputType, e.data])).toEqual([
      ['insertText', 'O'],
      ['insertText', 'b'],
    ]);
  });

  it('remplace le contenu par défaut, ajoute si on le demande', async () => {
    bench = openBench('<input id="n" aria-label="Nom" value="Dupont" />');
    await bench.actuators.type({ target: { name: 'Nom' }, text: 'Obame' });
    expect(valueOf(bench.$('#n'))).toBe('Obame');
    await bench.actuators.type({ target: { name: 'Nom' }, text: '-Ondo', clear: false });
    expect(valueOf(bench.$('#n'))).toBe('Obame-Ondo');
  });

  it('pose la valeur par le mécanisme natif, que les composants React ne contournent pas', async () => {
    bench = openBench(FIELD);
    const input = bench.$('#n') as HTMLInputElement;
    let instanceWrites = 0;
    const proto = Object.getPrototypeOf(input);
    const native = Object.getOwnPropertyDescriptor(proto, 'value')!;
    Object.defineProperty(input, 'value', {
      configurable: true,
      get: () => native.get!.call(input),
      set: (v: string) => {
        instanceWrites++;
        native.set!.call(input, v);
      },
    });
    await bench.actuators.type({ target: { label: 'Nom' }, text: 'abc' });
    expect(instanceWrites).toBe(0);
    expect(input.value).toBe('abc');
  });

  it('une valeur déjà posée par la page à chaque caractère est reprise (champ contrôlé)', async () => {
    bench = openBench(FIELD);
    const input = bench.$('#n') as HTMLInputElement;
    input.addEventListener('input', () => {
      input.value = input.value.toUpperCase();
    });
    const result = await bench.actuators.type({ target: { label: 'Nom' }, text: 'abc' });
    expect(input.value).toBe('ABC');
    expect(result).toMatchObject({ ok: false, error: { code: 'VERIFICATION_FAILED' } });
  });

  it('un champ qui refuse la saisie (réinitialisé par la page) n’est pas déclaré réussi', async () => {
    bench = openBench(FIELD);
    const input = bench.$('#n') as HTMLInputElement;
    input.addEventListener('input', () => (input.value = ''));
    const result = await bench.actuators.type({ target: { label: 'Nom' }, text: 'abc' });
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'VERIFICATION_FAILED', retryable: false },
      data: { expectedLength: 3, actualLength: 0 },
    });
  });

  it('respecte la longueur maximale du champ', async () => {
    bench = openBench('<input id="n" aria-label="Code" maxlength="4" />');
    const result = await bench.actuators.type({ target: { name: 'Code' }, text: '1234567' });
    expect(valueOf(bench.$('#n'))).toBe('1234');
    expect(result.ok).toBe(true);
  });

  it('une touche annulée par la page n’écrit rien, et on le dit', async () => {
    bench = openBench(FIELD);
    bench.$('#n').addEventListener('keydown', (e) => (e as KeyboardEvent).key === 'x' && e.preventDefault());
    const result = await bench.actuators.type({ target: { label: 'Nom' }, text: 'axb' });
    expect(valueOf(bench.$('#n'))).toBe('ab');
    expect(result).toMatchObject({ ok: false, error: { code: 'VERIFICATION_FAILED' } });
  });

  it('le texte saisi n’est jamais renvoyé dans le résultat', async () => {
    bench = openBench(FIELD);
    const result = await bench.actuators.type({ target: { label: 'Nom' }, text: 'Secret-Obame' });
    expect(JSON.stringify(result)).not.toContain('Secret');
  });
});

describe('formes de champs', () => {
  it('une zone de texte accepte les retours à la ligne ; Entrée n’y envoie pas le formulaire', async () => {
    bench = openBench('<form><textarea id="t" aria-label="Note"></textarea></form>');
    let submits = 0;
    bench.$('form').addEventListener('submit', (e) => (e.preventDefault(), submits++));
    const result = await bench.actuators.type({ target: { name: 'Note' }, text: 'a\nb', submit: true });
    expect(valueOf(bench.$('#t'))).toBe('a\nb');
    expect(result.ok).toBe(true);
    expect(submits).toBe(0);
  });

  it('submit : Entrée valide et envoie le formulaire', async () => {
    bench = openBench(`<form><input id="n" aria-label="Recherche" /></form>`);
    let submits = 0;
    bench.$('form').addEventListener('submit', (e) => (e.preventDefault(), submits++));
    bench.record('keydown');
    await bench.actuators.type({ target: { name: 'Recherche' }, text: 'a', submit: true });
    expect(submits).toBe(1);
    expect(bench.log.at(-1)).toBe('keydown#n');
  });

  it('un champ de date reçoit sa valeur d’un bloc, avec input puis change', async () => {
    bench = openBench('<input id="d" type="date" aria-label="Début" />');
    bench.record('input', 'change', 'keydown');
    await bench.actuators.type({ target: { name: 'Début' }, text: '2026-12-14' });
    expect(valueOf(bench.$('#d'))).toBe('2026-12-14');
    expect(bench.log).toEqual(['input#d', 'change#d']);
  });

  it('une zone éditable reçoit le texte', async () => {
    bench = openBench('<div id="e" contenteditable="true" aria-label="Éditeur"></div>');
    await bench.actuators.type({ target: { name: 'Éditeur' }, text: 'Bonjour' });
    expect(textOf(bench.$('#e'))).toBe('Bonjour');
  });

  it('un élément qui ne reçoit pas de texte : INPUT_INVALID ; un champ en lecture seule : NOT_INTERACTABLE', async () => {
    bench = openBench('<button>Ok</button><input id="r" aria-label="Fixe" readonly value="x" />');
    bench.record('keydown');
    expect(await bench.actuators.type({ target: { name: 'Ok' }, text: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
    expect(await bench.actuators.type({ target: { name: 'Fixe' }, text: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_INTERACTABLE' },
      data: { reason: 'readonly' },
    });
    expect(bench.log).toEqual([]);
  });

  it.each([
    ['texte non texte', { text: 3 }],
    ['trop long', { text: 'a'.repeat(10_001) }],
  ])('%s : INPUT_INVALID', async (_, extra) => {
    bench = openBench(FIELD);
    expect(await bench.actuators.type({ target: { label: 'Nom' }, ...(extra as object) } as never)).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});

describe('garde, focus et change', () => {
  it('la garde voit le texte et peut refuser un champ secret sans qu’une touche parte', async () => {
    bench = openBench('<label>Mot de passe <input id="p" type="password" /></label>', {
      refuse: (r) =>
        r.kind === 'type' && (r.element as HTMLInputElement).type === 'password'
          ? refusal('SENSITIVE_FIELD')
          : undefined,
    });
    bench.record(...KEYS);
    const result = await bench.actuators.type({ target: { label: 'Mot de passe' }, text: 'abc' });
    expect(result).toMatchObject({ ok: false, error: { code: 'SENSITIVE_FIELD' } });
    expect(bench.log).toEqual([]);
    expect(valueOf(bench.$('#p'))).toBe('');
    expect(bench.guardRequests[0]).toMatchObject({ kind: 'type', text: 'abc' });
  });

  it('un humain clique d’abord dans le champ : il a le focus', async () => {
    bench = openBench(FIELD);
    bench.record('mousedown', 'click');
    await bench.actuators.type({ target: { label: 'Nom' }, text: 'a' });
    expect(bench.log).toEqual(['mousedown#n', 'click#n']);
    expect(bench.doc.activeElement).toBe(bench.$('#n'));
  });

  it('le change d’un champ saisi part quand on passe à autre chose, pas avant', async () => {
    bench = openBench('<input id="a" aria-label="A" /><input id="b" aria-label="B" />');
    bench.record('change');
    await bench.actuators.type({ target: { name: 'A' }, text: 'x' });
    expect(bench.log).toEqual([]);
    await bench.actuators.type({ target: { name: 'B' }, text: 'y' });
    expect(bench.log).toEqual(['change#a']);
    await bench.actuators.click({ target: { name: 'A' } });
    expect(bench.log).toEqual(['change#a', 'change#b']);
  });

  it('retaper dans le même champ ne le quitte pas : pas de change entre deux saisies', async () => {
    bench = openBench('<input id="a" aria-label="A" />');
    bench.record('change');
    await bench.actuators.type({ target: { name: 'A' }, text: 'x' });
    await bench.actuators.type({ target: { name: 'A' }, text: 'y' });
    expect(bench.log).toEqual([]);
  });

  it('interrompu au milieu : la saisie s’arrête là, sans réponse', async () => {
    bench = openBench(FIELD, { typeDelayMs: 5 });
    const controller = new AbortController();
    const pending = bench.actuators.type(
      { target: { label: 'Nom' }, text: 'abcdefghij' },
      { signal: controller.signal },
    );
    // On aborte dès qu'un caractère est posé : le délai fixe était flaky, la
    // résolution de cible + la stabilisation peuvent dépasser les 22 ms.
    const input = bench.$('#n') as HTMLInputElement;
    const deadline = Date.now() + 2000;
    while (input.value.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 1));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(input.value.length).toBeGreaterThan(0);
    expect(input.value.length).toBeLessThan(10);
  });
});
