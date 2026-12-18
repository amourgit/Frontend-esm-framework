import { afterEach, describe, expect, it } from 'vitest';
import type { UiElement } from '@egen-civitas/esm-agent-protocol';
import { FORM_PAGE, openPage } from '../__tests__/pages.js';
import type { Page } from '../__tests__/pages.js';

let page: Page;
afterEach(async () => page?.browser.close());

const find = (elements: UiElement[], role: string, name: string) =>
  elements.find((e) => e.role === role && e.name === name);

describe('lecture d’une page de formulaire', () => {
  it('retient les contrôles et les repères, avec leur nom accessible', () => {
    page = openPage(FORM_PAGE);
    const { elements } = page.perception.describe();
    const seen = elements.map((e) => `${e.role}:${e.name}`);
    expect(seen).toEqual([
      'banner:',
      'link:Accueil',
      'navigation:Principal',
      'link:Personnes',
      'link:Sites',
      'main:',
      'heading:Nouveau vacataire',
      'form:Vacataire',
      'textbox:Nom',
      'textbox:Courriel',
      'combobox:Service',
      'checkbox:Je confirme',
      'radio:Actif',
      'radio:Inactif',
      'textbox:Note',
      'button:Enregistrer',
      'button:Supprimer',
      'button:Archiver',
      'contentinfo:',
    ]);
  });

  it('renvoie valeurs, états, déclarations et risques', () => {
    page = openPage(FORM_PAGE);
    const { elements } = page.perception.describe();
    expect(find(elements, 'textbox', 'Nom')).toMatchObject({
      value: '',
      state: { required: true, invalid: false, disabled: false },
      declaredId: 'person:lastname',
      riskHint: null,
      visible: true,
      frameId: 'main',
    });
    expect(find(elements, 'textbox', 'Courriel')).toMatchObject({ value: 'pas-un-courriel', state: { invalid: true } });
    expect(find(elements, 'combobox', 'Service')?.value).toBe('Scolarité');
    expect(find(elements, 'checkbox', 'Je confirme')?.state.checked).toBe(true);
    expect(find(elements, 'radio', 'Actif')?.state.checked).toBe(true);
    expect(find(elements, 'radio', 'Inactif')?.state.checked).toBe(false);
    expect(find(elements, 'textbox', 'Note')?.value).toBe('Bonjour');
    expect(find(elements, 'heading', 'Nouveau vacataire')?.state.level).toBe(1);
    expect(find(elements, 'button', 'Enregistrer')?.riskHint).toBe('reversible');
    expect(find(elements, 'button', 'Supprimer')?.riskHint).toBe('irreversible');
    expect(find(elements, 'button', 'Archiver')?.state.disabled).toBe(true);
    expect(find(elements, 'button', 'Enregistrer')).not.toHaveProperty('value');
  });

  it('numérote les références dans l’ordre de la page et donne l’état général', () => {
    page = openPage(FORM_PAGE, {}, 'https://egen.test/personnes/nouveau?x=1');
    page.document.title = 'Nouveau vacataire';
    (page.$('#nom') as HTMLElement).focus();
    const snapshot = page.perception.describe();
    expect(snapshot.elements.map((e) => e.ref).slice(0, 3)).toEqual(['ref_1', 'ref_2', 'ref_3']);
    expect(snapshot).toMatchObject({
      route: '/personnes/nouveau?x=1',
      title: 'Nouveau vacataire',
      dialogOpen: false,
      truncated: false,
    });
    expect(snapshot.elements.find((e) => e.ref === snapshot.focus)?.name).toBe('Nom');
    expect(snapshot.snapshotId).toMatch(/^snap_/);
  });

  it('chaque lecture a son identifiant', () => {
    page = openPage(FORM_PAGE);
    const ids = new Set([1, 2, 3].map(() => page.perception.describe().snapshotId));
    expect(ids.size).toBe(3);
  });

  it('un risque déclaré inconnu est ignoré', () => {
    page = openPage('<button data-agent-risk="whatever">Ok</button>');
    expect(page.perception.describe().elements[0].riskHint).toBeNull();
  });
});

describe('ce qui est retenu', () => {
  it('rôles explicites, éléments focalisables et zones éditables', () => {
    page = openPage(`
      <div role="button" aria-label="Fermer">x</div>
      <div role="tab" aria-selected="true">Général</div>
      <div role="checkbox" aria-checked="mixed" aria-label="Tout">.</div>
      <span tabindex="0">Raccourci</span>
      <span tabindex="-1">Hors ordre de tabulation</span>
      <div contenteditable="true" aria-label="Éditeur">Texte libre</div>
      <div role="status">Enregistré</div>
      <p>Du décor</p><div>Encore du décor</div>`);
    const { elements } = page.perception.describe();
    expect(elements.map((e) => `${e.role}:${e.name}`)).toEqual([
      'button:Fermer',
      'tab:Général',
      'checkbox:Tout',
      'generic:Raccourci',
      'textbox:Éditeur',
      'status:Enregistré',
    ]);
    expect(elements[1].state.selected).toBe(true);
    expect(elements[2].state.checked).toBe('mixed');
    expect(elements[4].value).toBe('Texte libre');
  });

  it('un en-tête ou un pied de page dans une section n’est pas un repère', () => {
    page = openPage('<article><header>Titre</header><footer>Fin</footer></article><header>Site</header>');
    expect(page.perception.describe().elements.map((e) => e.role)).toEqual(['banner']);
  });

  it('un lien sans adresse et un champ caché ne comptent pas', () => {
    page = openPage('<a>Ancre</a><input type="hidden" value="x" /><a href="/ok">Ok</a>');
    expect(page.perception.describe().elements.map((e) => e.name)).toEqual(['Ok']);
  });

  it('bouton ouvert ou fermé, case mixte, détails', () => {
    page = openPage(`
      <button aria-expanded="true">Menu</button><button aria-pressed="true">Gras</button>
      <details><summary>Plus</summary><a href="/x">Caché tant que fermé</a></details>
      <details open><summary>Moins</summary><a href="/y">Visible</a></details>`);
    const { elements } = page.perception.describe();
    expect(elements.map((e) => e.name)).toEqual(['Menu', 'Gras', 'Plus', 'Moins', 'Visible']);
    expect(elements[0].state.expanded).toBe(true);
    expect(elements[1].state.pressed).toBe(true);
    expect(elements[2].state.expanded).toBe(false);
    expect(elements[3].state.expanded).toBe(true);
  });

  it('un champ dans un fieldset désactivé est désactivé', () => {
    page = openPage('<fieldset disabled><label>Nom <input /></label></fieldset>');
    expect(page.perception.describe().elements[0].state.disabled).toBe(true);
  });
});

describe('listes', () => {
  it('les options d’une liste native ne sont pas listées, celles d’une liste construite le sont', () => {
    page = openPage(`
      <select aria-label="Pays"><option>Gabon</option><option>Togo</option></select>
      <div role="listbox" aria-label="Langues"><div role="option" aria-selected="true">Français</div></div>`);
    expect(page.perception.describe().elements.map((e) => `${e.role}:${e.name}`)).toEqual([
      'combobox:Pays',
      'listbox:Langues',
      'option:Français',
    ]);
  });
});

describe('ce qui est écarté', () => {
  it('masqué de toutes les façons, ainsi que ses enfants', () => {
    page = openPage(`
      <button hidden>H</button>
      <button style="display:none">D</button>
      <div style="display:none"><button>Enfant de D</button></div>
      <div aria-hidden="true"><button>Aria</button></div>
      <div inert><button>Inerte</button></div>
      <button style="visibility:hidden">V</button>
      <script>var x = 1</script><style>a{}</style><template><button>T</button></template>
      <button>Visible</button>`);
    expect(page.perception.describe().elements.map((e) => e.name)).toEqual(['Visible']);
  });

  it('une zone interdite à l’agent n’est pas décrite', () => {
    page = openPage(`
      <button>Libre</button>
      <section data-agent-forbidden><button>Autoriser</button><input aria-label="Code" /></section>`);
    expect(page.perception.describe().elements.map((e) => e.name)).toEqual(['Libre']);
  });

  it('mais une fenêtre ouverte se sait, même dans une zone interdite', () => {
    page = openPage('<div data-agent-forbidden role="dialog" aria-label="Accord"><button>Oui</button></div>');
    const snapshot = page.perception.describe();
    expect(snapshot.dialogOpen).toBe(true);
    expect(snapshot.elements).toEqual([]);
  });

  it('les fenêtres sont repérées : dialog ouvert, rôle dialog, aria-modal', () => {
    for (const html of [
      '<dialog open><button>Ok</button></dialog>',
      '<div role="alertdialog" aria-label="A">x</div>',
      '<div aria-modal="true">x</div>',
    ]) {
      page = openPage(html);
      expect(page.perception.describe().dialogOpen).toBe(true);
      void page.browser.close();
    }
    page = openPage('<dialog><button>Fermé</button></dialog><button>Ok</button>');
    expect(page.perception.describe().dialogOpen).toBe(false);
  });
});

describe('mise en page', () => {
  it('sans boîte à l’écran, un élément n’est pas visible ; les bornes sont celles du navigateur', () => {
    page = openPage('<button id="a">A</button><button id="b">B</button>', { useLayout: true });
    const rect = (x: number, y: number, width: number, height: number) => () => ({ x, y, width, height });
    (page.$('#a') as HTMLElement).getBoundingClientRect = rect(10.4, 20.6, 100.2, 40) as never;
    (page.$('#b') as HTMLElement).getBoundingClientRect = rect(0, 0, 0, 0) as never;
    const { elements } = page.perception.describe();
    expect(elements.map((e) => e.name)).toEqual(['A']);
    expect(elements[0].bounds).toEqual({ x: 10, y: 21, w: 100, h: 40 });
  });
});

describe('sous-arbres', () => {
  it('se limite à la racine demandée', () => {
    page = openPage('<button>Dehors</button><div id="zone"><button>Dedans</button></div>');
    const { elements } = page.perception.describe({ root: page.$('#zone') });
    expect(elements.map((e) => e.name)).toEqual(['Dedans']);
  });

  it('refuse une racine détachée de la page', () => {
    page = openPage('<div id="z"></div>');
    const orphan = page.document.createElement('div');
    expect(() => page.perception.describe({ root: orphan })).toThrow(RangeError);
  });

  it('lit un arbre d’ombre ouvert', () => {
    page = openPage('<div id="host"></div>');
    const root = page.$('#host').attachShadow({ mode: 'open' });
    root.innerHTML = '<button>Dans l’ombre</button>';
    expect(page.perception.describe().elements.map((e) => e.name)).toEqual(['Dans l’ombre']);
  });
});

describe('plafonds', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => `<button>B${i}</button>`).join('');

  it('coupe à maxElements et le dit', () => {
    page = openPage(many(10));
    const snapshot = page.perception.describe({ maxElements: 4 });
    expect(snapshot.elements).toHaveLength(4);
    expect(snapshot.truncated).toBe(true);
  });

  it('pile au plafond, la liste n’est pas tronquée', () => {
    page = openPage(many(4));
    expect(page.perception.describe({ maxElements: 4 })).toMatchObject({ truncated: false });
  });

  it('le plafond absolu s’impose à la demande', () => {
    page = openPage(many(10), { hardMaxElements: 3 });
    expect(page.perception.describe({ maxElements: 999 }).elements).toHaveLength(3);
  });

  it('borne le nombre de nœuds parcourus', () => {
    page = openPage(`${'<p>x</p>'.repeat(50)}<button>Tout au bout</button>`, { maxNodes: 20 });
    expect(page.perception.describe()).toMatchObject({ truncated: true, elements: [] });
  });
});

describe('l’affichage du moteur', () => {
  it('n’est pas décrit : l’agent ne se lit pas lui-même', () => {
    page = openPage(`
      <button>Ok</button>
      <div data-agent-overlay><button>Curseur</button><p role="status">Je clique sur Ok</p></div>`);
    expect(page.perception.describe().elements.map((e) => e.name)).toEqual(['Ok']);
  });

  it('une fenêtre de l’affichage du moteur n’est pas une fenêtre de la page', () => {
    page = openPage('<div data-agent-overlay role="dialog" aria-label="Panneau">x</div><button>Ok</button>');
    expect(page.perception.describe().dialogOpen).toBe(false);
    expect(page.perception.isDialogOpen()).toBe(false);
  });
});
