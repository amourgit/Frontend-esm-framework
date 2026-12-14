/** Les affirmations de `docs/matching/GUIDE.md`, exécutées : si le comportement change, le guide est à corriger. */
import { describe, expect, it, vi } from 'vitest';
import { createMatchingEngine, getMatchingStore, matchAll, matchAny, matchRule } from './index';

describe('exemples du guide', () => {
  it('premier exemple', () => {
    const engine = createMatchingEngine({
      matchers: [
        {
          id: 'majeur-inscrit',
          match: matchAll([matchRule('age', 'gte', 18, { type: 'number' }), matchRule('statut', 'equals', 'inscrit')]),
        },
      ],
    });
    expect(engine.test({ age: 20, statut: 'inscrit' }).outcome).toBe('matched');
    expect(engine.test({ age: 15, statut: 'inscrit' }).outcome).toBe('mismatched');
    expect(engine.test({ statut: 'inscrit' }).outcome).toBe('error');
  });

  it('first-match', () => {
    const engine = createMatchingEngine({
      categories: { orientation: { strategy: 'first-match' } },
      matchers: [
        { id: 'urgent', category: 'orientation', priority: 10, match: matchRule('niveau', 'equals', 'urgent') },
        { id: 'normal', category: 'orientation', match: matchRule('niveau', 'exists') },
      ],
    });
    expect(engine.test({ niveau: 'urgent' }).matchers).toEqual({ urgent: 'matched', normal: 'skipped' });
  });

  it('exemple complet', async () => {
    const toast = vi.fn();
    const navigate = vi.fn();
    const engine = createMatchingEngine({
      ports: { toast, navigate },
      matchers: [
        {
          id: 'demande-prioritaire',
          match: matchAll([
            matchRule('reference', 'regex', '^DEM-\\d{4}$', { type: 'string', normalize: ['trim'] }),
            matchAny([
              matchRule('montant', 'gte', 1000, { type: 'number', coerce: true }),
              matchRule('tags', 'contains', 'urgent', { type: 'array', onMissing: 'mismatch' }),
            ]),
          ]),
          actions: {
            onMatch: [
              { type: 'store', params: { name: 'demandes', key: 'derniere' } },
              { type: 'toast', params: { title: 'Demande prioritaire' } },
              { type: 'navigate', params: { to: '${egenSpaBase}/prioritaires' } },
            ],
          },
        },
      ],
    });
    const result = await engine.match({ reference: ' DEM-2026 ', montant: '2500' });
    expect(result.outcome).toBe('matched');
    expect(getMatchingStore('demandes').getState().derniere).toMatchObject({ outcome: 'matched' });
    expect(toast).toHaveBeenCalledWith({ title: 'Demande prioritaire' });
    expect(navigate).toHaveBeenCalledWith('${egenSpaBase}/prioritaires');
  });
});
