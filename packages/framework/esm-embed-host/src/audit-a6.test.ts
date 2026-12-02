import { afterEach, describe, expect, it } from 'vitest';
import type { AuditEvent } from '@egen-civitas/esm-embed-protocol';
import { harness, tick, MODULE } from './__tests__/harness.js';
import { createEventBus, type HostProviders } from './index.js';

const closers: Array<() => void> = [];
afterEach(() => {
  while (closers.length) closers.pop()!();
});

const SECRET = 'jeton-ultra-secret-42';

async function setup(audit: (e: AuditEvent) => void, extra: Partial<HostProviders> = {}) {
  const providers: HostProviders = { events: createEventBus(), notifications: { show: () => true }, tenant: { get: () => ({ id: 't1' }) }, audit, ...extra };
  const r = await harness({
    providers,
    approved: { events: { publish: ['app.demo.*'], subscribe: ['app.demo.*'] }, notifications: {}, tenant: {} } as any,
    requested: ['events', 'notifications', 'tenant'],
  });
  closers.push(r.close);
  return r;
}

describe('audit du Shell (A6)', () => {
  it('connexion, appels (ok / refusé / invalide) et abonnements sont journalisés', async () => {
    const log: AuditEvent[] = [];
    const { client } = await setup((e) => log.push(e));
    await tick();
    await client.tenant.get();
    await client.events.publish('app.demo.x', { a: 1 });
    await expect(client.events.publish('core.interdit', 1)).rejects.toMatchObject({ code: 'DENIED' });
    await expect(client.notifications.show({ kind: 'bad' as any, title: 't' })).rejects.toMatchObject({ code: 'INVALID_ARGS' });
    await client.events.subscribe('app.demo.x', () => undefined);
    await expect(client.events.subscribe('core.interdit', () => undefined)).rejects.toBeDefined();
    await tick();

    expect(log[0]).toMatchObject({ kind: 'connection.opened', moduleName: MODULE });
    expect((log[0] as any).granted).toEqual(expect.arrayContaining(['events', 'tenant']));
    const calls = log.filter((e) => e.kind === 'call') as Extract<AuditEvent, { kind: 'call' }>[];
    expect(calls.find((c) => c.capability === 'tenant' && c.method === 'get')).toMatchObject({ outcome: 'ok', moduleName: MODULE });
    expect(calls.find((c) => c.method === 'publish' && c.outcome === 'ok')).toBeDefined();
    expect(calls.find((c) => c.method === 'publish' && c.outcome === 'DENIED')).toBeDefined();
    expect(calls.find((c) => c.capability === 'notifications' && c.outcome === 'INVALID_ARGS')).toBeDefined();
    expect(calls.every((c) => typeof c.durationMs === 'number' && c.durationMs >= 0 && typeof c.ts === 'number')).toBe(true);
    const subs = log.filter((e) => e.kind === 'subscribe') as Extract<AuditEvent, { kind: 'subscribe' }>[];
    expect(subs.map((s) => s.outcome)).toEqual(expect.arrayContaining(['ok', 'DENIED']));
  });

  it('CONFIDENTIALITÉ : aucune charge utile, argument, sujet ni valeur retournée dans le journal', async () => {
    const log: AuditEvent[] = [];
    const { client, close } = await setup((e) => log.push(e), { tenant: { get: () => ({ id: SECRET }) } });
    await client.events.publish('app.demo.prive', { token: SECRET }, { correlationId: SECRET.slice(0, 20) });
    await client.events.publish('app.demo.prive', SECRET).catch(() => undefined);
    await client.notifications.show({ kind: 'info', title: SECRET, subtitle: SECRET, id: 'secret.id' });
    await client.events.subscribe('app.demo.prive', () => undefined);
    await client.tenant.get();
    await tick();
    close();
    await tick();
    const dump = JSON.stringify(log);
    expect(dump).not.toContain(SECRET);
    expect(dump).not.toContain('prive'); // pas même le nom du sujet
    expect(dump).not.toContain('secret.id');
    // et la forme est fermée : seuls des champs connus, tous scalaires ou listes d'identifiants
    const allowed = new Set(['kind', 'moduleName', 'ts', 'granted', 'denied', 'reason', 'capability', 'method', 'outcome', 'durationMs']);
    for (const e of log) for (const k of Object.keys(e)) expect(allowed.has(k)).toBe(true);
  });

  it('un récepteur d’audit qui lève n’interrompt ni l’appel ni la connexion', async () => {
    const { client } = await setup(() => {
      throw new Error('journal HS');
    });
    await expect(client.tenant.get()).resolves.toEqual({ id: 't1' });
    await client.events.publish('app.demo.ok', 1);
  });

  it('fermeture : connection.closed avec la raison', async () => {
    const log: AuditEvent[] = [];
    const { close } = await setup((e) => log.push(e));
    close();
    await tick();
    expect(log.some((e) => e.kind === 'connection.closed' && e.moduleName === MODULE)).toBe(true);
  });

  it('sans fournisseur d’audit : aucun changement de comportement', async () => {
    const { client } = await setup(undefined as any);
    await expect(client.tenant.get()).resolves.toEqual({ id: 't1' });
  });
});
