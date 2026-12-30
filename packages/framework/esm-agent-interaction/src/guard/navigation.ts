/**
 * Où mènerait un geste : lien activé ou formulaire envoyé. Seules les adresses `http(s)` (et les
 * `blob:`) d'une origine autorisée passent ; `javascript:`, `data:`, `mailto:` et les autres
 * origines sont refusés. Limite : une page qui navigue par son propre code ne se devine pas.
 */

export interface NavigationPolicy {
  /** Adresse de base de la page, pour les liens relatifs. */
  base: string;
  /** Origines autorisées, en plus de celle de la page (`https://app.exemple`, `https://*.exemple`). */
  allowedOrigins: readonly string[];
}

function originAllowed(url: URL, policy: NavigationPolicy): boolean {
  if (url.origin === new URL(policy.base).origin) return true;
  return policy.allowedOrigins.some((allowed) => {
    const wildcard = /^(https?:\/\/)\*\.(.+)$/.exec(allowed);
    if (!wildcard) return url.origin === allowed;
    const [, scheme, host] = wildcard;
    return `${url.protocol}//` === scheme && url.host.endsWith(`.${host}`);
  });
}

/** Raison du refus, ou `undefined` si l'adresse est permise. */
export function navigationRefusal(address: string, policy: NavigationPolicy): string | undefined {
  let url: URL;
  try {
    url = new URL(address, policy.base);
  } catch {
    return 'Adresse illisible';
  }
  if (url.protocol === 'javascript:') return 'Les liens « javascript: » sont interdits à l’agent';
  if (!['http:', 'https:', 'blob:'].includes(url.protocol)) return `Adresse « ${url.protocol} » interdite à l’agent`;
  return originAllowed(url, policy) ? undefined : 'La navigation hors de l’application est interdite à l’agent';
}

const LINK = 'a, area';
const SUBMITTER = 'button:not([type]), button[type="submit"], input[type="submit"], input[type="image"]';

const hrefOf = (link: Element): string | null =>
  link.getAttribute('href') ?? link.getAttributeNS('http://www.w3.org/1999/xlink', 'href');

/** Formulaire d'un élément (attribut `form` compris). */
function formOf(element: Element): Element | null {
  const id = element.getAttribute('form');
  return id ? element.ownerDocument.getElementById(id) : element.closest('form');
}

/** Adresses d'envoi d'un formulaire par ce bouton (ou par Entrée : le premier bouton d'envoi). */
function formTargets(form: Element, submitter: Element | null): string[] {
  if ((form.getAttribute('method') ?? '').toLowerCase() === 'dialog') return [];
  const button = submitter ?? form.querySelector(SUBMITTER);
  const address = button?.getAttribute('formaction') ?? form.getAttribute('action');
  return address ? [address] : [];
}

/** Adresses qu'activer ces éléments ferait suivre. `submits` : la saisie validée envoie le formulaire. */
export function destinationsOf(affected: readonly Element[], submits: boolean): string[] {
  const addresses: string[] = [];
  for (const element of affected) {
    if (element.matches(LINK)) {
      const href = hrefOf(element);
      if (href !== null) addresses.push(href);
    }
    const isSubmitter = element.matches(SUBMITTER);
    const form = isSubmitter || submits ? formOf(element) : null;
    if (form) addresses.push(...formTargets(form, isSubmitter ? element : null));
  }
  return addresses;
}
