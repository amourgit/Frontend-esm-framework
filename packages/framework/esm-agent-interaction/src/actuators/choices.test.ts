import { afterEach, describe, expect, it } from 'vitest';
import { openBench, textOf, valueOf } from './__tests__/bench.js';
import type { Bench } from './__tests__/bench.js';

let bench: Bench;
afterEach(async () => bench?.close());

const SELECT = `<label for="s">Service</label><select id="s"><option value="adm">Administration</option><option value="sco">Scolarité</option><option value="x" disabled>Fermé</option></select>`;

describe('ui.select_option, liste native', () => {
  it('par libellé (casse et accents ignorés) ou par valeur, avec input puis change', async () => {
    bench = openBench(SELECT);
    bench.record('input', 'change');
    expect(await bench.actuators.selectOption({ target: { label: 'Service' }, label: 'SCOLARITE' })).toMatchObject({
      ok: true,
      data: { mode: 'native', selected: 'Scolarité' },
    });
    expect(valueOf(bench.$('#s'))).toBe('sco');
    expect(bench.log).toEqual(['input#s', 'change#s']);
    await bench.actuators.selectOption({ target: { label: 'Service' }, value: 'adm' });
    expect(valueOf(bench.$('#s'))).toBe('adm');
  });

  it('option absente : TARGET_NOT_FOUND avec les options disponibles', async () => {
    bench = openBench(SELECT);
    const result = await bench.actuators.selectOption({ target: { label: 'Service' }, label: 'Finances' });
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'TARGET_NOT_FOUND' },
      data: { availableOptions: ['Administration', 'Scolarité', 'Fermé'] },
    });
  });

  it('options désactivée : NOT_INTERACTABLE ; deux options semblables : AMBIGUOUS_TARGET', async () => {
    bench = openBench(`${SELECT}<select id="t" aria-label="Double"><option>Oui</option><option>oui</option></select>`);
    expect(await bench.actuators.selectOption({ target: { label: 'Service' }, label: 'Fermé' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_INTERACTABLE' },
    });
    expect(await bench.actuators.selectOption({ target: { name: 'Double' }, label: 'oui' })).toMatchObject({
      ok: false,
      error: { code: 'AMBIGUOUS_TARGET' },
    });
  });

  it('liste à choix multiples : l’option s’ajoute à la sélection', async () => {
    bench = openBench('<select id="m" multiple aria-label="Tags"><option>a</option><option>b</option></select>');
    await bench.actuators.selectOption({ target: { name: 'Tags' }, label: 'a' });
    await bench.actuators.selectOption({ target: { name: 'Tags' }, label: 'b' });
    expect(Array.from((bench.$('#m') as HTMLSelectElement).selectedOptions).map((o) => o.value)).toEqual(['a', 'b']);
  });

  it('un composant qui annule le choix n’est pas déclaré réussi', async () => {
    bench = openBench(SELECT);
    bench.$('#s').addEventListener('change', () => ((bench.$('#s') as HTMLSelectElement).value = 'adm'));
    expect(await bench.actuators.selectOption({ target: { label: 'Service' }, label: 'Scolarité' })).toMatchObject({
      ok: false,
      error: { code: 'VERIFICATION_FAILED' },
    });
  });

  it('value et label : l’un des deux, pas les deux, pas aucun', async () => {
    bench = openBench(SELECT);
    for (const params of [{}, { value: 'a', label: 'b' }, { value: 3 }]) {
      expect(await bench.actuators.selectOption({ target: { label: 'Service' }, ...params } as never)).toMatchObject({
        ok: false,
        error: { code: 'INPUT_INVALID' },
      });
    }
  });

  it('les options d’un champ de zone sensible ne sont pas listées', async () => {
    bench = openBench(`<div data-agent-sensitive>${SELECT}</div>`);
    const result = await bench.actuators.selectOption({ target: { label: 'Service' }, label: 'Finances' });
    expect(result).toMatchObject({ ok: false, error: { code: 'TARGET_NOT_FOUND' } });
    expect(JSON.stringify(result)).not.toContain('Scolarité');
  });
});

describe('ui.select_option, liste construite', () => {
  const CUSTOM = `
    <button id="t" role="combobox" aria-expanded="false" aria-controls="lb" aria-label="Pays">Choisir</button>
    <div id="lb" role="listbox" hidden>
      <div role="option" data-value="ga" aria-selected="false">Gabon</div>
      <div role="option" data-value="tg" aria-selected="false">Togo</div>
    </div>`;

  function wire(b: Bench) {
    const trigger = b.$('#t');
    const box = b.$('#lb');
    trigger.addEventListener('click', () => {
      const open = trigger.getAttribute('aria-expanded') === 'true';
      trigger.setAttribute('aria-expanded', String(!open));
      box.hidden = open;
    });
    box.querySelectorAll('[role=option]').forEach((option) =>
      option.addEventListener('click', () => {
        option.setAttribute('aria-selected', 'true');
        trigger.textContent = option.textContent;
        trigger.setAttribute('aria-expanded', 'false');
        box.hidden = true;
      }),
    );
  }

  it('ouvre la liste, clique l’option par libellé', async () => {
    bench = openBench(CUSTOM);
    wire(bench);
    const result = await bench.actuators.selectOption({ target: { name: 'Pays' }, label: 'Togo' });
    expect(result).toMatchObject({ ok: true, data: { mode: 'custom' } });
    expect(textOf(bench.$('#t'))).toBe('Togo');
  });

  it('par valeur (data-value)', async () => {
    bench = openBench(CUSTOM);
    wire(bench);
    await bench.actuators.selectOption({ target: { name: 'Pays' }, value: 'ga' });
    expect(textOf(bench.$('#t'))).toBe('Gabon');
  });

  it('option inconnue : TARGET_NOT_FOUND ; liste qui ne s’ouvre pas : TARGET_NOT_FOUND', async () => {
    bench = openBench(CUSTOM);
    wire(bench);
    expect(await bench.actuators.selectOption({ target: { name: 'Pays' }, label: 'Mars' })).toMatchObject({
      ok: false,
      error: { code: 'TARGET_NOT_FOUND' },
    });
    await bench.close();
    bench = openBench('<button role="combobox" aria-label="Mort" aria-expanded="false">x</button>');
    expect(await bench.actuators.selectOption({ target: { name: 'Mort' }, label: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'TARGET_NOT_FOUND' },
    });
  });
});

describe('ui.toggle', () => {
  const BOXES = `<label><input type="checkbox" id="c" /> Je confirme</label><label><input type="radio" name="r" id="r1" /> Actif</label><label><input type="radio" name="r" id="r2" checked /> Inactif</label><div role="switch" aria-checked="false" aria-label="Alertes" tabindex="0" id="sw"></div>`;

  it('coche, décoche, inverse, et ne change rien si l’état est déjà le bon', async () => {
    bench = openBench(BOXES);
    expect(await bench.actuators.toggle({ target: { name: 'Je confirme' }, checked: true })).toMatchObject({
      ok: true,
      data: { checked: true, changed: true },
    });
    expect(await bench.actuators.toggle({ target: { name: 'Je confirme' }, checked: true })).toMatchObject({
      ok: true,
      data: { checked: true, changed: false },
    });
    expect(await bench.actuators.toggle({ target: { name: 'Je confirme' } })).toMatchObject({
      ok: true,
      data: { checked: false, changed: true },
    });
    expect((bench.$('#c') as HTMLInputElement).checked).toBe(false);
  });

  it('un clic annulé par la page n’est pas déclaré réussi', async () => {
    bench = openBench(BOXES);
    bench.$('#c').addEventListener('click', (e) => e.preventDefault());
    expect(await bench.actuators.toggle({ target: { name: 'Je confirme' }, checked: true })).toMatchObject({
      ok: false,
      error: { code: 'VERIFICATION_FAILED' },
      data: { checked: false },
    });
  });

  it('un bouton radio se coche, ne se décoche pas', async () => {
    bench = openBench(BOXES);
    expect(await bench.actuators.toggle({ target: { name: 'Actif' }, checked: true })).toMatchObject({ ok: true });
    expect((bench.$('#r2') as HTMLInputElement).checked).toBe(false);
    expect(await bench.actuators.toggle({ target: { name: 'Actif' }, checked: false })).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });

  it('un interrupteur construit (aria-checked) suit l’état de la page', async () => {
    bench = openBench(BOXES);
    bench
      .$('#sw')
      .addEventListener('click', () =>
        bench.$('#sw').setAttribute('aria-checked', String(bench.$('#sw').getAttribute('aria-checked') !== 'true')),
      );
    expect(await bench.actuators.toggle({ target: { name: 'Alertes' }, checked: true })).toMatchObject({
      ok: true,
      data: { checked: true },
    });
  });

  it('ce n’est pas une case : INPUT_INVALID ; checked non booléen : INPUT_INVALID', async () => {
    bench = openBench('<button>Ok</button>');
    expect(await bench.actuators.toggle({ target: { name: 'Ok' } })).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
    expect(await bench.actuators.toggle({ target: { name: 'Ok' }, checked: 'oui' as never })).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});
