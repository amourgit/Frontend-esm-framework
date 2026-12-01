import { afterEach, describe, expect, it } from 'vitest';
import { createFakeBrowser } from './fake-browser.js';
import type { FakeBrowser } from './fake-browser.js';

const opened: FakeBrowser[] = [];
const open = (options?: Parameters<typeof createFakeBrowser>[0]): FakeBrowser => {
  const browser = createFakeBrowser(options);
  opened.push(browser);
  return browser;
};
afterEach(async () => {
  await Promise.all(opened.splice(0).map((b) => b.close()));
});

describe('createFakeBrowser', () => {
  it('a une adresse par défaut et un corps vide', () => {
    const { window, document } = open();
    expect(window.location.href).toBe('https://egen.test/');
    expect(document.body.children).toHaveLength(0);
  });

  it('charge le contenu initial et permet de le lire comme dans un navigateur', () => {
    const { document } = open({
      html: '<form><label for="n">Nom</label><input id="n" name="lastname"></form><button id="ok">Enregistrer</button>',
    });
    expect(document.querySelector('button#ok')?.textContent).toBe('Enregistrer');
    expect(document.querySelector('input[name="lastname"]')?.getAttribute('id')).toBe('n');
  });

  it('exécute de vrais gestes : un clic déclenche son écouteur, une saisie change la valeur', () => {
    const { document, window } = open({ html: '<button id="ok">OK</button><input id="n">' });
    let clicks = 0;
    document.getElementById('ok')?.addEventListener('click', () => clicks++);
    (document.getElementById('ok') as unknown as { click(): void }).click();
    const input = document.getElementById('n') as unknown as { value: string };
    input.value = 'Mbadinga';
    expect(clicks).toBe(1);
    expect(input.value).toBe('Mbadinga');
    expect(window.document).toBe(document);
  });

  it('accepte une adresse de départ et une taille d’écran', () => {
    const { window } = open({ url: 'https://egen.test/personnes', width: 400, height: 700 });
    expect(window.location.pathname).toBe('/personnes');
    expect(window.innerWidth).toBe(400);
    expect(window.innerHeight).toBe(700);
  });

  it('navigate change l’adresse à partir d’un chemin ou d’une adresse complète', () => {
    const browser = open();
    browser.navigate('/personnes/42');
    expect(browser.window.location.pathname).toBe('/personnes/42');
    browser.navigate('https://egen.test/accueil?x=1');
    expect(browser.window.location.pathname + browser.window.location.search).toBe('/accueil?x=1');
  });

  it('deux navigateurs sont indépendants', () => {
    const a = open({ html: '<p>a</p>' });
    const b = open({ html: '<p>b</p>' });
    expect(a.document.body.innerHTML).toBe('<p>a</p>');
    expect(b.document.body.innerHTML).toBe('<p>b</p>');
  });
});
