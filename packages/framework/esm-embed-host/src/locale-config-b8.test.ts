import { afterEach, describe, expect, it, vi } from 'vitest';
import { harness } from './__tests__/harness.js';
import type { HostProviders } from './index.js';

const closers: Array<() => void> = [];
afterEach(() => {
  while (closers.length) closers.pop()!();
});
async function h(providers: HostProviders, approved: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  const r = await harness({ providers, approved: approved as any, requested: ['locale', 'config'], ...extra } as any);
  closers.push(r.close);
  return r.client;
}
const base = { locale: { get: () => 'fr-GA' }, config: { get: () => ({ ui: { theme: { density: 'compact' }, pageSize: 25 }, flag: false, nothing: null }) } } as HostProviders;

describe('locale étendue (B8)', () => {
  it('format.* : dans la langue du Shell (mise en cache), sans échange', async () => {
    const c = await h(base);
    await vi.waitFor(() => expect(c.locale.format.number(1234.5)).toBe(new Intl.NumberFormat('fr-GA').format(1234.5))); // langue du Shell préchargée
    expect(c.locale.format.number(1234567.5)).toBe(new Intl.NumberFormat('fr-GA').format(1234567.5));
    expect(c.locale.format.date(Date.UTC(2026, 11, 2), { timeZone: 'UTC', dateStyle: 'long' })).toBe(new Intl.DateTimeFormat('fr-GA', { timeZone: 'UTC', dateStyle: 'long' }).format(Date.UTC(2026, 11, 2)));
    expect(c.locale.format.relativeTime(-1, 'day')).toBe(new Intl.RelativeTimeFormat('fr-GA', { numeric: 'auto' }).format(-1, 'day'));
  });

  it('change du Shell : le formatage suit la nouvelle langue', async () => {
    let cb: ((v: string) => void) | undefined;
    const c = await h({ ...base, locale: { get: () => 'fr', subscribe: (f) => ((cb = f), () => undefined) } });
    await c.locale.onChange(() => undefined);
    await vi.waitFor(() => expect(cb).toBeDefined());
    cb!('en-US');
    await vi.waitFor(() => expect(c.locale.format.number(1234.5)).toBe('1,234.5'));
  });

  it('fallbackChain : repli par sous-étiquettes + langue du Shell', async () => {
    const c = await h(base);
    await expect(c.locale.fallbackChain()).resolves.toEqual(['fr-GA', 'fr', 'en']);
  });

  it('fallbackChain : restreinte aux locales du manifeste', async () => {
    const c = await h(base, {}, { controls: { locales: { supported: ['fr', 'en'] } } });
    await expect(c.locale.fallbackChain()).resolves.toEqual(['fr', 'en']);
  });

  it('set : demande refusée sans grant write ; acceptée avec ; non servie si le Core ne sait pas', async () => {
    const set = vi.fn();
    const noWrite = await h({ ...base, locale: { get: () => 'fr', set } });
    await expect(noWrite.locale.set('en')).rejects.toMatchObject({ code: 'DENIED' });
    expect(set).not.toHaveBeenCalled();
    const withWrite = await h({ ...base, locale: { get: () => 'fr', set } }, { locale: { write: true } });
    await withWrite.locale.set('en');
    expect(set).toHaveBeenCalledWith('en', { moduleName: expect.any(String) });
    const unsupported = await h(base, { locale: { write: true } });
    await expect(unsupported.locale.set('en')).rejects.toMatchObject({ code: 'UNKNOWN_METHOD' });
  });

  it('set : étiquette invalide refusée avant tout échange', async () => {
    const c = await h({ ...base, locale: { get: () => 'fr', set: vi.fn() } }, { locale: { write: true } });
    await expect(c.locale.set('fr_GA')).rejects.toMatchObject({ code: 'INVALID_ARGS' });
  });
});

describe('config étendue (B8)', () => {
  it('getValue : chemin pointé, repli, valeurs falsy conservées', async () => {
    const c = await h(base);
    await expect(c.config.getValue('ui.theme.density')).resolves.toBe('compact');
    await expect(c.config.getValue<number>('ui.pageSize', 10)).resolves.toBe(25);
    await expect(c.config.getValue<boolean>('flag', true)).resolves.toBe(false);
    await expect(c.config.getValue('nothing', 'x')).resolves.toBeNull();
    await expect(c.config.getValue('absent.chemin', 'repli')).resolves.toBe('repli');
    await expect(c.config.getValue('absent')).resolves.toBeUndefined();
  });

  it('getValue : jamais de chemin hérité ou dangereux', async () => {
    const c = await h(base);
    for (const p of ['__proto__', 'constructor', 'ui.constructor', 'ui.__proto__.polluted', 'toString', 'ui.', '.ui']) {
      await expect(c.config.getValue(p, 'sûr')).resolves.toBe('sûr');
    }
  });

  it('environment : clés fermées ; non fournie : UNKNOWN_METHOD ; invalide : INTERNAL', async () => {
    const ok = await h({ ...base, environment: () => ({ name: 'staging', appBaseUrl: 'https://staging.egen.example', secret: 'x' } as any) });
    await expect(ok.config.environment()).resolves.toEqual({ name: 'staging', appBaseUrl: 'https://staging.egen.example' });
    const none = await h(base);
    await expect(none.config.environment()).rejects.toMatchObject({ code: 'UNKNOWN_METHOD' });
    const bad = await h({ ...base, environment: () => ({ name: 'prod-interne', appBaseUrl: 'ftp://x' } as any) });
    await expect(bad.config.environment()).rejects.toMatchObject({ code: 'INTERNAL' });
  });
});
