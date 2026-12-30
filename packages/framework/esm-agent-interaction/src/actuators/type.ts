import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { fail, perform, settle, throwIfAborted } from './context.js';
import type { Context } from './context.js';
import { invalid } from './click.js';
import { keyInfo } from './keys.js';
import { clickOn } from './pointer.js';
import { deleteBackward, expectedValue, keyInit, typeCharacter, typeLineBreak } from './typing.js';
import { readValue, setNativeValue, textKindOf } from '../fields.js';
import type { GestureOptions, TypeParams } from './types.js';

const MAX_TEXT = 10_000;

/** Envoi implicite : une saisie validée par Entrée dans un champ valide le formulaire et l'envoie. */
export function implicitSubmit(element: Element): void {
  const form = (element as HTMLInputElement).form ?? element.closest('form');
  if (form && element.tagName.toLowerCase() === 'input') form.requestSubmit();
}

/** Appuie sur Entrée dans un champ (touche complète), puis envoie le formulaire si la page le permet. */
export function submitFrom(ctx: Context, element: Element): void {
  const init = keyInit(ctx, keyInfo('Enter')!);
  if (ctx.kit.key('keydown', element, init)) {
    ctx.kit.key('keypress', element, { ...init, charCode: 13 });
    implicitSubmit(element);
  }
  ctx.kit.key('keyup', element, init);
}

export async function typeText(ctx: Context, params: TypeParams, options: GestureOptions = {}): Promise<ActionResult> {
  if (typeof params.text !== 'string') return invalid(ctx, 'text : texte attendu');
  if (params.text.length > MAX_TEXT) return invalid(ctx, `text : ${MAX_TEXT} caractères au plus`);
  const clear = params.clear ?? true;
  return perform(
    ctx,
    'type',
    params.target,
    options.signal,
    { text: params.text, submit: params.submit === true },
    async (element) => {
      const kind = textKindOf(element);
      if (!kind) return fail('INPUT_INVALID', 'Cet élément ne reçoit pas de texte');
      if ((element as HTMLInputElement).readOnly === true || element.getAttribute('aria-readonly') === 'true') {
        return fail('NOT_INTERACTABLE', 'Le champ est en lecture seule', { reason: 'readonly' });
      }
      // Un humain clique dans le champ avant d'écrire.
      if (ctx.doc.activeElement !== element) clickOn(ctx, element, { button: 'left', clicks: 1 });

      const before = readValue(element);
      const multiline = element.tagName.toLowerCase() === 'textarea' || kind === 'editable';
      if (kind === 'atomic') {
        setNativeValue(element, params.text);
        ctx.kit.input('input', element, { inputType: 'insertReplacementText', data: params.text, cancelable: false });
        ctx.kit.plain('change', element, { cancelable: false });
      } else {
        if (clear && before !== '') deleteBackward(ctx, element, true);
        for (const char of Array.from(params.text)) {
          throwIfAborted(options.signal);
          if (char === '\n' && multiline) typeLineBreak(ctx, element, kind);
          else if (char !== '\n') typeCharacter(ctx, element, char, kind);
          const delay = ctx.options.typeDelayMs ?? 0;
          if (delay > 0) await ctx.clock.sleep(delay, options.signal);
        }
      }

      if (params.submit) submitFrom(ctx, element);

      // On ne dit « fait » que si le champ contient bien ce qu'on y a écrit, une fois la page à jour.
      await settle(ctx, options.signal);
      const expected =
        kind === 'atomic' ? params.text : expectedValue(element, clear ? '' : before, params.text, multiline);
      const actual = readValue(element);
      if (actual !== expected) {
        return fail('VERIFICATION_FAILED', 'Le champ ne contient pas le texte saisi', {
          expectedLength: expected.length,
          actualLength: actual.length,
        });
      }
      return { ok: true, data: { length: params.text.length } };
    },
  );
}
