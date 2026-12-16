import { beforeEach, describe, expect, it, vi } from 'vitest';
import { attach } from '@egen-civitas/esm-extensions';
import { tryRegisterExtension } from './components';

vi.mock('@egen-civitas/esm-extensions', async () => ({
  ...(await vi.importActual<object>('@egen-civitas/esm-extensions')),
  attach: vi.fn(),
  registerExtension: vi.fn(),
}));
vi.mock('./load-lifecycles', () => ({ loadLifeCycles: vi.fn() }));

describe('extension sans slot', () => {
  beforeEach(() => vi.clearAllMocks());

  it('est posée dans l’arbre de régions dès qu’elle décrit sa place', () => {
    tryRegisterExtension('@egen/app', { name: 'bouton', component: 'c', meta: { region: { parent: 'page.haut' } } });
    expect(attach).toHaveBeenCalledWith('region-slot', 'bouton');
  });

  it('un slot nommé reste honoré, et sans description de place rien n’est attaché', () => {
    tryRegisterExtension('@egen/app', { name: 'a', component: 'c', slot: 'topbar-slot', meta: { region: {} } });
    tryRegisterExtension('@egen/app', { name: 'b', component: 'c' });
    expect(attach).toHaveBeenCalledTimes(1);
    expect(attach).toHaveBeenCalledWith('topbar-slot', 'a');
  });
});
