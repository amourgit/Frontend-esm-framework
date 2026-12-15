/** `ref` : valable pour son instantané seulement ; `STALE_REF` dès que l'écran a trop changé. */
import { afterEach, describe, expect, it } from 'vitest';
import { openPage } from '../__tests__/pages.js';
import type { Page } from '../__tests__/pages.js';

let page: Page;
afterEach(async () => page?.browser.close());

const PAGE = '<button id="save">Enregistrer</button><input id="n" aria-label="Nom" /><p id="p">Texte</p>';

function read() {
  const snapshot = page.perception.describe();
  const ref = (name: string) => snapshot.elements.find((e) => e.name === name)!.ref;
  return { snapshot, ref };
}

describe('références', () => {
  it('retrouve l’élément d’une référence fraîche', () => {
    page = openPage(PAGE);
    const { snapshot, ref } = read();
    const found = page.perception.resolveRef(snapshot.snapshotId, ref('Enregistrer'));
    expect(found).toEqual({ ok: true, element: page.$('#save') });
  });

  it('une valeur saisie depuis ne rend pas la référence périmée', () => {
    page = openPage(PAGE);
    const { snapshot, ref } = read();
    (page.$('#n') as HTMLInputElement).value = 'Obame';
    expect(page.perception.resolveRef(snapshot.snapshotId, ref('Nom')).ok).toBe(true);
  });

  it.each([
    ['instantané inconnu', (s: string, r: string) => ['snap_inconnu', r]],
    ['référence inconnue', (s: string) => [s, 'ref_999']],
    ['référence d’un autre instantané', (s: string, r: string) => [s, `${r}x`]],
  ])('%s : STALE_REF', (_, args) => {
    page = openPage(PAGE);
    const { snapshot, ref } = read();
    const [id, key] = args(snapshot.snapshotId, ref('Enregistrer'));
    expect(page.perception.resolveRef(id, key)).toMatchObject({ ok: false, code: 'STALE_REF' });
  });

  it('élément retiré de la page : STALE_REF', () => {
    page = openPage(PAGE);
    const { snapshot, ref } = read();
    page.$('#save').remove();
    expect(page.perception.resolveRef(snapshot.snapshotId, ref('Enregistrer'))).toMatchObject({
      ok: false,
      code: 'STALE_REF',
    });
  });

  it('élément rendu à un autre usage (nom changé) : STALE_REF', () => {
    page = openPage(PAGE);
    const { snapshot, ref } = read();
    page.$('#save').textContent = 'Supprimer';
    expect(page.perception.resolveRef(snapshot.snapshotId, ref('Enregistrer'))).toMatchObject({ code: 'STALE_REF' });
  });

  it('rôle changé : STALE_REF', () => {
    page = openPage(PAGE);
    const { snapshot, ref } = read();
    page.$('#save').setAttribute('role', 'link');
    expect(page.perception.resolveRef(snapshot.snapshotId, ref('Enregistrer'))).toMatchObject({ code: 'STALE_REF' });
  });

  it('élément remplacé par un autre qui lui ressemble : la référence suit l’élément, pas son nom', () => {
    page = openPage(PAGE);
    const { snapshot, ref } = read();
    const twin = page.document.createElement('button');
    twin.textContent = 'Enregistrer';
    page.$('#save').replaceWith(twin);
    expect(page.perception.resolveRef(snapshot.snapshotId, ref('Enregistrer'))).toMatchObject({
      ok: false,
      code: 'STALE_REF',
    });
  });

  it('seuls les derniers instantanés restent valables', () => {
    page = openPage(PAGE, { keepSnapshots: 2 });
    const first = read();
    read();
    read();
    expect(page.perception.resolveRef(first.snapshot.snapshotId, first.ref('Enregistrer'))).toMatchObject({
      code: 'STALE_REF',
    });
  });

  it('un contenu masqué : seul le rôle est comparé, et le texte caché n’est pas conservé', () => {
    page = openPage('<div data-agent-sensitive><button id="b">Secret A</button></div>');
    const snapshot = page.perception.describe();
    page.$('#b').textContent = 'Secret B';
    expect(page.perception.resolveRef(snapshot.snapshotId, 'ref_1').ok).toBe(true);
  });
});
