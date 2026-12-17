import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { fail, perform, settle } from './context.js';
import type { Context, Outcome } from './context.js';
import { invalid } from './click.js';
import { clickOn } from './pointer.js';
import type { GestureOptions, ToggleParams } from './types.js';

const CHECKABLE_ROLES = ['checkbox', 'switch', 'menuitemcheckbox', 'radio', 'menuitemradio'];

/** L'élément qui porte l'état : la case elle-même, ou celle qu'une étiquette commande. */
function controlOf(element: Element): Element {
  return element.tagName.toLowerCase() === 'label' ? ((element as HTMLLabelElement).control ?? element) : element;
}

function isChecked(control: Element): boolean | undefined {
  if (control.tagName.toLowerCase() === 'input') {
    const input = control as HTMLInputElement;
    return input.type === 'checkbox' || input.type === 'radio' ? input.checked : undefined;
  }
  const role = control.getAttribute('role');
  if (role && CHECKABLE_ROLES.includes(role)) return control.getAttribute('aria-checked') === 'true';
  return undefined;
}

export async function toggle(ctx: Context, params: ToggleParams, options: GestureOptions = {}): Promise<ActionResult> {
  if (params.checked !== undefined && typeof params.checked !== 'boolean')
    return invalid(ctx, 'checked : booléen attendu');
  return perform(ctx, 'toggle', params.target, options.signal, {}, async (element): Promise<Outcome> => {
    const control = controlOf(element);
    const current = isChecked(control);
    if (current === undefined) return fail('INPUT_INVALID', 'Cet élément n’est pas une case à cocher');
    const wanted = params.checked ?? !current;
    const isRadio = (control as HTMLInputElement).type === 'radio' || control.getAttribute('role')?.endsWith('radio');
    if (isRadio && !wanted) return fail('INPUT_INVALID', 'Un bouton radio ne se décoche pas : choisir un autre bouton');
    if (current === wanted) return { ok: true, data: { checked: current, changed: false } };
    clickOn(ctx, element, { button: 'left', clicks: 1 });
    await settle(ctx, options.signal); // la page met son état à jour après le clic
    const now = isChecked(control);
    return now === wanted
      ? { ok: true, data: { checked: now, changed: true } }
      : fail('VERIFICATION_FAILED', 'L’état de la case n’a pas changé', { checked: now });
  });
}
