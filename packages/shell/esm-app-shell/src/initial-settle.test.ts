import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Le barrel `esm-framework/src/internal` est aliasé en stub dans vitest.config ; on le mocke
// ici pour piloter le compteur de rendus d'extensions.
const pendingCount = vi.hoisted(() => ({ value: 0 }));
const settleListeners = vi.hoisted(() => ({ listeners: new Set<() => void>() }));

vi.mock('@egen-civitas/esm-framework/src/internal', () => ({
  getPendingExtensionRenderCount: () => pendingCount.value,
  subscribePendingExtensionRenders: (listener: () => void) => {
    settleListeners.listeners.add(listener);
    return () => settleListeners.listeners.delete(listener);
  },
}));

import { firstRoutingEvent, waitForInitialInterface } from './initial-settle';

function dispatchRoutingEvent() {
  window.dispatchEvent(new Event('single-spa:routing-event'));
}

function settleOneRender() {
  pendingCount.value = Math.max(0, pendingCount.value - 1);
  settleListeners.listeners.forEach((listener) => listener());
}

describe('firstRoutingEvent', () => {
  it('résout au prochain single-spa:routing-event', async () => {
    const promise = firstRoutingEvent();
    dispatchRoutingEvent();
    await expect(promise).resolves.toBeUndefined();
  });
});

describe('waitForInitialInterface', () => {
  beforeEach(() => {
    pendingCount.value = 0;
    settleListeners.listeners.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('attend la navigation initiale puis les parcels d’extensions', async () => {
    const navigation = firstRoutingEvent();
    const settled = waitForInitialInterface(navigation);

    // Ni routing-event ni parcel : rien ne doit résoudre pour l'instant.
    let resolved = false;
    void settled.then(() => {
      resolved = true;
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(resolved).toBe(false);

    dispatchRoutingEvent();
    // Fenêtre de quiétude de 150 ms : laisser le temps de vérifier qu'on ne résout pas trop tôt.
    await new Promise((r) => setTimeout(r, 50));
    expect(resolved).toBe(false);

    await expect(settled).resolves.toBeUndefined();
    expect(resolved).toBe(true);
  });

  it('reste en attente tant qu’un parcel d’extension n’est pas monté', async () => {
    pendingCount.value = 2;
    const navigation = firstRoutingEvent();
    const settled = waitForInitialInterface(navigation);

    dispatchRoutingEvent();
    await new Promise((r) => setTimeout(r, 50));

    // Un seul parcel terminé : il en reste un → toujours en attente.
    settleOneRender();
    await new Promise((r) => setTimeout(r, 50));

    let resolved = false;
    void settled.then(() => {
      resolved = true;
    });
    await new Promise((r) => setTimeout(r, 50));
    expect(resolved).toBe(false);

    settleOneRender();
    await expect(settled).resolves.toBeUndefined();
  });
});
