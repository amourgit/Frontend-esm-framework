/** Pages types, proches de celles du Core, pour éprouver la perception. */
import { createFakeBrowser } from '@egen-civitas/esm-agent-testing';
import type { FakeBrowser } from '@egen-civitas/esm-agent-testing';
import { createPerception } from '../perception/perception.js';
import type { PerceptionOptions } from '../perception/perception.js';

export const FORM_PAGE = `
  <header><a href="/" aria-label="Accueil">EGEN</a></header>
  <nav aria-label="Principal"><a href="/personnes">Personnes</a><a href="/sites">Sites</a></nav>
  <main>
    <h1>Nouveau vacataire</h1>
    <form aria-label="Vacataire">
      <label for="nom">Nom</label>
      <input id="nom" type="text" required data-agent-id="person:lastname" />
      <label for="mail">Courriel</label>
      <input id="mail" type="email" aria-invalid="true" value="pas-un-courriel" />
      <label>Service
        <select id="svc"><option value="a">Administration</option><option value="b" selected>Scolarité</option></select>
      </label>
      <label><input type="checkbox" id="cgu" checked /> Je confirme</label>
      <fieldset><legend>Statut</legend>
        <label><input type="radio" name="s" value="1" checked /> Actif</label>
        <label><input type="radio" name="s" value="2" /> Inactif</label>
      </fieldset>
      <label for="note">Note</label><textarea id="note">Bonjour</textarea>
      <button type="submit" data-agent-risk="reversible">Enregistrer</button>
      <button type="button" data-agent-risk="irreversible">Supprimer</button>
      <button type="button" disabled>Archiver</button>
    </form>
  </main>
  <footer>© CIVITAS</footer>`;

export interface Page {
  browser: FakeBrowser;
  document: Document;
  perception: ReturnType<typeof createPerception>;
  $: (selector: string) => Element;
}

/** Ouvre une page. La mise en page n'existe pas dans le faux navigateur : `useLayout` est coupé. */
export function openPage(html: string, options: Partial<PerceptionOptions> = {}, url?: string): Page {
  const browser = createFakeBrowser({ html, ...(url ? { url } : {}) });
  const document = browser.document as unknown as Document;
  const perception = createPerception({ document, useLayout: false, ...options });
  return {
    browser,
    document,
    perception,
    $: (selector) => {
      const found = document.querySelector(selector);
      if (!found) throw new Error(`absent : ${selector}`);
      return found;
    },
  };
}

export interface Layout {
  /** Boîte de chaque élément, par sélecteur ; les autres reçoivent une boîte par défaut. */
  boxes?: Record<string, { x: number; y: number; width: number; height: number }>;
  /** Élément touché par `elementFromPoint`, ou `undefined` pour « l'élément visé lui-même ». */
  top?: (x: number, y: number) => Element | null | undefined;
}

/** Donne une mise en page simulée à la page (le faux navigateur n'en calcule pas). */
export function applyLayout(page: Page, layout: Layout = {}): void {
  const fallback = { x: 10, y: 10, width: 100, height: 30 };
  page.document.querySelectorAll('*').forEach((el) => {
    (el as HTMLElement).getBoundingClientRect = (() => ({ ...fallback })) as never;
  });
  for (const [selector, box] of Object.entries(layout.boxes ?? {})) {
    page.document.querySelectorAll(selector).forEach((el) => {
      (el as HTMLElement).getBoundingClientRect = (() => ({ ...box })) as never;
    });
  }
  page.document.elementFromPoint = ((x: number, y: number) => layout.top?.(x, y) ?? null) as never;
}
