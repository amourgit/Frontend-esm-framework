/**
 * Choix dans une liste : une liste native (`<select>`) se règle directement ; une liste construite
 * (déclencheur `combobox` + fenêtre `listbox`) s'ouvre par un clic, puis on clique l'option.
 */
import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { fail, perform, settle, targetFailure } from './context.js';
import type { Context, Outcome } from './context.js';
import { invalid } from './click.js';
import { clickOn, focusAt } from './pointer.js';
import { createNormalizer } from '../targets/normalize.js';
import { roleOf } from '../perception/roles.js';
import { isSecretField } from '../fields.js';
import type { GestureOptions, SelectOptionParams } from './types.js';

const MAX_LISTED = 20;

async function nativeSelect(
  ctx: Context,
  element: HTMLSelectElement,
  params: SelectOptionParams,
  signal?: AbortSignal,
): Promise<Outcome> {
  const normalize = createNormalizer(ctx.doc.documentElement.lang || undefined);
  const options = Array.from(element.options);
  const matches =
    params.value !== undefined
      ? options.filter((o) => o.value === params.value)
      : options.filter((o) => normalize(o.label || o.textContent || '') === normalize(params.label as string));
  const secret = isSecretField(element);
  const listed = secret
    ? undefined
    : { availableOptions: options.slice(0, MAX_LISTED).map((o) => o.label || o.textContent) };
  if (matches.length === 0) return fail('TARGET_NOT_FOUND', 'Aucune option ne correspond', listed);
  if (matches.length > 1) return fail('AMBIGUOUS_TARGET', 'Plusieurs options correspondent', listed);
  const [option] = matches;
  if (option.disabled) return fail('NOT_INTERACTABLE', 'L’option est désactivée', { reason: 'disabled' });

  focusAt(ctx, element);
  if (element.multiple) option.selected = true;
  else element.value = option.value;
  ctx.kit.input('input', element, { cancelable: false });
  ctx.kit.plain('change', element, { cancelable: false });
  await settle(ctx, signal);
  return option.selected
    ? { ok: true, data: { mode: 'native', ...(secret ? {} : { selected: option.label || option.textContent }) } }
    : fail('VERIFICATION_FAILED', 'L’option n’a pas été retenue');
}

/** Fenêtre de choix liée au déclencheur (`aria-controls`, `aria-owns`), sinon la dernière ouverte. */
function popupOf(ctx: Context, trigger: Element): Element | undefined {
  for (const attribute of ['aria-controls', 'aria-owns']) {
    const id = trigger.getAttribute(attribute)?.split(/\s+/)[0];
    const found = id ? ctx.doc.getElementById(id) : null;
    if (found) return found;
  }
  const open = Array.from(ctx.doc.querySelectorAll('[role="listbox"]')).filter(
    (el) => ctx.view.getComputedStyle(el).display !== 'none',
  );
  return open[open.length - 1];
}

async function customSelect(
  ctx: Context,
  element: Element,
  params: SelectOptionParams,
  signal?: AbortSignal,
): Promise<Outcome> {
  let popup: Element | undefined = roleOf(element) === 'listbox' ? element : undefined;
  if (!popup) {
    if (element.getAttribute('aria-expanded') !== 'true') clickOn(ctx, element, { button: 'left', clicks: 1 });
    await settle(ctx, signal);
    popup = popupOf(ctx, element);
    if (!popup) return fail('TARGET_NOT_FOUND', 'La liste ne s’est pas ouverte');
  }
  let option: Element | undefined;
  if (params.value !== undefined) {
    const wanted = params.value;
    const byValue = Array.from(popup.querySelectorAll('[role="option"]')).filter((el) =>
      ['data-value', 'value', 'data-key'].some((attribute) => el.getAttribute(attribute) === wanted),
    );
    if (byValue.length > 1) return fail('AMBIGUOUS_TARGET', 'Plusieurs options correspondent');
    option = byValue[0];
  }
  if (!option) {
    const label = params.label ?? params.value;
    const found = ctx.options.resolver.resolve({ role: 'option', name: label as string }, { scope: popup });
    if (!found.ok) return targetFailure(found);
    option = found.element;
  }
  if (option.getAttribute('aria-disabled') === 'true')
    return fail('NOT_INTERACTABLE', 'L’option est désactivée', { reason: 'disabled' });
  // L'option est un autre élément que le déclencheur : la garde la juge aussi.
  const refusal = ctx.options.guard.check({ kind: 'click', element: option, sameGesture: true });
  if (refusal) return fail(refusal.code, refusal.message);
  clickOn(ctx, option, { button: 'left', clicks: 1 });
  await settle(ctx, signal);
  // Sans lire l'état de la page, on ne peut que dire ce qu'on a vu : option cochée, ou liste refermée.
  const confirmed = option.isConnected ? option.getAttribute('aria-selected') === 'true' : true;
  return { ok: true, data: { mode: 'custom', confirmed } };
}

export async function selectOption(
  ctx: Context,
  params: SelectOptionParams,
  options: GestureOptions = {},
): Promise<ActionResult> {
  const hasValue = params.value !== undefined;
  const hasLabel = params.label !== undefined;
  if (hasValue === hasLabel) return invalid(ctx, 'Donner soit « value », soit « label »');
  if ((hasValue && typeof params.value !== 'string') || (hasLabel && typeof params.label !== 'string')) {
    return invalid(ctx, 'value et label : textes attendus');
  }
  return perform(ctx, 'select_option', params.target, options.signal, {}, (element) =>
    element.tagName.toLowerCase() === 'select'
      ? nativeSelect(ctx, element as HTMLSelectElement, params, options.signal)
      : customSelect(ctx, element, params, options.signal),
  );
}
