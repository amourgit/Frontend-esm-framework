import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { act, screen, fireEvent } from '@testing-library/react';
import { renderSnackbars, showSnackbar } from './index';

describe('showSnackbar — handle de suivi', () => {
  let mounted = false;
  const mount = () => {
    if (mounted) return;
    mounted = true;
    const target = document.createElement('div');
    document.body.appendChild(target);
    renderSnackbars(target);
  };
  beforeAll(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  // Le rendu des snackbars doit être monté (abonné au sujet) AVANT le premier `showSnackbar`.
  beforeEach(async () => {
    mount();
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
  });
  afterAll(vi.useRealTimers);

  const flush = async (ms = 0) => {
    await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
  };

  it('titre invalide : undefined (comportement d’erreur inchangé)', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(showSnackbar({ title: '  ' })).toBeUndefined();
    spy.mockRestore();
  });

  it('délai : closed se résout en « timeout »', async () => {
    const h = showSnackbar({ title: 'Délai', autoClose: true, timeoutInMs: 300 })!;
    await flush();
    expect(screen.getByRole('alertdialog', { name: /délai/i })).toBeInTheDocument();
    await flush(300 + 250);
    await expect(h.closed).resolves.toBe('timeout');
    expect(screen.queryByRole('alertdialog', { name: /délai/i })).not.toBeInTheDocument();
  });

  it('bouton de fermeture : « user » ; bouton d’action : « action » (et le rappel est appelé)', async () => {
    const h1 = showSnackbar({ title: 'Fermer', autoClose: false })!;
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /close snackbar/i }));
    await flush(250);
    await expect(h1.closed).resolves.toBe('user');

    const onAction = vi.fn();
    const h2 = showSnackbar({ title: 'Agir', actionButtonLabel: 'Annuler', onActionButtonClick: onAction, autoClose: false })!;
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    await flush(250);
    expect(onAction).toHaveBeenCalledTimes(1);
    await expect(h2.closed).resolves.toBe('action');
  });

  it('close() : « api », immédiat ; idempotent', async () => {
    const h = showSnackbar({ title: 'Api', autoClose: false })!;
    await flush();
    h.close();
    await flush();
    await expect(h.closed).resolves.toBe('api');
    expect(screen.queryByRole('alertdialog', { name: /api/i })).not.toBeInTheDocument();
    expect(() => h.close()).not.toThrow();
  });

  it('close() avant l’affichage : le snackbar n’apparaît jamais', async () => {
    const h = showSnackbar({ title: 'Jamais', autoClose: false })!;
    h.close();
    await flush();
    await expect(h.closed).resolves.toBe('api');
    expect(screen.queryByRole('alertdialog', { name: /jamais/i })).not.toBeInTheDocument();
  });

  it('doublon exact : le premier se résout en « replaced »', async () => {
    const a = showSnackbar({ title: 'Même', autoClose: false })!;
    await flush();
    const b = showSnackbar({ title: 'Même', autoClose: false })!;
    await flush();
    await expect(a.closed).resolves.toBe('replaced');
    b.close();
    await flush();
  });
});
