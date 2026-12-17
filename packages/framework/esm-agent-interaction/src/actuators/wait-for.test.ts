import { afterEach, describe, expect, it } from 'vitest';
import { openBench } from './__tests__/bench.js';
import type { Bench } from './__tests__/bench.js';

let bench: Bench;
afterEach(async () => bench?.close());

describe('ui.wait_for', () => {
  it('déjà vrai : rend la main tout de suite', async () => {
    bench = openBench('<button>Ok</button>');
    const result = await bench.actuators.waitFor({
      condition: { observe: 'elementVisible', target: { name: 'Ok' } },
      timeoutMs: 1000,
    });
    expect(result).toMatchObject({ ok: true, data: { observed: { visible: true }, waitedMs: expect.any(Number) } });
    expect(result.durationMs).toBeLessThan(200);
  });

  it('attend qu’un élément apparaisse (changement de la page)', async () => {
    bench = openBench('<div id="z"></div>');
    setTimeout(() => (bench.$('#z').innerHTML = '<button>Prêt</button>'), 60);
    const result = await bench.actuators.waitFor({
      condition: { observe: 'elementVisible', target: { name: 'Prêt' } },
      timeoutMs: 2000,
    });
    expect(result.ok).toBe(true);
    expect(result.durationMs).toBeGreaterThanOrEqual(50);
  });

  it('à l’échéance : TIMEOUT, avec ce qui a été observé', async () => {
    bench = openBench('<p>Rien</p>');
    const result = await bench.actuators.waitFor({
      condition: { observe: 'textContains', text: 'Enregistré' },
      timeoutMs: 80,
    });
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'TIMEOUT', retryable: false },
      data: { observed: { present: false } },
    });
    expect(result.durationMs).toBeGreaterThanOrEqual(70);
  });

  it('un délai nul évalue une fois', async () => {
    bench = openBench('<p>Rien</p>');
    expect(
      await bench.actuators.waitFor({ condition: { observe: 'textContains', text: 'x' }, timeoutMs: 0 }),
    ).toMatchObject({ ok: false, error: { code: 'TIMEOUT' } });
  });

  it('texte présent, y compris dans une zone précisée', async () => {
    bench = openBench('<section aria-label="Résultats"><p>3 personnes trouvées</p></section><p>Autre</p>');
    expect(
      (
        await bench.actuators.waitFor({
          condition: { observe: 'textContains', text: 'PERSONNES trouvées', within: { name: 'Résultats' } },
          timeoutMs: 50,
        })
      ).ok,
    ).toBe(true);
    expect(
      (
        await bench.actuators.waitFor({
          condition: { observe: 'textContains', text: 'Autre', within: { name: 'Résultats' } },
          timeoutMs: 20,
        })
      ).ok,
    ).toBe(false);
  });

  it('route : change par navigation', async () => {
    bench = openBench('<p>x</p>', { url: 'https://egen.test/personnes' });
    const win = bench.doc.defaultView as Window;
    setTimeout(() => {
      win.history.pushState({}, '', '/personnes/12');
      win.dispatchEvent(new win.Event('popstate'));
    }, 40);
    expect(
      (await bench.actuators.waitFor({ condition: { observe: 'route', equals: '/personnes/12' }, timeoutMs: 1500 })).ok,
    ).toBe(true);
  });

  it('valeur d’un champ ; un champ secret n’est jamais comparé ni rendu', async () => {
    bench = openBench(
      '<input id="n" aria-label="Nom" value="Obame" /><input id="p" type="password" aria-label="Code" value="s3cret" /><div data-agent-sensitive><input id="s" aria-label="Salaire" value="900" /></div>',
    );
    expect(
      (
        await bench.actuators.waitFor({
          condition: { observe: 'fieldValue', target: { name: 'Nom' }, equals: 'Obame' },
          timeoutMs: 20,
        })
      ).ok,
    ).toBe(true);
    for (const name of ['Code', 'Salaire']) {
      const secret = await bench.actuators.waitFor({
        condition: { observe: 'fieldValue', target: { name }, equals: name === 'Code' ? 's3cret' : '900' },
        timeoutMs: 20,
      });
      expect(secret).toMatchObject({ ok: false, data: { observed: { masked: true } } });
      expect(JSON.stringify(secret)).not.toMatch(/s3cret|900/);
    }
  });

  it('fenêtre fermée', async () => {
    bench = openBench('<dialog id="d" open><button>Ok</button></dialog>');
    setTimeout(() => bench.$('#d').removeAttribute('open'), 50);
    expect((await bench.actuators.waitFor({ condition: { observe: 'dialogClosed' }, timeoutMs: 1500 })).ok).toBe(true);
  });

  it('une lecture par connecteur n’est pas du plan interface : INPUT_INVALID', async () => {
    bench = openBench('<p>x</p>');
    expect(
      await bench.actuators.waitFor({
        condition: { observe: 'recordField', record: { type: 'person', id: '1' }, field: 'nom', equals: 'a' } as never,
        timeoutMs: 20,
      }),
    ).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });

  it.each([
    ['délai négatif', { timeoutMs: -1 }],
    ['délai trop long', { timeoutMs: 200_000 }],
    ['condition absente', { condition: undefined }],
    ['condition sans type', { condition: {} }],
  ])('%s : INPUT_INVALID', async (_, extra) => {
    bench = openBench('<p>x</p>');
    const params = { condition: { observe: 'dialogClosed' }, ...extra };
    expect(await bench.actuators.waitFor(params as never)).toMatchObject({
      ok: false,
      error: { code: 'INPUT_INVALID' },
    });
  });

  it('interrompu : AbortError, sans réponse', async () => {
    bench = openBench('<p>x</p>');
    const controller = new AbortController();
    const pending = bench.actuators.waitFor(
      { condition: { observe: 'textContains', text: 'jamais' }, timeoutMs: 5000 },
      { signal: controller.signal },
    );
    setTimeout(() => controller.abort(), 30);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
