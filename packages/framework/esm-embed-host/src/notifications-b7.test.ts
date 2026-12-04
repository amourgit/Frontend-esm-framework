import { afterEach, describe, expect, it, vi } from 'vitest';
import { harness, tick } from './__tests__/harness.js';
import type { HostProviders, NotificationShown } from './index.js';

const closers: Array<() => void> = [];
afterEach(() => {
  while (closers.length) closers.pop()!();
  vi.useRealTimers();
});
const grants = { notifications: {}, dialogs: {} };
async function h(providers: HostProviders) {
  const r = await harness({ providers, approved: grants as any, requested: ['notifications', 'dialogs'] });
  closers.push(r.close);
  return r.client;
}

describe('notifications étendues (B7)', () => {
  it('closed : résolue avec la cause donnée par le Core', async () => {
    let close!: (r: 'user') => void;
    const c = await h({ notifications: { show: (): NotificationShown => ({ closed: new Promise((res) => (close = res as never)) }) } });
    const handle = await c.notifications.show({ kind: 'info', title: 'x', id: 't1' });
    expect(handle).toMatchObject({ id: 't1', displayed: true });
    close('user');
    await expect(handle.closed).resolves.toBe('user');
  });

  it('displayed:false (doublon) : closed déjà résolue « deduplicated »', async () => {
    const c = await h({ notifications: { show: () => false } });
    const handle = await c.notifications.show({ kind: 'info', title: 'x', id: 'dup' });
    expect(handle.displayed).toBe(false);
    await expect(handle.closed).resolves.toBe('deduplicated');
  });

  it('dismiss : ferme côté Core (dismiss du fournisseur) et résout « api »', async () => {
    const dismiss = vi.fn();
    const c = await h({ notifications: { show: (): NotificationShown => ({ closed: new Promise(() => undefined), dismiss }) } });
    const handle = await c.notifications.show({ kind: 'info', title: 'x', id: 't2' });
    await handle.dismiss();
    await expect(handle.closed).resolves.toBe('api');
    expect(dismiss).toHaveBeenCalledOnce();
    await expect(handle.dismiss()).resolves.toBeUndefined(); // idempotent
  });

  it('un Core qui ne sait pas dire quand le toast se ferme : fermeture estimée à timeoutMs (jamais pendante)', async () => {
    const c = await h({ notifications: { show: () => undefined } });
    const handle = await c.notifications.show({ kind: 'info', title: 'x', timeoutMs: 40 });
    expect(handle.id).toMatch(/^n-/);
    await expect(handle.closed).resolves.toBe('timeout');
  });

  it('connexion perdue : closed se résout « api » au lieu de rester pendante', async () => {
    const c = await h({ notifications: { show: (): NotificationShown => ({ closed: new Promise(() => undefined) }) } });
    const handle = await c.notifications.show({ kind: 'info', title: 'x', id: 't3' });
    (c as any)._onClosed('local');
    await expect(handle.closed).resolves.toBe('api');
  });

  it('deux toasts, deux fermetures : chaque poignée reçoit la sienne', async () => {
    const closers2: Array<(r: 'user' | 'timeout') => void> = [];
    const c = await h({ notifications: { show: (): NotificationShown => ({ closed: new Promise((res) => closers2.push(res as never)) }) } });
    const a = await c.notifications.show({ kind: 'info', title: 'a', id: 'a' });
    const b = await c.notifications.show({ kind: 'info', title: 'b', id: 'b' });
    closers2[1]!('timeout');
    closers2[0]!('user');
    await expect(Promise.all([a.closed, b.closed])).resolves.toEqual(['user', 'timeout']);
  });

  it('action : transmise au Core telle quelle quand l’app a le droit de publier ce sujet', async () => {
    const show = vi.fn();
    const r = await harness({ providers: { notifications: { show }, events: { publish: vi.fn(), subscribe: () => () => undefined } }, approved: { notifications: {}, events: { publish: ['app.demo.*'] } } as any, requested: ['notifications', 'events'] });
    closers.push(r.close);
    const c = r.client;
    await c.notifications.show({ kind: 'info', title: 'x', action: { label: 'Annuler', topic: 'app.demo.undo' } });
    expect(show.mock.calls[0]![0]).toMatchObject({ action: { label: 'Annuler', topic: 'app.demo.undo' } });
  });

  it('action sur un sujet que l’app ne peut pas publier : DENIED, rien n’est affiché', async () => {
    const show = vi.fn();
    const c = await h({ notifications: { show } });
    await expect(c.notifications.show({ kind: 'info', title: 'x', action: { label: 'Go', topic: 'core.admin.reset' } })).rejects.toMatchObject({ code: 'DENIED' });
    expect(show).not.toHaveBeenCalled();
  });

  it('dismiss d’un toast d’une autre app / inconnu : sans effet', async () => {
    const dismiss = vi.fn();
    const c = await h({ notifications: { show: (): NotificationShown => ({ dismiss }) } });
    await expect((c as any).call('notifications', 'dismiss', ['inconnu'])).resolves.toBeUndefined();
    expect(dismiss).not.toHaveBeenCalled();
  });
});

describe('dialogs.alert (B7)', () => {
  it('servie si le Core la fournit', async () => {
    const alert = vi.fn();
    const c = await h({ dialogs: { confirm: async () => true, alert } });
    await c.dialogs.alert({ title: 'Info', message: 'Fini' });
    expect(alert).toHaveBeenCalledWith({ title: 'Info', message: 'Fini' }, { moduleName: expect.any(String) });
  });
  it('absente côté Core : UNKNOWN_METHOD, jamais simulée par un confirm', async () => {
    const confirm = vi.fn(async () => true);
    const c = await h({ dialogs: { confirm } });
    await expect(c.dialogs.alert({ title: 'Info', message: 'Fini' })).rejects.toMatchObject({ code: 'UNKNOWN_METHOD' });
    expect(confirm).not.toHaveBeenCalled();
  });
});
