/**
 * Joindre un fichier : seulement par `fileId`, un fichier du stockage de la plateforme. Jamais un
 * chemin ni une adresse : la page n'y a de toute façon pas accès, et un identifiant se contrôle.
 */
import type { ActionResult } from '@egen-civitas/esm-agent-protocol';
import { fail, perform } from './context.js';
import type { Context, Outcome } from './context.js';
import { invalid } from './click.js';
import { isDisabled } from '../perception/dom.js';
import type { GestureOptions, UploadParams } from './types.js';

const MAX_ID = 200;
const FILE_INPUT = 'input[type="file"]';

/**
 * Le champ de fichier d'un contrôle : lui-même, celui qu'une étiquette commande, celui que le
 * contrôle désigne par `aria-controls`, ou l'unique champ qu'il contient. On ne devine pas par
 * simple voisinage : un bouton « Supprimer » à côté d'un champ n'en est pas le déclencheur.
 */
function fileInputFor(element: Element): HTMLInputElement | undefined {
  if (element.matches(FILE_INPUT)) return element as HTMLInputElement;
  const control = (element as HTMLLabelElement).control;
  if (control?.matches(FILE_INPUT)) return control as HTMLInputElement;
  const id = element.getAttribute('aria-controls')?.split(/\s+/)[0];
  const controlled = id ? element.ownerDocument.getElementById(id) : null;
  if (controlled?.matches(FILE_INPUT)) return controlled as HTMLInputElement;
  const inside = element.querySelectorAll(FILE_INPUT);
  return inside.length === 1 ? (inside[0] as HTMLInputElement) : undefined;
}

export async function upload(ctx: Context, params: UploadParams, options: GestureOptions = {}): Promise<ActionResult> {
  if (typeof params.fileId !== 'string' || params.fileId.trim() === '' || params.fileId.length > MAX_ID) {
    return invalid(ctx, 'fileId : identifiant de fichier du stockage attendu');
  }
  return perform(
    ctx,
    'upload',
    params.target,
    options.signal,
    { fileId: params.fileId },
    async (element): Promise<Outcome> => {
      const input = fileInputFor(element);
      if (!input) return fail('INPUT_INVALID', 'Aucun champ de fichier pour cet élément');
      if (isDisabled(input))
        return fail('NOT_INTERACTABLE', 'Le champ de fichier est désactivé', { reason: 'disabled' });
      if (input !== element) {
        // Le champ désigné peut être ailleurs que son déclencheur : la garde le juge aussi.
        const refusal = ctx.options.guard.check({
          kind: 'upload',
          element: input,
          fileId: params.fileId,
          sameGesture: true,
        });
        if (refusal) return fail(refusal.code, refusal.message);
      }
      const source = ctx.options.files;
      if (!source) return fail('FILE_NOT_ALLOWED', 'Aucun stockage de fichiers n’est branché');
      let file: File;
      try {
        file = await source.load(params.fileId, { signal: options.signal });
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') throw error;
        return fail('FILE_NOT_ALLOWED', 'Fichier introuvable ou refusé par la plateforme');
      }
      const Transfer = (ctx.view as unknown as { DataTransfer?: new () => DataTransfer }).DataTransfer;
      if (!Transfer) return fail('VERIFICATION_FAILED', 'Ce navigateur ne permet pas de joindre un fichier');
      const transfer = new Transfer();
      transfer.items.add(file);
      input.files = transfer.files;
      ctx.kit.input('input', input, { cancelable: false });
      ctx.kit.plain('change', input, { cancelable: false });
      return input.files?.length === 1
        ? { ok: true, data: { fileName: file.name, size: file.size } }
        : fail('VERIFICATION_FAILED', 'Le fichier n’a pas été joint');
    },
  );
}
