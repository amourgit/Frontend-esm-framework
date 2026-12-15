/**
 * Rôles ARIA des éléments : explicite (`role="…"`) ou déduit de la balise. Seuls les rôles utiles à
 * un agent sont reconnus ; le reste est « décor » et n'entre pas dans l'instantané.
 */

/** Rôles des éléments que l'on peut actionner. */
const INTERACTIVE_ROLES: ReadonlySet<string> = new Set([
  'button',
  'link',
  'checkbox',
  'radio',
  'switch',
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'option',
  'slider',
  'spinbutton',
  'tab',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'treeitem',
]);

/** Repères et messages d'état : de quoi se situer sur la page. */
const LANDMARK_ROLES: ReadonlySet<string> = new Set([
  'heading',
  'banner',
  'navigation',
  'main',
  'complementary',
  'contentinfo',
  'region',
  'form',
  'search',
  'dialog',
  'alertdialog',
  'alert',
  'status',
  'log',
  'progressbar',
]);

/**
 * Rôles dont le nom ne vient pas du contenu selon ARIA, mais dont le texte **est** l'information
 * (messages d'état) : à défaut de nom, on en donne le texte.
 */
export const TEXT_AS_NAME_ROLES: ReadonlySet<string> = new Set(['generic', 'status', 'alert', 'log']);

/** Rôle d'un élément focalisable qui n'en déclare aucun. */
export const GENERIC_ROLE = 'generic';

export const isInteractiveRole = (role: string): boolean => INTERACTIVE_ROLES.has(role);
export const isLandmarkRole = (role: string): boolean => LANDMARK_ROLES.has(role);

const SECTIONING = 'article, aside, main, nav, section';

const INPUT_ROLES: Record<string, string> = {
  button: 'button',
  submit: 'button',
  reset: 'button',
  image: 'button',
  file: 'button',
  checkbox: 'checkbox',
  radio: 'radio',
  range: 'slider',
  number: 'spinbutton',
  search: 'searchbox',
};

const TAG_ROLES: Record<string, string> = {
  button: 'button',
  summary: 'button',
  textarea: 'textbox',
  nav: 'navigation',
  main: 'main',
  aside: 'complementary',
  dialog: 'dialog',
  progress: 'progressbar',
  output: 'status',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
};

function hasName(element: Element): boolean {
  return Boolean(element.getAttribute('aria-label')?.trim() || element.getAttribute('aria-labelledby')?.trim());
}

function implicitRole(element: Element): string | null {
  const tag = element.tagName.toLowerCase();
  // Les options d'une liste native se choisissent par la liste (`ui.select_option`), pas une à une.
  if (tag === 'option') return null;
  if (tag === 'a' || tag === 'area') return element.hasAttribute('href') ? 'link' : null;
  if (tag === 'input') {
    const type = (element.getAttribute('type') ?? 'text').toLowerCase();
    if (type === 'hidden') return null;
    if (type in INPUT_ROLES) return INPUT_ROLES[type];
    return element.hasAttribute('list') ? 'combobox' : 'textbox';
  }
  if (tag === 'select') {
    const multiple = element.hasAttribute('multiple');
    const size = Number(element.getAttribute('size') ?? 0);
    return multiple || size > 1 ? 'listbox' : 'combobox';
  }
  if (tag === 'header' || tag === 'footer') {
    if (element.parentElement?.closest(SECTIONING)) return null;
    return tag === 'header' ? 'banner' : 'contentinfo';
  }
  if (tag === 'section') return hasName(element) ? 'region' : null;
  if (tag === 'form') return hasName(element) ? 'form' : null;
  if (element.hasAttribute('contenteditable') && element.getAttribute('contenteditable') !== 'false') {
    return 'textbox';
  }
  return TAG_ROLES[tag] ?? null;
}

/**
 * Rôle retenu pour l'instantané, ou `null` si l'élément n'est ni interactif ni un repère.
 * Un rôle explicite connu l'emporte ; `presentation` et `none` n'ôtent rien à un élément natif
 * interactif.
 */
export function roleOf(element: Element): string | null {
  const explicit = element.getAttribute('role')?.trim().split(/\s+/)[0]?.toLowerCase();
  if (explicit && (INTERACTIVE_ROLES.has(explicit) || LANDMARK_ROLES.has(explicit))) return explicit;
  const implicit = implicitRole(element);
  if (implicit) return implicit;
  const tabindex = element.getAttribute('tabindex');
  if (tabindex !== null && Number(tabindex) >= 0) return GENERIC_ROLE;
  return null;
}

/** Champs de saisie dont la valeur se lit (et se masque). */
export function isField(element: Element, role: string): boolean {
  const tag = element.tagName.toLowerCase();
  if (tag === 'input') {
    const type = (element.getAttribute('type') ?? 'text').toLowerCase();
    return !['button', 'submit', 'reset', 'image', 'file', 'checkbox', 'radio'].includes(type);
  }
  if (tag === 'textarea' || tag === 'select') return true;
  return role === 'textbox' || role === 'slider' || role === 'spinbutton';
}
