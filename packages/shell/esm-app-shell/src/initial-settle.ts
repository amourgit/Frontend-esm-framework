import {
  getPendingExtensionRenderCount,
  subscribePendingExtensionRenders,
} from '@egen-civitas/esm-framework/src/internal';

/**
 * Attente de l'interface initiale : le splash de démarrage ne doit se fermer que lorsque
 * TOUT ce qui compose l'écran courant est réellement en place — applications single-spa
 * montées ET parcels d'extensions (topbar, zones, menus…) montés. Sans cela, le loader
 * disparaît dès `start()` et les contributions des apps apparaissent progressivement.
 */

const ROUTING_EVENT = 'single-spa:routing-event';
/** Durée pendant laquelle le compteur de parcels doit rester à zéro pour considérer l'interface prête. */
const QUIET_PERIOD_MS = 150;
/** Borne haute : le loader ne doit jamais rester affiché indéfiniment (app fautive, event perdu…). */
const MAX_WAIT_MS = 30_000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Résout au prochain `single-spa:routing-event` : le premier correspond à la fin de la
 * navigation initiale, donc au montage de toutes les applications actives. La promesse
 * peut être créée avant `start()` sans risque — aucun événement de routage ne peut
 * survenir avant.
 */
export function firstRoutingEvent(): Promise<void> {
  return new Promise((resolve) => {
    const onEvent = () => {
      window.removeEventListener(ROUTING_EVENT, onEvent);
      resolve();
    };
    window.addEventListener(ROUTING_EVENT, onEvent);
  });
}

function nextPendingExtensionRenderSettled(): Promise<void> {
  return new Promise((resolve) => {
    const unsubscribe = subscribePendingExtensionRenders(() => {
      unsubscribe();
      resolve();
    });
  });
}

/**
 * Attend que le compteur de rendus d'extensions reste à zéro pendant {@link QUIET_PERIOD_MS}
 * (fenêtre de quiétude absorbant les slots montés à la marge du premier routing-event).
 * Borné par `deadline` : en cas de dépassement on laisse le loader se fermer quand même.
 */
async function waitForExtensionRendersIdle(deadline: number): Promise<void> {
  while (Date.now() < deadline) {
    if (getPendingExtensionRenderCount() === 0) {
      await delay(QUIET_PERIOD_MS);
      if (getPendingExtensionRenderCount() === 0) {
        return;
      }
    } else {
      const remaining = deadline - Date.now();
      await Promise.race([nextPendingExtensionRenderSettled(), delay(remaining)]);
    }
  }
}

/**
 * Résout quand l'interface initiale est prête : navigation single-spa initiale terminée
 * (`navigationSettled`, à créer avant `start()`) puis tous les parcels d'extensions montés.
 * Si la navigation met plus de {@link MAX_WAIT_MS}, on continue quand même sur l'état
 * courant des parcels — le loader ne doit jamais bloquer le démarrage.
 */
export async function waitForInitialInterface(navigationSettled: Promise<void>): Promise<void> {
  const deadline = Date.now() + MAX_WAIT_MS;
  await Promise.race([navigationSettled, delay(MAX_WAIT_MS)]);
  await waitForExtensionRendersIdle(deadline);
}
