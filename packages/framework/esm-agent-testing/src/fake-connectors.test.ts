import { describe, expect, it } from 'vitest';
import type { CapabilityDescriptor } from '@egen-civitas/esm-agent-protocol';
import { FakeConnector, FakeConnectorRegistry, failure } from './fake-connectors.js';

const provider = (over: Partial<CapabilityDescriptor> = {}): CapabilityDescriptor => ({
  id: 'personnes.vacataire.set_department',
  title: 'Associer un vacataire à un département',
  description: 'Associe un vacataire à un département.',
  plane: 'provider',
  riskClass: 'write_reversible',
  requiredPermissions: ['personnes:vacataire:update'],
  visualEquivalent: null,
  idempotent: true,
  supportsDryRun: true,
  timeoutMs: 15_000,
  owner: 'app-personnes',
  version: '1.2.0',
  parameters: {
    type: 'object',
    required: ['vacataireId', 'department'],
    properties: { vacataireId: { type: 'string' }, department: { type: 'string' } },
  },
  ...over,
});

describe('FakeConnector', () => {
  it('répond par un ActionResult de succès avec la donnée du traitement', async () => {
    const connector = new FakeConnector({ descriptor: provider(), handler: (p) => ({ updated: p.vacataireId }) });
    const result = await connector.invoke({ vacataireId: 'v42', department: 'Mathématiques' });
    expect(result).toMatchObject({ ok: true, data: { updated: 'v42' } });
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(result.error).toBeUndefined();
  });

  it('enregistre chaque appel, dans l’ordre', async () => {
    const connector = new FakeConnector({ descriptor: provider() });
    await connector.invoke({ vacataireId: 'a', department: 'x' });
    await connector.invoke({ vacataireId: 'b', department: 'y' });
    expect(connector.calls.map((c) => c.params.vacataireId)).toEqual(['a', 'b']);
  });

  it('INPUT_INVALID si un paramètre obligatoire manque, et le dit (réessai possible après correction)', async () => {
    const connector = new FakeConnector({ descriptor: provider() });
    const result = await connector.invoke({ vacataireId: 'v42' });
    expect(result.ok).toBe(false);
    expect(result.error).toEqual({
      code: 'INPUT_INVALID',
      message: 'Paramètre obligatoire absent : « department »',
      retryable: true,
    });
  });

  it('failWith force un échec avec le code de l’annexe E ; `retryable` suit la colonne « Nouvel essai ? »', async () => {
    const unavailable = new FakeConnector({ descriptor: provider(), failWith: { code: 'PROVIDER_UNAVAILABLE' } });
    expect((await unavailable.invoke({ vacataireId: 'a', department: 'x' })).error).toMatchObject({
      code: 'PROVIDER_UNAVAILABLE',
      retryable: true,
    });
    const denied = new FakeConnector({
      descriptor: provider(),
      failWith: { code: 'PERMISSION_DENIED', message: 'Droit insuffisant' },
    });
    expect((await denied.invoke({ vacataireId: 'a', department: 'x' })).error).toEqual({
      code: 'PERMISSION_DENIED',
      message: 'Droit insuffisant',
      retryable: false,
    });
    const timeout = new FakeConnector({ descriptor: provider(), failWith: { code: 'PROVIDER_TIMEOUT' } });
    expect((await timeout.invoke({ vacataireId: 'a', department: 'x' })).error?.retryable).toBe(false);
  });

  it('failWith sans message utilise le code comme message', async () => {
    const connector = new FakeConnector({ descriptor: provider(), failWith: { code: 'TIMEOUT' } });
    expect((await connector.invoke({ vacataireId: 'a', department: 'x' })).error?.message).toBe('TIMEOUT');
  });

  it('un traitement qui lève une erreur devient PROVIDER_FAILED, sans faire échouer l’appelant', async () => {
    const connector = new FakeConnector({
      descriptor: provider(),
      handler: () => {
        throw new Error('Département inconnu');
      },
    });
    expect((await connector.invoke({ vacataireId: 'a', department: 'x' })).error).toEqual({
      code: 'PROVIDER_FAILED',
      message: 'Département inconnu',
      retryable: false,
    });
  });

  it('un traitement qui rejette autre chose qu’une Error est converti en texte', async () => {
    const connector = new FakeConnector({ descriptor: provider(), handler: () => Promise.reject('refus brut') });
    expect((await connector.invoke({ vacataireId: 'a', department: 'x' })).error?.message).toBe('refus brut');
  });

  it('simule la latence', async () => {
    const connector = new FakeConnector({ descriptor: provider(), latencyMs: 120 });
    const result = await connector.invoke({ vacataireId: 'a', department: 'x' });
    expect(result.durationMs).toBeGreaterThanOrEqual(100);
  });

  it('latence et échec se règlent après coup', async () => {
    const connector = new FakeConnector({ descriptor: provider() });
    connector.failWith = { code: 'PROVIDER_FAILED' };
    expect((await connector.invoke({ vacataireId: 'a', department: 'x' })).ok).toBe(false);
    connector.failWith = undefined;
    expect((await connector.invoke({ vacataireId: 'a', department: 'x' })).ok).toBe(true);
  });

  it('refuse un descripteur invalide, en citant la phrase du validateur', () => {
    expect(() => new FakeConnector({ descriptor: provider({ riskClass: 'danger' as never }) })).toThrow(
      'Descripteur invalide : descripteur.riskClass',
    );
  });

  it('refuse un descripteur du plan interface : un connecteur simule le plan provider', () => {
    const ui = provider({ plane: 'interface', requiredPermissions: undefined, requiredPrivileges: [] });
    expect(() => new FakeConnector({ descriptor: ui })).toThrow('plan « provider »');
  });
});

describe('FakeConnectorRegistry', () => {
  it('appelle la capacité demandée et publie les descripteurs', async () => {
    const registry = new FakeConnectorRegistry();
    registry.register({ descriptor: provider(), handler: () => 'fait' });
    expect(registry.descriptors().map((d) => d.id)).toEqual(['personnes.vacataire.set_department']);
    expect(
      await registry.invoke('personnes.vacataire.set_department', { vacataireId: 'a', department: 'x' }),
    ).toMatchObject({ ok: true, data: 'fait' });
    expect(registry.get('personnes.vacataire.set_department')?.calls).toHaveLength(1);
  });

  it('CONNECTOR_NOT_FOUND pour une capacité sans connecteur', async () => {
    const result = await new FakeConnectorRegistry().invoke('inconnue.cap', {});
    expect(result).toEqual({
      ok: false,
      error: { code: 'CONNECTOR_NOT_FOUND', message: 'Aucun connecteur pour « inconnue.cap »', retryable: false },
      durationMs: 0,
    });
  });

  it('une seconde inscription de la même capacité remplace la première', () => {
    const registry = new FakeConnectorRegistry();
    registry.register({ descriptor: provider() });
    const second = registry.register({ descriptor: provider({ version: '2.0.0' }) });
    expect(registry.descriptors()).toHaveLength(1);
    expect(registry.get(second.descriptor.id)).toBe(second);
  });

  it('get renvoie undefined pour une capacité inconnue', () => {
    expect(new FakeConnectorRegistry().get('x.y')).toBeUndefined();
  });
});

describe('failure', () => {
  it('construit un échec normalisé', () => {
    expect(failure('RATE_LIMITED', 'trop vite', 5)).toEqual({
      ok: false,
      error: { code: 'RATE_LIMITED', message: 'trop vite', retryable: true },
      durationMs: 5,
    });
  });
});
