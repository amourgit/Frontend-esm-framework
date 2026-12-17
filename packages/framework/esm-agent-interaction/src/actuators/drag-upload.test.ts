import { afterEach, describe, expect, it, vi } from 'vitest';
import { openBench, refusal } from './__tests__/bench.js';
import type { Bench } from './__tests__/bench.js';

let bench: Bench;
afterEach(async () => bench?.close());

describe('ui.drag', () => {
  const NATIVE = '<div id="a" draggable="true" tabindex="0">Carte</div><div id="z" data-agent-id="zone">Zone</div>';

  it('glisser natif : dragstart, dragenter, dragover, drop, dragend, dans l’ordre, avec un transfert', async () => {
    bench = openBench(NATIVE);
    bench.$('#z').addEventListener('dragover', (e) => e.preventDefault());
    bench.record('pointerdown', 'dragstart', 'drag', 'dragenter', 'dragover', 'drop', 'dragend', 'pointerup');
    const result = await bench.actuators.drag({ from: { text: 'Carte' }, to: { declaredId: 'zone' } });
    expect(result).toMatchObject({ ok: true, data: { mode: 'native', dropped: true } });
    expect(bench.log).toEqual([
      'pointerdown#a',
      'dragstart#a',
      'drag#a',
      'dragenter#z',
      'dragover#z',
      'drop#z',
      'dragend#a',
      'pointerup#z',
    ]);
    expect((bench.events.find((e) => e.type === 'drop') as DragEvent).dataTransfer).toBeTruthy();
  });

  it('une zone qui n’accepte pas le dépôt : pas de drop, et on le dit', async () => {
    bench = openBench(NATIVE);
    bench.record('drop', 'dragleave', 'dragend');
    expect(await bench.actuators.drag({ from: { text: 'Carte' }, to: { declaredId: 'zone' } })).toMatchObject({
      ok: false,
      error: { code: 'NOT_INTERACTABLE' },
      data: { reason: 'drop-refused' },
    });
    expect(bench.log).toEqual(['dragleave#z', 'dragend#a']);
  });

  it('une page qui refuse de démarrer le glisser : NOT_INTERACTABLE', async () => {
    bench = openBench(NATIVE);
    bench.$('#a').addEventListener('dragstart', (e) => e.preventDefault());
    expect(await bench.actuators.drag({ from: { text: 'Carte' }, to: { declaredId: 'zone' } })).toMatchObject({
      data: { reason: 'drag-refused' },
    });
  });

  it('glisser au pointeur : pression, déplacements progressifs, relâchement sur la destination', async () => {
    bench = openBench(
      '<div id="a" role="button" tabindex="0" aria-label="Poignée">≡</div><div id="z" data-agent-id="zone">Zone</div>',
    );
    bench.record('pointerdown', 'pointermove', 'pointerup', 'click');
    const result = await bench.actuators.drag({ from: { name: 'Poignée' }, to: { declaredId: 'zone' } });
    expect(result).toMatchObject({ ok: true, data: { mode: 'pointer' } });
    const down = bench.log.indexOf('pointerdown#a');
    expect(down).toBeGreaterThanOrEqual(0);
    expect(bench.log.slice(down).filter((e) => e.startsWith('pointermove')).length).toBeGreaterThanOrEqual(8);
    expect(bench.log.at(-1)).toBe('pointerup#z');
    expect(bench.log).toContain('pointermove#z');
    expect(bench.log).not.toContain('click#a');
  });

  it('la garde voit la source et la destination ; sans accord, rien ne bouge', async () => {
    bench = openBench(NATIVE, { refuse: (r) => (r.kind === 'drag' ? refusal('FORBIDDEN_ZONE') : undefined) });
    bench.record('pointerdown', 'dragstart');
    expect(await bench.actuators.drag({ from: { text: 'Carte' }, to: { declaredId: 'zone' } })).toMatchObject({
      ok: false,
      error: { code: 'FORBIDDEN_ZONE' },
    });
    expect(bench.log).toEqual([]);
    expect(bench.guardRequests[0]).toMatchObject({ kind: 'drag', element: bench.$('#a'), to: bench.$('#z') });
  });

  it('une source ou une destination introuvable : erreur de cible, rien ne part', async () => {
    bench = openBench(NATIVE);
    bench.record('pointerdown');
    expect(await bench.actuators.drag({ from: { text: 'Carte' }, to: { name: 'Absente' } })).toMatchObject({
      ok: false,
      error: { code: 'TARGET_NOT_FOUND' },
    });
    expect(await bench.actuators.drag({ from: { text: 'Absente' }, to: { declaredId: 'zone' } })).toMatchObject({
      ok: false,
      error: { code: 'TARGET_NOT_FOUND' },
    });
    expect(bench.log).toEqual([]);
  });
});

describe('ui.upload', () => {
  const FIELD = '<label>Justificatif <input id="f" type="file" /></label>';
  /** Un fichier de la page elle-même (le faux navigateur a ses propres classes). */
  const file = () =>
    new (bench.doc.defaultView as unknown as { File: typeof File }).File(['contenu'], 'justificatif.pdf', {
      type: 'application/pdf',
    });

  it('joint le fichier du stockage par son identifiant, avec input puis change', async () => {
    const load = vi.fn(async () => file());
    bench = openBench(FIELD, { files: { load } });
    bench.record('input', 'change');
    const result = await bench.actuators.upload({ target: { label: 'Justificatif' }, fileId: 'file_42' });
    expect(result).toMatchObject({ ok: true, data: { fileName: 'justificatif.pdf', size: 7 } });
    expect(load).toHaveBeenCalledWith('file_42', expect.objectContaining({}));
    expect((bench.$('#f') as HTMLInputElement).files?.[0]?.name).toBe('justificatif.pdf');
    expect(bench.log).toEqual(['input#f', 'change#f']);
  });

  it('le bouton qui commande un champ caché mène à son champ', async () => {
    bench = openBench(
      '<div><button id="b" aria-controls="f">Choisir un fichier</button><input id="f" type="file" hidden /></div>',
      {
        files: { load: async () => file() },
      },
    );
    expect(await bench.actuators.upload({ target: { name: 'Choisir un fichier' }, fileId: 'f1' })).toMatchObject({
      ok: true,
    });
    expect((bench.$('#f') as HTMLInputElement).files).toHaveLength(1);
  });

  it('fichier inconnu de la plateforme : FILE_NOT_ALLOWED, rien de joint', async () => {
    bench = openBench(FIELD, {
      files: {
        load: async () => {
          throw new Error('chemin /etc/passwd introuvable');
        },
      },
    });
    const result = await bench.actuators.upload({ target: { label: 'Justificatif' }, fileId: 'nope' });
    expect(result).toMatchObject({ ok: false, error: { code: 'FILE_NOT_ALLOWED' } });
    expect(JSON.stringify(result)).not.toContain('passwd');
    expect((bench.$('#f') as HTMLInputElement).files).toHaveLength(0);
  });

  it('sans stockage branché : FILE_NOT_ALLOWED ; la garde voit le fileId', async () => {
    bench = openBench(FIELD);
    expect(await bench.actuators.upload({ target: { label: 'Justificatif' }, fileId: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'FILE_NOT_ALLOWED', message: expect.stringContaining('stockage') },
    });
    expect(bench.guardRequests[0]).toMatchObject({ kind: 'upload', fileId: 'a' });
  });

  it('un élément sans champ de fichier : INPUT_INVALID ; champ désactivé : NOT_INTERACTABLE', async () => {
    bench = openBench('<button>Ok</button><label>Pièce <input type="file" disabled /></label>', {
      files: { load: async () => file() },
    });
    expect(await bench.actuators.upload({ target: { name: 'Ok' }, fileId: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
    expect(await bench.actuators.upload({ target: { label: 'Pièce' }, fileId: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_INTERACTABLE' },
    });
  });

  it('le bouton d’un champ de fichier désactivé : NOT_INTERACTABLE, rien de joint', async () => {
    bench = openBench('<button id="b" aria-controls="f">Choisir</button><input id="f" type="file" disabled hidden />', {
      files: { load: async () => file() },
    });
    expect(await bench.actuators.upload({ target: { name: 'Choisir' }, fileId: 'a' })).toMatchObject({
      ok: false,
      error: { code: 'NOT_INTERACTABLE' },
      data: { reason: 'disabled' },
    });
    expect((bench.$('#f') as HTMLInputElement).files).toHaveLength(0);
  });

  it.each([
    ['vide', ''],
    ['blanc', '  '],
    ['trop long', 'x'.repeat(201)],
    ['pas un texte', 12],
  ])('fileId %s : INPUT_INVALID', async (_, fileId) => {
    bench = openBench(FIELD, { files: { load: async () => file() } });
    expect(await bench.actuators.upload({ target: { label: 'Justificatif' }, fileId } as never)).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });
});
