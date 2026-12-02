import { afterEach, describe, expect, it, vi } from 'vitest';
import { harness, tick, MODULE } from './__tests__/harness.js';
import { createEventBus, type HostProviders } from './index.js';

const OTHER = '@acme/esm-other-app';
const closers: Array<() => void> = [];
afterEach(() => {
  while (closers.length) closers.pop()!();
});

const grants = { events: { publish: ['app.*', 'core.*'], subscribe: ['app.*', 'core.*'] } };

async function two(extra: { providers?: HostProviders } = {}) {
  const bus = createEventBus(() => 1_700_000_000_000);
  const providers: HostProviders = { events: bus, ...extra.providers };
  const a = await harness({ providers, approved: grants, requested: ['events'] });
  const b = await harness({ providers, approved: grants, requested: ['events'], moduleName: OTHER });
  closers.push(a.close, b.close);
  return { bus, a: a.client, b: b.client };
}

describe('événements étendus (B6)', () => {
  it('abonnement enveloppe : meta.source posé par le Shell, id, ts', async () => {
    const { a, b } = await two();
    const got: any[] = [];
    await b.events.on('app.demo.saved', (e) => got.push(e));
    await a.events.publish('app.demo.saved', { id: 1 }, { v: 2 });
    await tick();
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ topic: 'app.demo.saved', payload: { id: 1 }, meta: { source: MODULE, ts: 1_700_000_000_000, v: 2 } });
    expect(typeof got[0].meta.id).toBe('string');
  });

  it('source non falsifiable : ni les options ni la charge utile ne peuvent la fixer', async () => {
    const { a, b } = await two();
    const got: any[] = [];
    await b.events.on('app.demo.x', (e) => got.push(e));
    await expect(a.events.publish('app.demo.x', {}, { source: 'shell' } as any)).rejects.toMatchObject({ code: 'INVALID_ARGS' });
    await a.events.publish('app.demo.x', { meta: { source: 'shell' }, source: 'shell' });
    await tick();
    expect(got[0].meta.source).toBe(MODULE);
  });

  it('abonnement historique : charge utile seule, inchangée', async () => {
    const { a, b } = await two();
    const raw: unknown[] = [];
    await b.events.subscribe('app.demo.legacy', (p) => raw.push(p));
    await a.events.publish('app.demo.legacy', { n: 1 });
    await tick();
    expect(raw).toEqual([{ n: 1 }]);
  });

  it('ciblage to : seul le destinataire reçoit ; to=shell : aucune app', async () => {
    const { a, b, bus } = await two();
    const gotA: any[] = [];
    const gotB: any[] = [];
    await a.events.on('app.demo.t', (e) => gotA.push(e));
    await b.events.on('app.demo.t', (e) => gotB.push(e));
    await a.events.publish('app.demo.t', 1, { to: OTHER });
    await a.events.publish('app.demo.t', 2, { to: 'shell' });
    bus.publishAsShell('app.demo.t', 3, { to: MODULE });
    await tick();
    expect(gotB.map((e) => e.payload)).toEqual([1]);
    expect(gotA.map((e) => e.payload)).toEqual([3]);
    expect(gotA[0].meta.source).toBe('shell');
  });

  it('ciblage appliqué aussi aux abonnements historiques', async () => {
    const { a, b } = await two();
    const raw: unknown[] = [];
    await a.events.subscribe('app.demo.legacy2', (p) => raw.push(p));
    await b.events.publish('app.demo.legacy2', 'pour-lautre', { to: OTHER });
    await tick();
    expect(raw).toEqual([]);
  });

  it('once : première occurrence puis désabonnement ; timeout → TIMEOUT', async () => {
    const { a, b } = await two();
    const p = b.events.once('app.demo.once');
    await tick();
    await a.events.publish('app.demo.once', 'a');
    await a.events.publish('app.demo.once', 'b');
    await expect(p).resolves.toMatchObject({ payload: 'a' });
    await expect(b.events.once('app.demo.jamais', { timeoutMs: 40 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('request/respond : corrélation, réponse typée, ciblage de la réponse', async () => {
    const { a, b } = await two();
    await b.events.respond<{ x: number }, { y: number }>('app.demo.calc', (p) => ({ y: p.x * 2 }));
    await expect(a.events.request('app.demo.calc', { x: 21 }, { to: OTHER })).resolves.toEqual({ y: 42 });
  });

  it('request : erreur du répondeur → rejet typé ; absence de réponse → TIMEOUT', async () => {
    const { a, b } = await two();
    await b.events.respond('app.demo.boom', () => {
      throw new Error('échec métier');
    });
    await expect(a.events.request('app.demo.boom', {})).rejects.toMatchObject({ code: 'INTERNAL', message: 'échec métier' });
    await expect(a.events.request('app.demo.silence', {}, { timeoutMs: 50 })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('requêtes concurrentes : chaque réponse revient à son demandeur', async () => {
    const { a, b } = await two();
    await b.events.respond<number, number>('app.demo.sq', async (n) => {
      await tick(n === 1 ? 30 : 5);
      return n * n;
    });
    const r = await Promise.all([a.events.request<number>('app.demo.sq', 1), a.events.request<number>('app.demo.sq', 3)]);
    expect(r).toEqual([1, 9]);
  });

  it('define : publication validée, version portée, événements invalides ignorés et signalés', async () => {
    const { a, b } = await two();
    const isDoc = (p: unknown): p is { id: number } => !!p && typeof (p as any).id === 'number';
    const ta = a.events.define('app.demo.doc', { version: 3, validate: isDoc });
    const tb = b.events.define('app.demo.doc', { version: 3, validate: isDoc });
    const errors: any[] = [];
    b.lifecycle.onError((e) => errors.push(e));
    const got: any[] = [];
    await tb.on((e) => got.push(e));
    await ta.publish({ id: 1 });
    await a.events.publish('app.demo.doc', { id: 'pas-un-nombre' }, { v: 3 });
    await a.events.publish('app.demo.doc', { id: 2 }, { v: 9 });
    await tick();
    expect(got).toHaveLength(1);
    expect(got[0].meta.v).toBe(3);
    expect(errors).toHaveLength(2);
    await expect(ta.publish({ id: 'x' } as any)).rejects.toMatchObject({ code: 'INVALID_ARGS' });
  });

  it('droits : publier ou s’abonner hors grant reste refusé, y compris en mode enveloppe', async () => {
    const bus = createEventBus();
    const r = await harness({ providers: { events: bus }, approved: { events: { publish: ['app.demo.*'], subscribe: ['core.theme.*'] } }, requested: ['events'] });
    closers.push(r.close);
    await expect(r.client.events.publish('core.theme.x', 1)).rejects.toMatchObject({ code: 'DENIED' });
    await expect(r.client.events.on('app.autre.x', () => undefined)).rejects.toBeDefined();
  });

  it('fournisseur plus ancien (sans meta) : source « unknown », rien ne casse', async () => {
    const legacy: HostProviders['events'] = (() => {
      const subs = new Map<string, Set<(p: unknown) => void>>();
      return {
        publish: (t: string, p: unknown) => subs.get(t)?.forEach((cb) => cb(p)),
        subscribe: (t: string, cb: (p: unknown) => void) => (subs.set(t, (subs.get(t) ?? new Set()).add(cb)), () => subs.get(t)!.delete(cb)),
      };
    })();
    const r = await harness({ providers: { events: legacy }, approved: grants, requested: ['events'] });
    closers.push(r.close);
    const got: any[] = [];
    await r.client.events.on('app.demo.old', (e) => got.push(e));
    await r.client.events.publish('app.demo.old', 5);
    await tick();
    expect(got[0]).toMatchObject({ payload: 5, meta: { source: 'unknown' } });
    vi.fn();
  });
});
