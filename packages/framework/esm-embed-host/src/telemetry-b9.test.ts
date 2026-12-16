import { afterEach, describe, expect, it, vi } from 'vitest';
import { harness, tick, MODULE } from './__tests__/harness.js';
import type { HostProviders } from './index.js';

const closers: Array<() => void> = [];
afterEach(() => {
  while (closers.length) closers.pop()!();
});

type Sink = { log: any[]; metric: any[]; error: any[]; trace: any[]; health: any[] };
function sink(full = true): { sink: Sink; telemetry: NonNullable<HostProviders['telemetry']> } {
  const s: Sink = { log: [], metric: [], error: [], trace: [], health: [] };
  const telemetry: any = { log: (...a: any[]) => s.log.push(a), metric: (...a: any[]) => s.metric.push(a) };
  if (full) {
    telemetry.error = (...a: any[]) => s.error.push(a);
    telemetry.trace = (...a: any[]) => s.trace.push(a);
    telemetry.health = (...a: any[]) => s.health.push(a);
  }
  return { sink: s, telemetry };
}
async function h(telemetry: HostProviders['telemetry'], config: Record<string, unknown> = {}, controls: Record<string, unknown> = {}) {
  const r = await harness({ providers: { telemetry }, approved: { telemetry: config } as any, requested: ['telemetry'], controls } as any);
  closers.push(r.close);
  return r.client;
}

describe('télémétrie étendue (B9)', () => {
  it('error : transmise avec attribution, message et pile tronqués côté client', async () => {
    const { sink: s, telemetry } = sink();
    const c = await h(telemetry);
    const err = new TypeError('x'.repeat(5000));
    err.stack = 'pile\n'.repeat(2000);
    await c.telemetry.error(err, { page: 'liste' });
    const [e, ctx, from] = s.error[0];
    expect(e.name).toBe('TypeError');
    expect(e.message.length).toBeLessThanOrEqual(2000);
    expect(e.stack.length).toBeLessThanOrEqual(4096);
    expect(ctx).toEqual({ page: 'liste' });
    expect(from).toMatchObject({ moduleName: MODULE });
  });

  it('error : accepte aussi une valeur qui n’est pas une Error', async () => {
    const { sink: s, telemetry } = sink();
    const c = await h(telemetry);
    await c.telemetry.error('échec brut');
    await c.telemetry.error({ code: 7 });
    expect(s.error[0][0]).toMatchObject({ name: 'Error', message: 'échec brut' });
    expect(s.error[1][0].message).toBe('{"code":7}');
  });

  it('trace : mesure sans gêner le résultat ni l’exception de fn', async () => {
    const { sink: s, telemetry } = sink();
    const c = await h(telemetry);
    await expect(c.telemetry.trace('charger', async () => 42)).resolves.toBe(42);
    await expect(c.telemetry.trace('echouer', () => Promise.reject(new Error('boum')))).rejects.toThrow('boum');
    // `trace` envoie sa mesure sans attendre l'hôte : on attend qu'elle arrive, sans durée devinée.
    await vi.waitFor(() => expect(s.trace).toHaveLength(2));
    expect(s.trace[0].slice(0, 3)).toEqual(['charger', expect.any(Number), true]);
    expect(s.trace[1].slice(0, 3)).toEqual(['echouer', expect.any(Number), false]);
    expect(s.trace[0][1]).toBeGreaterThanOrEqual(0);
  });

  it('health : transmis tel quel, détail tronqué côté hôte', async () => {
    const { sink: s, telemetry } = sink();
    const c = await h(telemetry);
    await c.telemetry.health('degraded', 'cache lent');
    expect(s.health[0].slice(0, 2)).toEqual(['degraded', 'cache lent']);
  });

  it('fournisseur plus ancien (log/metric seulement) : error, trace et health y sont ramenées', async () => {
    const { sink: s, telemetry } = sink(false);
    const c = await h(telemetry);
    await c.telemetry.error(new RangeError('hors limites'), { a: 1 });
    await c.telemetry.trace('op', () => 1);
    await c.telemetry.health('failing', 'base HS');
    await vi.waitFor(() => expect(s.metric).toHaveLength(1)); // la mesure de `trace` part sans attente
    expect(s.log[0].slice(0, 3)).toEqual(['error', 'RangeError: hors limites', expect.objectContaining({ errorType: 'RangeError', a: 1 })]);
    expect(s.metric[0].slice(0, 3)).toEqual(['trace.op', expect.any(Number), { ok: true }]);
    expect(s.log[1].slice(0, 3)).toEqual(['error', 'health: failing', { detail: 'base HS' }]);
  });

  it('niveaux : ceux non autorisés par l’opérateur sont ignorés sans erreur', async () => {
    const { sink: s, telemetry } = sink();
    const c = await h(telemetry, { levels: ['warn', 'error'] });
    await c.telemetry.log('debug', 'bruit');
    await c.telemetry.log('info', 'bruit');
    await c.telemetry.log('warn', 'utile');
    expect(s.log.map((l) => l[1])).toEqual(['utile']);
  });

  it('échantillonnage : metric/trace/debug/info réduits ; error, warn et health jamais', async () => {
    const { sink: s, telemetry } = sink();
    const c = await h(telemetry, { sampleRate: 0.5 }, { random: vi.fn().mockReturnValueOnce(0.9).mockReturnValueOnce(0.1).mockReturnValue(0.9) });
    await c.telemetry.metric('m1', 1); // 0.9 → écarté
    await c.telemetry.metric('m2', 2); // 0.1 → gardé
    await c.telemetry.log('info', 'i'); // 0.9 → écarté
    await c.telemetry.log('warn', 'w'); // jamais échantillonné
    await c.telemetry.error(new Error('e'));
    await c.telemetry.health('failing');
    expect(s.metric.map((m) => m[0])).toEqual(['m2']);
    expect(s.log.map((l) => l[1])).toEqual(['w']);
    expect(s.error).toHaveLength(1);
    expect(s.health).toHaveLength(1);
  });

  it('confidentialité : contexte > 8 Kio remplacé par un marqueur, jamais transmis', async () => {
    const { sink: s, telemetry } = sink();
    const c = await h(telemetry);
    await c.telemetry.log('info', 'x', { secret: 'S'.repeat(9000) });
    await c.telemetry.metric('m', 1, { secret: 'S'.repeat(9000) });
    expect(JSON.stringify(s)).not.toContain('SSSS');
    expect(s.log[0][2]).toEqual({ _truncated: true });
    expect(s.metric[0][2]).toEqual({ _truncated: true });
  });

  it('masquage par le Shell : appliqué avant envoi ; s’il échoue, les données sont abandonnées', async () => {
    const a = sink();
    a.telemetry.redact = (d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, k === 'email' ? '***' : v]));
    const c1 = await h(a.telemetry);
    await c1.telemetry.log('info', 'x', { email: 'a@b.c', page: 'p' });
    expect(a.sink.log[0][2]).toEqual({ email: '***', page: 'p' });
    const b = sink();
    b.telemetry.redact = () => {
      throw new Error('redact HS');
    };
    const c2 = await h(b.telemetry);
    await c2.telemetry.log('info', 'x', { email: 'a@b.c' });
    expect(b.sink.log[0][2]).toBeUndefined();
  });

  it('diagnostics : durée aller-retour et erreurs de transport observées', async () => {
    const { telemetry } = sink();
    const c = await h(telemetry);
    await c.telemetry.health('ok');
    const d = c.diagnostics();
    expect(typeof d.rttMs).toBe('number');
    expect(d.recentErrors).toEqual([]);
  });
});
