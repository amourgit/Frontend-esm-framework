/** Lecture et écriture des champs, communes aux actionneurs et à l'évaluation d'observations. */

export type TextKind = 'text' | 'atomic' | 'editable';

/** Types d'`<input>` dont la valeur n'a de sens qu'entière : on la pose d'un bloc. */
const ATOMIC_TYPES: ReadonlySet<string> = new Set([
  'number',
  'date',
  'datetime-local',
  'time',
  'month',
  'week',
  'color',
  'range',
]);
const TEXT_TYPES: ReadonlySet<string> = new Set(['text', 'search', 'url', 'tel', 'email', 'password']);

const inputType = (element: Element): string => (element.getAttribute('type') ?? 'text').toLowerCase();

/** Comment un élément reçoit du texte, ou `null` s'il n'en reçoit pas. */
export function textKindOf(element: Element): TextKind | null {
  const tag = element.tagName.toLowerCase();
  if (tag === 'textarea') return 'text';
  if (tag === 'input') {
    const type = inputType(element);
    if (TEXT_TYPES.has(type)) return 'text';
    return ATOMIC_TYPES.has(type) ? 'atomic' : null;
  }
  const editable = element.getAttribute('contenteditable');
  return editable !== null && editable !== 'false' ? 'editable' : null;
}

export function readValue(element: Element): string {
  const tag = element.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return (element as HTMLInputElement).value;
  return element.textContent ?? '';
}

/**
 * Pose la valeur par le mécanisme **natif** de la page : un composant React garde un suivi de la
 * valeur sur l'instance ; passer par le setter du prototype le contourne, et l'événement de saisie
 * qui suit est alors vu comme un vrai changement.
 */
export function setNativeValue(element: Element, value: string): void {
  const view = element.ownerDocument.defaultView as unknown as Record<string, { prototype: object }>;
  const tag = element.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea') {
    const proto = tag === 'input' ? view.HTMLInputElement.prototype : view.HTMLTextAreaElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(element, value);
      return;
    }
    (element as HTMLInputElement).value = value;
  } else if (tag === 'select') (element as HTMLSelectElement).value = value;
  else element.textContent = value;
}

/** Champ mot de passe, ou champ dans une zone marquée sensible. */
export function isSecretField(element: Element): boolean {
  return (
    (element.tagName.toLowerCase() === 'input' && inputType(element) === 'password') ||
    element.closest('[data-agent-sensitive]') !== null
  );
}
