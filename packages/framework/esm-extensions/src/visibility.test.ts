import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type Contribution,
  explainVisibility,
  getKnownContributions,
  isContributionVisible,
  noteContribution,
  registerVisibilityPolicy,
  subscribeContributions,
  subscribeVisibility,
} from './visibility.js';

const contribution: Contribution = { kind: 'extension', name: 'a', moduleName: 'm' };
const undo: Array<() => void> = [];
const register: typeof registerVisibilityPolicy = (policy) => {
  const off = registerVisibilityPolicy(policy);
  undo.push(off);
  return off;
};

afterEach(() => {
  undo.splice(0).forEach((off) => off());
});

describe('pipeline de visibilité', () => {
  it('sans politique, tout est visible', () => {
    expect(isContributionVisible(contribution)).toBe(true);
  });

  it('toutes les politiques doivent accepter, et le diagnostic nomme celles qui refusent', () => {
    register({ name: 'oui', isVisible: () => true });
    register({ name: 'non', isVisible: () => false });
    expect(isContributionVisible(contribution)).toBe(false);
    expect(explainVisibility(contribution)).toEqual({ visible: false, hiddenBy: ['non'] });
  });

  it('une politique qui lève masque par défaut, et laisse passer avec onError: show', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fail = () => {
      throw new Error('x');
    };
    const off = register({ name: 'p', isVisible: fail });
    expect(isContributionVisible(contribution)).toBe(false);
    off();
    register({ name: 'p', isVisible: fail, onError: 'show' });
    expect(isContributionVisible(contribution)).toBe(true);
  });

  it('prévient les abonnés à l’enregistrement et à la désinscription', () => {
    const listener = vi.fn();
    undo.push(subscribeVisibility(listener));
    register({ name: 'p', isVisible: () => true })();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('retient chaque contribution connue, visible ou non, une seule fois', () => {
    const listener = vi.fn();
    undo.push(subscribeContributions(listener));
    const hidden: Contribution = { kind: 'page', name: 'p-inventaire', moduleName: 'm-inventaire' };
    register({ name: 'non', isVisible: () => false });
    noteContribution(hidden);
    noteContribution(hidden);
    isContributionVisible(hidden);
    expect(getKnownContributions().filter((c) => c.name === 'p-inventaire')).toHaveLength(1);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
