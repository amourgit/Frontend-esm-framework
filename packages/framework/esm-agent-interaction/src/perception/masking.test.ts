/** Aucune valeur secrète ne sort de la perception : champs mot de passe et zones sensibles. */
import { afterEach, describe, expect, it } from 'vitest';
import { openPage } from '../__tests__/pages.js';
import type { Page } from '../__tests__/pages.js';

let page: Page;
afterEach(async () => page?.browser.close());

const SECRET = 'S3cret-Valeur-!42';

describe('masquage', () => {
  it('la valeur d’un champ mot de passe n’est jamais renvoyée', () => {
    page = openPage('<label>Mot de passe <input id="pw" type="password" /></label>');
    (page.$('#pw') as HTMLInputElement).value = SECRET;
    const snapshot = page.perception.describe();
    expect(snapshot.elements[0]).toMatchObject({ role: 'textbox', name: 'Mot de passe', value: null, masked: true });
    expect(JSON.stringify(snapshot)).not.toContain(SECRET);
  });

  it('le type est lu sans tenir compte de la casse', () => {
    page = openPage('<input id="pw" type="PassWord" aria-label="Code" />');
    (page.$('#pw') as HTMLInputElement).value = SECRET;
    expect(JSON.stringify(page.perception.describe())).not.toContain(SECRET);
  });

  it('data-agent-sensitive masque champs et contenus de la zone, et de ses descendants', () => {
    page = openPage(`
      <section data-agent-sensitive>
        <h2>Salaire : ${SECRET}</h2>
        <label>Montant <input id="m" type="text" /></label>
        <div><div><textarea id="t" aria-label="Commentaire"></textarea></div></div>
        <select id="s" aria-label="Niveau"><option selected>${SECRET}</option></select>
        <button>Voir ${SECRET}</button>
        <div role="status">${SECRET}</div>
        <div contenteditable="true" aria-label="Libre">${SECRET}</div>
      </section>
      <input aria-label="Public" value="visible" />`);
    (page.$('#m') as HTMLInputElement).value = SECRET;
    (page.$('#t') as HTMLTextAreaElement).value = SECRET;
    const snapshot = page.perception.describe();
    expect(JSON.stringify(snapshot)).not.toContain(SECRET);
    const [heading, amount, comment, level, button, status, free, open] = snapshot.elements;
    expect(heading).toMatchObject({ role: 'heading', name: null, masked: true });
    expect(amount).toMatchObject({ name: 'Montant', value: null, masked: true });
    expect(comment).toMatchObject({ name: 'Commentaire', value: null, masked: true });
    expect(level).toMatchObject({ name: 'Niveau', value: null, masked: true });
    expect(button).toMatchObject({ role: 'button', name: null, masked: true });
    expect(status).toMatchObject({ role: 'status', name: null, masked: true });
    expect(free).toMatchObject({ name: 'Libre', value: null, masked: true });
    expect(open).toMatchObject({ name: 'Public', value: 'visible' });
    expect(open).not.toHaveProperty('masked');
  });

  it('un nom masqué ne se lit pas non plus par aria-label ou par le titre de la page', () => {
    page = openPage(`<div data-agent-sensitive><button aria-label="Montant ${SECRET}">x</button></div>`);
    page.document.title = 'Page';
    expect(JSON.stringify(page.perception.describe())).not.toContain(SECRET);
  });

  it('les champs ordinaires ne sont pas masqués', () => {
    page = openPage('<input id="n" aria-label="Nom" />');
    (page.$('#n') as HTMLInputElement).value = 'Obame';
    const [field] = page.perception.describe().elements;
    expect(field.value).toBe('Obame');
    expect(field).not.toHaveProperty('masked');
  });
});
