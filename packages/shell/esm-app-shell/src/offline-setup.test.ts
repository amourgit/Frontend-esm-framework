import { describe, expect, it, vi } from 'vitest';
import { setupOfflineMode, type OfflineSetupDeps } from './offline-setup';

function deps(serviceWorkerEnabled: boolean, offlineEnabled: boolean, overrides: Partial<OfflineSetupDeps> = {}) {
  const calls: string[] = [];
  const value: OfflineSetupDeps = {
    serviceWorkerEnabled,
    offlineEnabled,
    registerServiceWorker: vi.fn(async () => void calls.push('register')),
    activateOfflineCapability: vi.fn(async () => void calls.push('activate')),
    startStaticDependencyPrecaching: vi.fn(() => void calls.push('precache')),
    ...overrides,
  };
  return { value, calls };
}

describe('setupOfflineMode', () => {
  it('service worker + offline (Web historique) : enregistre, active, puis précache — dans cet ordre', async () => {
    const { value, calls } = deps(true, true);
    await setupOfflineMode(value);
    expect(calls).toEqual(['register', 'activate', 'precache']);
  });

  it('service worker sans offline : enregistre le SW, n’active ni les données ni le précache', async () => {
    const { value, calls } = deps(true, false);
    await setupOfflineMode(value);
    expect(calls).toEqual(['register']);
    expect(value.activateOfflineCapability).not.toHaveBeenCalled();
    expect(value.startStaticDependencyPrecaching).not.toHaveBeenCalled();
  });

  it('offline sans service worker (natif) : les données hors ligne sont activées, rien ne touche au service worker', async () => {
    const { value, calls } = deps(false, true);
    await setupOfflineMode(value);
    expect(calls).toEqual(['activate']);
    expect(value.registerServiceWorker).not.toHaveBeenCalled();
    expect(value.startStaticDependencyPrecaching).not.toHaveBeenCalled();
  });

  it("un échec d'enregistrement du service worker se propage et n'active pas la suite", async () => {
    const failure = new Error('SW refusé');
    const { value } = deps(true, true, { registerServiceWorker: vi.fn().mockRejectedValue(failure) });
    await expect(setupOfflineMode(value)).rejects.toBe(failure);
    expect(value.activateOfflineCapability).not.toHaveBeenCalled();
    expect(value.startStaticDependencyPrecaching).not.toHaveBeenCalled();
  });

  it("un échec d'activation hors ligne se propage (l'appelant le journalise)", async () => {
    const failure = new Error('stockage indisponible');
    const { value } = deps(true, true, { activateOfflineCapability: vi.fn().mockRejectedValue(failure) });
    await expect(setupOfflineMode(value)).rejects.toBe(failure);
    expect(value.startStaticDependencyPrecaching).not.toHaveBeenCalled();
  });
});
