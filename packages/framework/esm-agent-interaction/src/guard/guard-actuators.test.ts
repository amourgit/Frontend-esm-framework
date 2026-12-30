/** La vraie garde branchée sur les actionneurs : un refus, et aucun événement ne part. */
import { afterEach, describe, expect, it } from 'vitest';
import { openBench } from '../actuators/__tests__/bench.js';
import type { Bench } from '../actuators/__tests__/bench.js';
import { createActuators } from '../actuators/index.js';
import { createLocalGuard } from './local-guard.js';

let bench: Bench;
afterEach(async () => bench?.close());

function open(html: string) {
  bench = openBench(html, { url: 'https://app.egen.test/' });
  const load = async () => new (bench.doc.defaultView as unknown as { File: typeof File }).File(['x'], 'a.pdf');
  const actuators = createActuators({
    resolver: bench.resolver,
    perception: bench.perception,
    guard: createLocalGuard({ document: bench.doc }),
    document: bench.doc,
    files: { load },
    waitForTargetMs: 40,
  });
  bench.record('pointerdown', 'click', 'keydown', 'input', 'change', 'submit', 'drop');
  return actuators;
}

describe('garde et actionneurs', () => {
  it('mot de passe : rien ne part, rien n’est écrit', async () => {
    const actuators = open('<label>Mot de passe <input id="p" type="password" /></label>');
    expect(await actuators.type({ target: { label: 'Mot de passe' }, text: 'abc' })).toMatchObject({
      ok: false,
      error: { code: 'SENSITIVE_FIELD' },
    });
    bench.$('#p').focus();
    expect(await actuators.pressKey({ key: 'a' })).toMatchObject({ error: { code: 'SENSITIVE_FIELD' } });
    expect(bench.log).toEqual([]);
  });

  it('lien et saisie validée vers une autre origine', async () => {
    const actuators = open(
      '<a href="https://evil.test/">Sortir</a><form action="https://evil.test/"><input aria-label="Q" /></form>',
    );
    expect(await actuators.click({ target: { name: 'Sortir' } })).toMatchObject({
      error: { code: 'NAVIGATION_BLOCKED' },
    });
    expect(await actuators.type({ target: { name: 'Q' }, text: 'a', submit: true })).toMatchObject({
      error: { code: 'NAVIGATION_BLOCKED' },
    });
    expect(bench.log).toEqual([]);
  });

  it('une option de liste construite, hors du déclencheur, est jugée avant d’être cliquée', async () => {
    const actuators = open(`<button role="combobox" aria-label="Menu" aria-expanded="true" aria-controls="lb">x</button>
      <div id="lb" role="listbox"><a role="option" href="https://evil.test/">Sortir</a></div>`);
    let clicked = 0;
    bench.$('[role=option]').addEventListener('click', (e) => (e.preventDefault(), clicked++));
    expect(await actuators.selectOption({ target: { name: 'Menu' }, label: 'Sortir' })).toMatchObject({
      error: { code: 'NAVIGATION_BLOCKED' },
    });
    expect(clicked).toBe(0);
  });

  it('un champ de fichier en zone interdite, commandé de l’extérieur, ne reçoit rien', async () => {
    const actuators = open(
      '<button aria-controls="f">Joindre</button><div data-agent-forbidden><input id="f" type="file" /></div>',
    );
    expect(await actuators.upload({ target: { name: 'Joindre' }, fileId: 'abc' })).toMatchObject({
      error: { code: 'FORBIDDEN_ZONE' },
    });
    expect((bench.$('#f') as HTMLInputElement).files).toHaveLength(0);
  });

  it('un geste permis passe', async () => {
    const actuators = open('<a href="#x">Section</a>');
    expect(await actuators.click({ target: { name: 'Section' } })).toMatchObject({ ok: true });
  });
});
