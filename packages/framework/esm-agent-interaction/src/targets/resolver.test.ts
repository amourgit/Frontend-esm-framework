import { afterEach, describe, expect, it } from 'vitest';
import type { Target } from '@egen-civitas/esm-agent-protocol';
import { applyLayout, openPage } from '../__tests__/pages.js';
import type { Page } from '../__tests__/pages.js';
import { createTargetResolver } from './resolver.js';
import type { TargetFailure, TargetFound, TargetResolver, TargetResolverOptions } from './resolver.js';

let page: Page;
afterEach(async () => page?.browser.close());

function setup(html: string, options: Partial<TargetResolverOptions> = {}, url?: string): TargetResolver {
  page = openPage(html, {}, url);
  return createTargetResolver({ perception: page.perception, document: page.document, useLayout: false, ...options });
}
const ok = (r: unknown) => r as TargetFound;
const ko = (r: unknown) => r as TargetFailure;

const FORM = `
  <form data-agent-id="register" aria-label="Inscription">
    <label for="nom">Nom</label><input id="nom" data-agent-id="person:lastname" />
    <label>Service <select id="svc"><option>Administration</option><option>Scolarité</option></select></label>
    <button type="submit">Enregistrer</button>
  </form>
  <button id="out">Enregistrer</button>`;

describe('critères, dans l’ordre', () => {
  it.each<[string, Target, string, string]>([
    ['declaredId', { declaredId: 'person:lastname' }, '#nom', 'declaredId'],
    ['role + name', { role: 'textbox', name: 'Nom' }, '#nom', 'role+name'],
    ['name seul', { name: 'Service' }, '#svc', 'role+name'],
    ['label', { label: 'Service' }, '#svc', 'label'],
    ['text', { text: 'administr' }, '#svc', 'text'],
  ])('%s', (_, target, selector, via) => {
    const resolver = setup(
      '<div><label for="nom">Nom</label><input id="nom" data-agent-id="person:lastname" /><label>Service <select id="svc"><option>Administration</option></select></label></div>',
    );
    const found = ok(resolver.locate(target));
    expect(found).toMatchObject({ ok: true, via });
    expect(found.element).toBe(page.$(selector));
  });

  it('une référence fraîche désigne son élément', () => {
    const resolver = setup(FORM);
    const snapshot = page.perception.describe();
    const ref = snapshot.elements.find((e) => e.name === 'Nom')!.ref;
    expect(ok(resolver.locate({ ref }))).toMatchObject({ via: 'ref', element: page.$('#nom') });
  });

  it('un critère sans résultat laisse la place au suivant', () => {
    const resolver = setup(FORM);
    const found = ok(resolver.locate({ declaredId: 'n’existe-plus', role: 'textbox', name: 'Nom' }));
    expect(found).toMatchObject({ via: 'role+name', element: page.$('#nom') });
  });

  it('le premier critère qui trouve décide, les suivants ne le contredisent pas', () => {
    const resolver = setup(FORM);
    expect(ok(resolver.locate({ declaredId: 'person:lastname', name: 'Service' })).element).toBe(page.$('#nom'));
  });

  it('une référence périmée seule : STALE_REF ; avec un repli, le repli', () => {
    const resolver = setup(FORM);
    const snapshot = page.perception.describe();
    const ref = page.perception.refFor(snapshot.snapshotId, page.$('#out'))!;
    page.$('#out').textContent = 'Valider';
    expect(ko(resolver.locate({ ref }))).toMatchObject({ ok: false, code: 'STALE_REF', retryable: true });
    expect(ok(resolver.locate({ ref, role: 'button', name: 'Valider' })).element).toBe(page.$('#out'));
  });

  it('une référence périmée dont l’élément a disparu reste STALE_REF : relire l’écran', () => {
    const resolver = setup(FORM);
    const snapshot = page.perception.describe();
    const ref = snapshot.elements.find((e) => e.name === 'Nom')!.ref;
    page.$('#nom').remove();
    expect(ko(resolver.locate({ ref, role: 'textbox', name: 'Nom' }))).toMatchObject({ code: 'STALE_REF' });
  });

  it('sans écran lu, une référence est refusée', () => {
    const resolver = setup(FORM);
    expect(ko(resolver.locate({ ref: 'ref_1' }))).toMatchObject({ code: 'STALE_REF' });
  });
});

describe('comparaison des textes', () => {
  it('ignore la casse, les accents et les espaces multiples', () => {
    const resolver = setup('<button>  Enregistré   définitivement </button>');
    expect(ok(resolver.locate({ name: '  ENREGISTRE \t  definitivement ' })).element).toBe(page.$('button'));
  });

  it('un nom doit correspondre en entier ; un nom voisin est seulement suggéré', () => {
    const resolver = setup('<button>Enregistrer et fermer</button>');
    const result = ko(resolver.locate({ role: 'button', name: 'Enregistrer' }));
    expect(result.code).toBe('TARGET_NOT_FOUND');
    expect(result.suggestions?.map((s) => s.name)).toEqual(['Enregistrer et fermer']);
  });

  it('tient compte de la langue de l’interface', () => {
    const html = '<button>IŞIK</button>';
    expect(ok(setup(html, { locale: 'tr' }).locate({ name: 'ışık' })).ok).toBe(true);
    expect(ko(setup(html, { locale: 'en' }).locate({ name: 'ışık' })).code).toBe('TARGET_NOT_FOUND');
  });

  it('prend la langue de la page par défaut', () => {
    const resolver = setup('<button>IŞIK</button>');
    page.document.documentElement.setAttribute('lang', 'tr');
    expect(ok(resolver.locate({ name: 'ışık' })).ok).toBe(true);
  });
});

describe('unicité : jamais « le premier »', () => {
  const TWO =
    '<ul><li><button aria-label="Supprimer">x</button></li><li><button aria-label="Supprimer">x</button></li></ul>';

  it('deux éléments de même nom : AMBIGUOUS_TARGET avec la liste', () => {
    const resolver = setup(TWO);
    const result = ko(resolver.locate({ role: 'button', name: 'Supprimer' }));
    expect(result).toMatchObject({ ok: false, code: 'AMBIGUOUS_TARGET', retryable: true, totalCandidates: 2 });
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates?.[0]).toMatchObject({ role: 'button', name: 'Supprimer', visible: true });
  });

  it('les candidats portent des références utilisables pour trancher', () => {
    const resolver = setup(TWO);
    const result = ko(resolver.locate({ name: 'Supprimer' }));
    const second = result.candidates![1].ref!;
    expect(ok(resolver.locate({ ref: second })).element).toBe(page.document.querySelectorAll('button')[1]);
  });

  it('la liste des candidats est bornée, le total reste exact', () => {
    const resolver = setup('<button>A</button>'.repeat(30), { maxCandidates: 3 });
    const result = ko(resolver.locate({ role: 'button' }));
    expect(result.candidates).toHaveLength(3);
    expect(result.totalCandidates).toBe(30);
  });

  it('nth départage (à partir de 0) et refuse un rang hors limites', () => {
    const resolver = setup(TWO);
    expect(ok(resolver.locate({ name: 'Supprimer', nth: 1 })).element).toBe(
      page.document.querySelectorAll('button')[1],
    );
    expect(ko(resolver.locate({ name: 'Supprimer', nth: 2 }))).toMatchObject({ code: 'TARGET_NOT_FOUND' });
  });

  it('within restreint la zone et lève l’ambiguïté', () => {
    const resolver = setup(FORM);
    expect(ko(resolver.locate({ role: 'button', name: 'Enregistrer' })).code).toBe('AMBIGUOUS_TARGET');
    const found = ok(resolver.locate({ role: 'button', name: 'Enregistrer', within: { declaredId: 'register' } }));
    expect(found.element).toBe(page.$('form button'));
  });

  it('un within introuvable ou ambigu est signalé comme tel', () => {
    const resolver = setup(`${FORM}<form aria-label="Inscription"></form>`);
    const missing = ko(resolver.locate({ name: 'Nom', within: { declaredId: 'absent' } }));
    expect(missing).toMatchObject({ code: 'TARGET_NOT_FOUND', message: expect.stringContaining('within') });
    const twice = ko(resolver.locate({ name: 'Nom', within: { role: 'form', name: 'Inscription' } }));
    expect(twice).toMatchObject({ code: 'AMBIGUOUS_TARGET', message: expect.stringContaining('within') });
  });

  it('une recherche incomplète ne prouve pas l’unicité', () => {
    const resolver = setup(`${'<p>x</p>'.repeat(20)}<button>Unique</button>`, { maxNodes: 10 });
    expect(ko(resolver.locate({ name: 'Unique' }))).toMatchObject({ ok: false, code: 'TARGET_NOT_FOUND' });
    const early = setup(`<button>Unique</button>${'<p>x</p>'.repeat(20)}`, { maxNodes: 10 });
    expect(ko(early.locate({ name: 'Unique' }))).toMatchObject({ ok: false, code: 'AMBIGUOUS_TARGET' });
  });
});

describe('étiquettes et textes', () => {
  it('label : for, englobante, aria-labelledby, aria-label ; sans les options d’une liste', () => {
    const resolver = setup(`
      <label for="a">Adresse</label><input id="a" />
      <label>Ville <input id="b" /></label>
      <span id="l">Pays de naissance</span><input id="c" aria-labelledby="l" />
      <input id="d" aria-label="Code postal" />
      <label>Service <select id="e"><option>Ville</option></select></label>`);
    for (const [label, id] of [
      ['adresse', 'a'],
      ['ville', 'b'],
      ['pays de naissance', 'c'],
      ['code postal', 'd'],
      ['service', 'e'],
    ]) {
      expect(ok(resolver.locate({ label })).element).toBe(page.$(`#${id}`));
    }
  });

  it('label : un champ de fichier est un champ', () => {
    const resolver = setup('<label>Justificatif <input id="f" type="file" /></label>');
    expect(ok(resolver.locate({ label: 'Justificatif' })).element).toBe(page.$('#f'));
  });

  it('label ne vise que des champs', () => {
    const resolver = setup('<label for="b">Valider</label><button id="b">Valider</button>');
    expect(ko(resolver.locate({ label: 'Valider' })).code).toBe('TARGET_NOT_FOUND');
  });

  it('text : vise le contrôle qui porte le texte, pas son enveloppe', () => {
    const resolver = setup('<button id="b"><span>Enregistrer</span></button><main><p id="p">Un paragraphe</p></main>');
    expect(ok(resolver.locate({ text: 'enregistrer' })).element).toBe(page.$('#b'));
    expect(ok(resolver.locate({ text: 'paragraphe' })).element).toBe(page.$('#p'));
  });

  it('text : plusieurs éléments, ambiguïté ; texte caché ignoré', () => {
    const resolver = setup('<p>Bonjour</p><p>Bonjour encore</p><p hidden>Secret caché</p>');
    expect(ko(resolver.locate({ text: 'bonjour' })).code).toBe('AMBIGUOUS_TARGET');
    expect(ko(resolver.locate({ text: 'secret' })).code).toBe('TARGET_NOT_FOUND');
  });
});

describe('où chercher', () => {
  it('appId : conteneur d’application single-spa ou data-agent-app', () => {
    const resolver = setup(`
      <div id="single-spa-application:@egen/app-a"><button>Ouvrir</button></div>
      <div data-agent-app="app-b"><button>Ouvrir</button></div>`);
    expect(ok(resolver.locate({ name: 'Ouvrir', appId: '@egen/app-a' })).element).toBe(
      page.document.querySelectorAll('button')[0],
    );
    expect(ok(resolver.locate({ name: 'Ouvrir', appId: 'app-b' })).element).toBe(
      page.document.querySelectorAll('button')[1],
    );
    expect(ko(resolver.locate({ name: 'Ouvrir', appId: 'app-c' })).code).toBe('TARGET_NOT_FOUND');
    expect(ko(resolver.locate({ name: 'Ouvrir' })).code).toBe('AMBIGUOUS_TARGET');
  });

  it('frameId et route', () => {
    const resolver = setup('<button>Ok</button>', {}, 'https://egen.test/personnes/12?x=1');
    expect(ok(resolver.locate({ name: 'Ok', frameId: 'main' })).ok).toBe(true);
    expect(ko(resolver.locate({ name: 'Ok', frameId: 'iframe-2' })).code).toBe('TARGET_NOT_FOUND');
    expect(ok(resolver.locate({ name: 'Ok', route: '/personnes/12' })).ok).toBe(true);
    expect(ok(resolver.locate({ name: 'Ok', route: '/personnes/*' })).ok).toBe(true);
    expect(ko(resolver.locate({ name: 'Ok', route: '/sites' })).code).toBe('TARGET_NOT_FOUND');
  });

  it('une zone interdite n’est pas explorée', () => {
    const resolver = setup('<div data-agent-forbidden><button data-agent-id="consent">Autoriser</button></div>');
    expect(ko(resolver.locate({ declaredId: 'consent' })).code).toBe('TARGET_NOT_FOUND');
    expect(ko(resolver.locate({ name: 'Autoriser' })).code).toBe('TARGET_NOT_FOUND');
  });

  it('le texte d’une zone sensible ne se devine pas', () => {
    const resolver = setup('<div data-agent-sensitive><button>Solde 1 200 000</button></div>');
    expect(ko(resolver.locate({ name: 'Solde 1 200 000' })).code).toBe('TARGET_NOT_FOUND');
    expect(ko(resolver.locate({ text: 'Solde' })).code).toBe('TARGET_NOT_FOUND');
  });

  it('traverse un arbre d’ombre ouvert', () => {
    const resolver = setup('<div id="host"></div>');
    page.$('#host').attachShadow({ mode: 'open' }).innerHTML = '<button>Dans l’ombre</button>';
    expect(ok(resolver.locate({ name: 'Dans l’ombre' })).ok).toBe(true);
  });
});

describe('l’affichage du moteur', () => {
  it('ne se cherche pas : ni par nom, ni par identifiant, ni par texte', () => {
    const resolver = setup(
      '<div data-agent-overlay><button data-agent-id="halo">Curseur</button><p>Je clique</p></div>',
    );
    expect(ko(resolver.locate({ name: 'Curseur' })).code).toBe('TARGET_NOT_FOUND');
    expect(ko(resolver.locate({ declaredId: 'halo' })).code).toBe('TARGET_NOT_FOUND');
    expect(ko(resolver.locate({ text: 'Je clique' })).code).toBe('TARGET_NOT_FOUND');
  });
});

describe('cible invalide', () => {
  it.each<[string, unknown]>([
    ['vide', {}],
    ['pas un objet', 'bouton'],
    ['critère vide', { name: '' }],
    ['critère non texte', { name: 3 }],
    ['nth négatif', { name: 'a', nth: -1 }],
    ['nth fractionnaire', { name: 'a', nth: 1.5 }],
    ['seulement un lieu', { appId: 'x' }],
  ])('%s : INPUT_INVALID', (_, target) => {
    const resolver = setup('<button>a</button>');
    expect(ko(resolver.locate(target as Target))).toMatchObject({ ok: false, code: 'INPUT_INVALID' });
  });
});

describe('élément présent mais non actionnable', () => {
  it('masqué : seul et caché, NOT_INTERACTABLE ; un homonyme visible l’emporte', () => {
    const resolver = setup('<button hidden>Fermé</button><button hidden>Double</button><button>Double</button>');
    expect(ko(resolver.locate({ name: 'Fermé' }))).toMatchObject({ code: 'NOT_INTERACTABLE', reason: 'hidden' });
    expect(ok(resolver.locate({ name: 'Double' })).element).toBe(page.document.querySelectorAll('button')[2]);
  });

  it('désactivé : trouvé par locate, refusé par resolve avec la raison', () => {
    const resolver = setup('<button disabled>Archiver</button>');
    expect(ok(resolver.locate({ name: 'Archiver' })).ok).toBe(true);
    expect(ko(resolver.resolve({ name: 'Archiver' }))).toMatchObject({
      code: 'NOT_INTERACTABLE',
      reason: 'disabled',
      retryable: false,
    });
  });

  it('retiré de la page entre la recherche et le geste', () => {
    const resolver = setup('<button>Ok</button>');
    const found = ok(resolver.locate({ name: 'Ok' }));
    found.element.remove();
    expect(resolver.check(found.element)).toEqual({ ok: false, reason: 'detached' });
  });

  it('actionnable : resolve rend l’élément', () => {
    const resolver = setup('<button>Ok</button>');
    expect(ok(resolver.resolve({ name: 'Ok' }))).toMatchObject({ ok: true, needsScroll: false });
  });
});

describe('recouvrement (avec mise en page simulée)', () => {
  const html =
    '<button id="b">Enregistrer</button><div id="veil" role="dialog" aria-label="Attente"><p id="msg">Patientez</p></div>';

  it('recouvert par une fenêtre : la raison le dit', () => {
    const resolver = setup(html, { useLayout: true });
    applyLayout(page, { top: () => page.$('#msg') });
    expect(ko(resolver.resolve({ name: 'Enregistrer' }))).toMatchObject({
      code: 'NOT_INTERACTABLE',
      reason: 'covered',
      coveredBy: { tag: 'p', dialog: true },
    });
  });

  it.each([
    ['rien d’autre au-dessus', () => null],
    ['lui-même', () => page.$('#b')],
  ])('libre : %s', (_, top) => {
    const resolver = setup(html, { useLayout: true });
    applyLayout(page, { top });
    expect(ok(resolver.resolve({ name: 'Enregistrer' }))).toMatchObject({ ok: true, needsScroll: false });
  });

  it('un enfant au-dessus, ou l’étiquette de la case, atteignent bien l’élément', () => {
    const resolver = setup(
      '<button id="b"><span id="s">Enregistrer</span></button><label id="l"><input id="c" type="checkbox" />Oui</label>',
      {
        useLayout: true,
      },
    );
    applyLayout(page, { top: () => page.$('#s') });
    expect(ok(resolver.resolve({ name: 'Enregistrer' })).ok).toBe(true);
    applyLayout(page, { top: () => page.$('#l') });
    expect(ok(resolver.resolve({ role: 'checkbox' })).ok).toBe(true);
  });

  it('l’affichage du moteur est transparent : on regarde ce qu’il y a dessous', () => {
    const resolver = setup('<button id="b">Ok</button><div id="halo" data-agent-overlay></div><p id="p">Autre</p>', {
      useLayout: true,
    });
    applyLayout(page, {});
    const stack = (elements: () => Element[]) =>
      ((page.document as unknown as { elementsFromPoint: () => Element[] }).elementsFromPoint = elements);
    stack(() => [page.$('#halo'), page.$('#b')]);
    expect(ok(resolver.resolve({ name: 'Ok' })).ok).toBe(true);
    stack(() => [page.$('#halo'), page.$('#p'), page.$('#b')]);
    expect(ko(resolver.resolve({ name: 'Ok' }))).toMatchObject({ reason: 'covered', coveredBy: { tag: 'p' } });
  });

  it('un autre élément au-dessus, même ancêtre de l’élément visé, le recouvre', () => {
    const resolver = setup('<section id="sec"><button id="b">Ok</button></section>', { useLayout: true });
    applyLayout(page, { top: () => page.$('#sec') });
    expect(ko(resolver.resolve({ name: 'Ok' }))).toMatchObject({ reason: 'covered' });
  });

  it('hors de la fenêtre : actionnable après défilement', () => {
    const resolver = setup(html, { useLayout: true });
    applyLayout(page, { boxes: { '#b': { x: 10, y: 5000, width: 100, height: 30 } } });
    expect(ok(resolver.resolve({ name: 'Enregistrer' }))).toMatchObject({ ok: true, needsScroll: true });
  });

  it('sans boîte à l’écran, l’élément est masqué', () => {
    const resolver = setup(html, { useLayout: true });
    applyLayout(page, { boxes: { '#b': { x: 0, y: 0, width: 0, height: 0 } } });
    expect(ko(resolver.resolve({ name: 'Enregistrer' }))).toMatchObject({ code: 'NOT_INTERACTABLE', reason: 'hidden' });
  });
});
