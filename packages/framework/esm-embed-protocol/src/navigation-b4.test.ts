import { describe, expect, it } from 'vitest';
import { CAPABILITIES, buildFallbackChain, capContext, telemetryPolicy, truncateText, validateCall, validateNavigateOptions, validateTelemetryConfig } from './index.js';

const v = (m: string, ...a: unknown[]) => validateCall('navigation', m, a);

describe('navigation@1 étendue (B4)', () => {
  it('navigate(path) historique reste valide ; options validées', () => {
    expect(v('navigate', '/a')).toBeNull();
    expect(v('navigate', '/a', { replace: true, target: 'newTab', query: { q: 'x', n: 1, b: false, z: null }, hash: '#h', relativeTo: 'app' })).toBeNull();
    expect(v('navigate', 'http://evil.example')).not.toBeNull();
    expect(v('navigate', '/a', { target: 'popup' })).toContain('target');
    expect(v('navigate', '/a', { relativeTo: 'x' })).toContain('relativeTo');
    expect(v('navigate', '/a', { query: { 'bad key': 1 } })).toContain('query');
    expect(v('navigate', '/a', { query: { k: { nested: 1 } } })).toContain('query.k');
    expect(v('navigate', '/a', { hash: 'a b' })).toContain('hash');
    expect(v('navigate', '/a', 'x')).toContain('objet');
  });
  it('query : ≤ 50 paramètres', () => {
    const q = Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`k${i}`, 1]));
    expect(validateNavigateOptions({ query: q })).toContain('50');
  });
  it('current / canGoBack sans argument ; exists chemin interne ; back ≤ 1 argument', () => {
    expect(v('current')).toBeNull();
    expect(v('current', 1)).not.toBeNull();
    expect(v('canGoBack')).toBeNull();
    expect(v('exists', '/x')).toBeNull();
    expect(v('exists', 'x')).not.toBeNull();
    expect(v('back')).toBeNull();
    expect(v('back', { ok: 1 })).toBeNull();
    expect(v('back', 1, 2)).not.toBeNull();
  });
  it('intent : slug objet-action, params objet ≤ 8 Ko, options validées', () => {
    expect(v('intent', 'dossier-ouvrir')).toBeNull();
    expect(v('intent', 'dossier-ouvrir', { id: 1 }, { replace: true })).toBeNull();
    expect(v('intent', 'ouvrir')).not.toBeNull();
    expect(v('intent', 'Dossier-Ouvrir')).not.toBeNull();
    expect(v('intent', 'a-b', 'x')).toContain('params');
    expect(v('intent', 'a-b', { big: 'x'.repeat(9000) })).toContain('8 Ko');
    expect(v('intent', 'a-b', {}, { target: 'x' })).toContain('target');
  });
});

describe('lifecycle@1 (B5)', () => {
  it('closing : méthode hôte → app, comme canLeave', () => {
    const methods = CAPABILITIES.lifecycle.methods as Record<string, { direction?: string }>;
    expect(methods.closing?.direction).toBe('host-to-app');
    expect(methods.canLeave?.direction).toBe('host-to-app');
  });
});

describe('events@1 étendus (B6)', () => {
  const p = (...a: unknown[]) => validateCall('events', 'publish', a);
  it('publish(topic) et publish(topic, payload) restent valides', () => {
    expect(p('app.x')).toBeNull();
    expect(p('app.x', { a: 1 })).toBeNull();
  });
  it('options : to, correlationId, v', () => {
    expect(p('app.x', 1, { to: '@acme/app', correlationId: 'c-1', v: 3 })).toBeNull();
    expect(p('app.x', undefined, { to: 'shell' })).toBeNull();
    expect(p('app.x', 1, { to: 'a b' })).toContain('to');
    expect(p('app.x', 1, { correlationId: '' })).toContain('correlationId');
    expect(p('app.x', 1, { v: 0 })).toContain('v');
    expect(p('app.x', 1, { source: 'shell' })).toContain('inconnue');
    expect(p('app.x', 1, 'x')).toContain('objet');
    expect(p('app.x', 1, {}, 4)).not.toBeNull();
  });
});

describe('notifications / dialogs étendus (B7)', () => {
  const n = (...a: unknown[]) => validateCall('notifications', 'show', a);
  it('show : action {label, topic} validée', () => {
    expect(n({ kind: 'info', title: 't', action: { label: 'Annuler', topic: 'app.demo.undo' } })).toBeNull();
    expect(n({ kind: 'info', title: 't', action: { label: '', topic: 'app.demo.undo' } })).toContain('label');
    expect(n({ kind: 'info', title: 't', action: { label: 'x', topic: 'Pas Valide' } })).toContain('topic');
    expect(n({ kind: 'info', title: 't', action: { label: 'x', topic: 'a.b', onClick: 'js' } })).toContain('inconnu');
    expect(n({ kind: 'info', title: 't', action: 'x' })).toContain('action');
  });
  it('dismiss : identifiant de toast', () => {
    expect(validateCall('notifications', 'dismiss', ['theme.saved'])).toBeNull();
    expect(validateCall('notifications', 'dismiss', ['a b'])).not.toBeNull();
    expect(validateCall('notifications', 'dismiss', [])).not.toBeNull();
  });
  it('dialogs.alert : title + message seulement (pas de prompt)', () => {
    expect(validateCall('dialogs', 'alert', [{ title: 't', message: 'm' }])).toBeNull();
    expect(validateCall('dialogs', 'alert', [{ title: 't' }])).not.toBeNull();
    expect(validateCall('dialogs', 'alert', [{ title: 't', message: 'm', danger: true }])).toContain('inconnu');
    expect(validateCall('dialogs', 'prompt', [{ title: 't', message: 'm' }])).not.toBeNull();
  });
});

describe('locale / config étendus (B8)', () => {
  it('locale.set : étiquette BCP 47 ; fallbackChain sans argument', () => {
    expect(validateCall('locale', 'set', ['fr-GA'])).toBeNull();
    expect(validateCall('locale', 'set', ['fr_GA'])).not.toBeNull();
    expect(validateCall('locale', 'set', [])).not.toBeNull();
    expect(validateCall('locale', 'fallbackChain', [])).toBeNull();
    expect(validateCall('config', 'environment', [])).toBeNull();
  });
  it('buildFallbackChain', () => {
    expect(buildFallbackChain('fr-GA')).toEqual(['fr-GA', 'fr', 'en']);
    expect(buildFallbackChain('en-GB')).toEqual(['en-GB', 'en']);
    expect(buildFallbackChain('zh-Hant-TW', { default: 'fr' })).toEqual(['zh-Hant-TW', 'zh-Hant', 'zh', 'fr']);
    expect(buildFallbackChain('fr-GA', { supported: ['fr', 'en'] })).toEqual(['fr', 'en']);
    expect(buildFallbackChain('de-DE', { supported: ['fr'] })).toEqual(['de-DE', 'de', 'en']); // rien de géré : chaîne complète plutôt que vide
    expect(buildFallbackChain('n’importe quoi')).toEqual(['en']);
  });
});

describe('telemetry@1 étendue (B9)', () => {
  const t = (m: string, ...a: unknown[]) => validateCall('telemetry', m, a);
  it('error / trace / health : formes attendues', () => {
    expect(t('error', { name: 'TypeError', message: 'x', stack: 's' })).toBeNull();
    expect(t('error', { name: 'E', message: '' }, { k: 1 })).toBeNull();
    expect(t('error', { name: '', message: 'x' })).not.toBeNull();
    expect(t('error', { name: 'E', message: 'x'.repeat(2001) })).not.toBeNull();
    expect(t('error', { name: 'E', message: 'x', stack: 'x'.repeat(4097) })).not.toBeNull();
    expect(t('error', 'texte')).not.toBeNull();
    expect(t('trace', 'chargement', 12.5, true)).toBeNull();
    expect(t('trace', 'chargement', -1, true)).not.toBeNull();
    expect(t('trace', 'chargement', 1, 'oui')).not.toBeNull();
    expect(t('health', 'degraded', 'cache lent')).toBeNull();
    expect(t('health', 'down')).not.toBeNull();
    expect(t('health', 'ok', 'x'.repeat(501))).not.toBeNull();
  });
  it('politique : valeurs invalides → défaut, jamais d’erreur', () => {
    expect(telemetryPolicy(undefined)).toEqual({ levels: ['debug', 'info', 'warn', 'error'], sampleRate: 1 });
    expect(telemetryPolicy({ levels: ['warn', 'error', 'bruit'], sampleRate: 0.25 })).toEqual({ levels: ['warn', 'error'], sampleRate: 0.25 });
    expect(telemetryPolicy({ sampleRate: 7 }).sampleRate).toBe(1);
    expect(validateTelemetryConfig({ levels: ['x'], sampleRate: 2 })).toHaveLength(2);
    expect(validateTelemetryConfig({ levels: ['warn'], sampleRate: 0.5 })).toEqual([]);
  });
  it('troncature et plafond de contexte', () => {
    expect(truncateText('abcdef', 4)).toBe('abc…');
    expect(truncateText('ab', 4)).toBe('ab');
    expect(capContext({ a: 1 })).toEqual({ a: 1 });
    expect(capContext({ big: 'x'.repeat(9000) })).toEqual({ _truncated: true });
    expect(capContext(undefined)).toBeUndefined();
  });
});
