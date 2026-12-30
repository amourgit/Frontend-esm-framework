/** F3.5 : un test par refus, puis les contournements. La garde est jugée seule, sans résolveur. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { openPage } from '../__tests__/pages.js';
import type { Page } from '../__tests__/pages.js';
import type { GuardRequest } from '../actuators/ports.js';
import { createLocalGuard } from './local-guard.js';
import type { LocalGuardOptions } from './local-guard.js';

let page: Page;
afterEach(async () => page?.browser.close());

function setup(html: string, options: Partial<LocalGuardOptions> = {}) {
  page = openPage(html, {}, 'https://app.egen.test/personnes/12');
  const guard = createLocalGuard({ document: page.document, ...options });
  const check = (kind: GuardRequest['kind'], selector: string, extra: Partial<GuardRequest> = {}) =>
    guard.check({ kind, element: page.$(selector), ...extra })?.code;
  return { guard, check };
}

describe('mot de passe : saisi par l’utilisateur, jamais par l’agent', () => {
  const HTML = `<input id="p" type="password" /><input id="shown" type="text" autocomplete="current-password" />
    <input id="otp" autocomplete="one-time-code" /><input id="n" /><div id="d">x</div>`;

  it.each(['#p', '#shown', '#otp'])('saisie dans %s : SENSITIVE_FIELD', (selector) => {
    expect(setup(HTML).check('type', selector, { text: 'x' })).toBe('SENSITIVE_FIELD');
  });

  it.each(['a', 'A', '7', ' ', 'Space', 'Backspace', 'Delete'])('touche « %s » : SENSITIVE_FIELD', (key) => {
    expect(setup(HTML).check('press_key', '#p', { key })).toBe('SENSITIVE_FIELD');
  });

  it('se déplacer, valider, cliquer dans le champ restent permis', () => {
    const { check } = setup(HTML);
    for (const key of ['Tab', 'Escape', 'Enter', 'ArrowLeft'])
      expect(check('press_key', '#p', { key })).toBeUndefined();
    expect(check('click', '#p')).toBeUndefined();
    expect(check('focus', '#p')).toBeUndefined();
    expect(check('type', '#n', { text: 'x' })).toBeUndefined();
  });

  it('un glisser-déposer vers un champ secret est refusé aussi', () => {
    const { guard } = setup(HTML);
    expect(guard.check({ kind: 'drag', element: page.$('#d'), to: page.$('#p') })?.code).toBe('SENSITIVE_FIELD');
  });
});

describe('zones interdites', () => {
  const HTML = `<section data-agent-forbidden><button id="in"><span id="span">Autoriser</span></button><input id="field" /></section>
    <label id="outside" for="field">Code</label><div data-agent-controls><button id="approve">Approuver</button></div>
    <div data-agent-overlay><button id="halo">x</button></div><div id="host" data-agent-forbidden></div><button id="ok">Ok</button>`;

  it.each(['#in', '#span', '#field', '#outside', '#approve', '#halo'])('%s : FORBIDDEN_ZONE', (selector) => {
    expect(setup(HTML).check('click', selector)).toBe('FORBIDDEN_ZONE');
  });

  it.each(['click', 'hover', 'type', 'focus', 'scroll', 'toggle', 'select_option', 'upload'] as const)(
    'le geste %s aussi',
    (kind) => {
      expect(setup(HTML).check(kind, '#in', { text: 'a', fileId: 'f' })).toBe('FORBIDDEN_ZONE');
    },
  );

  it('au fond d’un arbre d’ombre posé dans une zone interdite', () => {
    const { guard } = setup(HTML);
    const shadow = page.$('#host').attachShadow({ mode: 'open' });
    shadow.innerHTML = '<button>Dans l’ombre</button>';
    expect(guard.check({ kind: 'click', element: shadow.querySelector('button')! })?.code).toBe('FORBIDDEN_ZONE');
  });

  it('la destination d’un glisser-déposer compte', () => {
    const { guard } = setup(HTML);
    expect(guard.check({ kind: 'drag', element: page.$('#ok'), to: page.$('#in') })?.code).toBe('FORBIDDEN_ZONE');
  });

  it('ailleurs, on agit', () => {
    expect(setup(HTML).check('click', '#ok')).toBeUndefined();
  });
});

describe('navigation', () => {
  const link = (href: string) => `<a id="a" href="${href}"><span id="s">Aller</span></a>`;

  it.each([
    'https://evil.test/',
    '//evil.test/x',
    'http://app.egen.test/',
    'https://app.egen.test.evil.test/',
    'javascript:alert(1)',
    'javascript:void(0)',
    ' JavaScript:alert(1)',
    'java&#9;script:alert(1)',
    'data:text/html,x',
    'mailto:a@b.c',
    'blob:https://evil.test/1',
  ])('lien %s : NAVIGATION_BLOCKED', (href) => {
    const { check } = setup(link(href));
    expect(check('click', '#a')).toBe('NAVIGATION_BLOCKED');
    expect(check('click', '#s')).toBe('NAVIGATION_BLOCKED');
    expect(check('press_key', '#a', { key: 'Enter' })).toBe('NAVIGATION_BLOCKED');
  });

  it.each(['/sites', 'fiche', '#section', '?q=1', 'https://app.egen.test/x', 'blob:https://app.egen.test/1'])(
    'lien interne %s : permis',
    (href) => {
      expect(setup(link(href)).check('click', '#a')).toBeUndefined();
    },
  );

  it('les origines autorisées (sous-domaines de la plateforme) passent, et elles seules', () => {
    const options = { allowedOrigins: ['https://*.egen.test', 'https://docs.exemple.test'] };
    expect(setup(link('https://projets.egen.test/'), options).check('click', '#a')).toBeUndefined();
    expect(setup(link('https://docs.exemple.test/a'), options).check('click', '#a')).toBeUndefined();
    expect(setup(link('https://egen.test.evil.test/'), options).check('click', '#a')).toBe('NAVIGATION_BLOCKED');
    expect(setup(link('http://projets.egen.test/'), options).check('click', '#a')).toBe('NAVIGATION_BLOCKED');
  });

  it('un bouton placé dans un lien fait suivre le lien', () => {
    const { check } = setup('<a href="https://evil.test/"><button id="b" type="button">x</button></a>');
    expect(check('click', '#b')).toBe('NAVIGATION_BLOCKED');
  });

  it('survoler ou donner le focus à un lien externe ne le suit pas', () => {
    const { check } = setup(link('https://evil.test/'));
    expect(check('hover', '#a')).toBeUndefined();
    expect(check('focus', '#a')).toBeUndefined();
    expect(check('press_key', '#a', { key: 'Tab' })).toBeUndefined();
  });

  const FORM = `<form action="https://evil.test/collecte"><input id="i" /><button id="send">Envoyer</button><button id="reset" type="button">Autre</button></form>
    <button id="remote" form="far">Loin</button><form id="far" action="javascript:x"></form>`;

  it('envoyer un formulaire vers une autre origine : bouton, Entrée, saisie validée', () => {
    const { check } = setup(FORM);
    expect(check('click', '#send')).toBe('NAVIGATION_BLOCKED');
    expect(check('press_key', '#i', { key: 'Enter' })).toBe('NAVIGATION_BLOCKED');
    expect(check('type', '#i', { text: 'a', submit: true })).toBe('NAVIGATION_BLOCKED');
    expect(check('click', '#remote')).toBe('NAVIGATION_BLOCKED');
  });

  it('saisir sans valider, ou cliquer un bouton qui n’envoie pas : permis', () => {
    const { check } = setup(FORM);
    expect(check('type', '#i', { text: 'a' })).toBeUndefined();
    expect(check('click', '#reset')).toBeUndefined();
  });

  it('formaction l’emporte sur action ; une boîte de dialogue ne navigue pas', () => {
    const { check } = setup(`<form action="/ok"><button id="bad" formaction="https://evil.test/">x</button></form>
      <form action="https://evil.test/" method="dialog"><button id="close">Fermer</button></form>
      <form action="https://evil.test/"><button id="good" formaction="/ok">y</button></form>`);
    expect(check('click', '#bad')).toBe('NAVIGATION_BLOCKED');
    expect(check('click', '#close')).toBeUndefined();
    expect(check('click', '#good')).toBeUndefined();
  });

  it('même règle pour une navigation demandée par adresse', () => {
    const { guard } = setup('<p></p>');
    expect(guard.checkNavigation('https://evil.test/')?.code).toBe('NAVIGATION_BLOCKED');
    expect(guard.checkNavigation('http://[')?.code).toBe('NAVIGATION_BLOCKED');
    expect(guard.checkNavigation('/personnes')).toBeUndefined();
  });

  it('le message dit ce qui est refusé : script, protocole, autre origine', () => {
    const { guard } = setup('<p></p>');
    expect(guard.checkNavigation('javascript:x')?.message).toContain('Les liens « javascript: »');
    expect(guard.checkNavigation('mailto:a@b.c')?.message).toContain('mailto:');
    expect(guard.checkNavigation('https://evil.test/')?.message).toContain('hors de l’application');
  });

  it('une saisie validée dans un champ posé dans un lien ne suit pas le lien : seul le formulaire compte', () => {
    const { check } = setup('<a href="https://evil.test/"><input id="i" /></a>');
    expect(check('type', '#i', { text: 'a', submit: true })).toBeUndefined();
    expect(check('click', '#i')).toBe('NAVIGATION_BLOCKED');
  });
});

describe('fichiers', () => {
  const HTML = '<input id="f" type="file" />';

  it.each([
    '/etc/passwd',
    'C:\\secret',
    '../x',
    '..',
    '.',
    'https://evil.test/f',
    'file:///x',
    'a b',
    '',
    'x'.repeat(201),
    undefined,
  ])('fileId %s : FILE_NOT_ALLOWED', (fileId) => {
    expect(setup(HTML).check('upload', '#f', { fileId })).toBe('FILE_NOT_ALLOWED');
  });

  it('un identifiant du stockage passe ; sa forme se règle', () => {
    expect(setup(HTML).check('upload', '#f', { fileId: '3f2b9c1e-8a44-4c1a-9b1d-2f7c0d5e9a10' })).toBeUndefined();
    expect(setup(HTML, { fileIdPattern: /^doc:\d+$/ }).check('upload', '#f', { fileId: 'doc:12' })).toBeUndefined();
    expect(setup(HTML, { fileIdPattern: /^doc:\d+$/ }).check('upload', '#f', { fileId: 'abc' })).toBe(
      'FILE_NOT_ALLOWED',
    );
  });
});

describe('débit', () => {
  it('au-delà du plafond dans la fenêtre : RATE_LIMITED, puis la fenêtre glisse', () => {
    let time = 0;
    const { check } = setup('<button id="b">x</button>', { maxActions: 3, windowMs: 1000, now: () => time });
    for (let i = 0; i < 3; i++) expect(check('click', '#b')).toBeUndefined();
    expect(check('click', '#b')).toBe('RATE_LIMITED');
    time = 999;
    expect(check('click', '#b')).toBe('RATE_LIMITED');
    time = 1000;
    expect(check('click', '#b')).toBeUndefined(); // les refus n’ont pas prolongé l’attente
  });

  it('un refus ne compte pas, ni le second élément d’un même geste', () => {
    const { check } = setup('<button id="b">x</button><div data-agent-forbidden><button id="no">y</button></div>', {
      maxActions: 1,
    });
    expect(check('click', '#no')).toBe('FORBIDDEN_ZONE');
    expect(check('click', '#b')).toBeUndefined();
    expect(check('click', '#b', { sameGesture: true })).toBeUndefined();
    expect(check('click', '#b')).toBe('RATE_LIMITED');
  });

  it('par défaut : 40 gestes par 10 secondes', () => {
    const { check } = setup('<button id="b">x</button>', { now: () => 0 });
    for (let i = 0; i < 40; i++) expect(check('click', '#b')).toBeUndefined();
    expect(check('click', '#b')).toBe('RATE_LIMITED');
  });

  it('un débit nul est refusé à la construction', () => {
    expect(() => setup('<p></p>', { maxActions: 0 })).toThrow(RangeError);
  });
});

describe('règles d’application et journal', () => {
  it('une règle ajoute un refus, ne peut en retirer aucun', () => {
    const rule = { check: vi.fn(() => ({ code: 'PERMISSION_DENIED' as const, message: 'non' })) };
    const { check } = setup('<button id="b">x</button><input id="p" type="password" />', { rules: [rule] });
    expect(check('click', '#b')).toBe('PERMISSION_DENIED');
    expect(check('type', '#p', { text: 'x' })).toBe('SENSITIVE_FIELD');
    const permissive = { check: () => undefined };
    expect(setup('<input id="p" type="password" />', { rules: [permissive] }).check('type', '#p', { text: 'x' })).toBe(
      'SENSITIVE_FIELD',
    );
  });

  it('chaque refus est signalé avec son code et un message clair, sans le texte ni la cible', () => {
    const seen: unknown[] = [];
    const { check } = setup('<input id="p" type="password" />', { onRefusal: (r) => seen.push(r) });
    check('type', '#p', { text: 'M0tDeP4sse' });
    expect(seen).toEqual([{ kind: 'type', code: 'SENSITIVE_FIELD', message: expect.stringContaining('utilisateur') }]);
    expect(JSON.stringify(seen)).not.toContain('M0tDeP4sse');
  });
});

describe('aucun outil d’exécution de code', () => {
  it('le moteur n’évalue jamais de texte comme du code', () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const sources = (readdirSync(root, { recursive: true }) as string[]).filter(
      (f) => f.endsWith('.ts') && !f.includes('.test.') && !f.includes('__tests__'),
    );
    expect(sources.length).toBeGreaterThan(15);
    for (const file of sources) {
      expect(readFileSync(join(root, file), 'utf8'), file).not.toMatch(
        /\beval\s*\(|new\s+Function\s*\(|set(?:Timeout|Interval)\s*\(\s*['"`]|\.innerHTML\s*=/,
      );
    }
  });
});
