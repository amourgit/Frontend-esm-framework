import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type Contribution,
  explainVisibility,
  isContributionVisible,
  registerVisibilityPolicy,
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
});
