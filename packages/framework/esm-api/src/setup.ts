import { defineConfigSchema, getConfigStore } from '@egen-civitas/esm-config';
import { refetchCurrentUser, startSessionAutoRefresh } from './current-user.js';
import { configSchema, type EsmApiConfigObject } from './config-schema.js';
import { isDevAuthBypassEnabled } from './dev-auth-bypass.js';
import { setCsrfHeaderName } from './csrf.js';

/**
 * @internal
 */
export function setupApiModule() {
  defineConfigSchema('@egen-civitas/esm-api', configSchema);

  const store = getConfigStore('@egen-civitas/esm-api');
  const applyCsrf = () => {
    const state = store.getState();
    if (state.loaded) setCsrfHeaderName((state.config as EsmApiConfigObject | null)?.csrf?.headerName);
  };
  applyCsrf();
  store.subscribe(applyCsrf);

  // Skipper l'appel réseau si le bypass d'authentification est activé
  if (!isDevAuthBypassEnabled()) {
    // handleSessionResponse() rejette volontairement même quand sessionStore a
    // déjà été mis à jour correctement (état "unauthenticated" en cas d'échec) —
    // voir les commentaires dans current-user.ts. Sans ce .catch(), un backend
    // injoignable au tout premier démarrage produit un rejet de promesse non
    // intercepté à chaque tentative, avant même que le composant applicatif
    // n'ait la moindre chance de s'abonner. Même traitement que les deux
    // autres appels de refetchCurrentUser() dans current-user.ts.
    refetchCurrentUser().catch(() => {});

    // Sonde de session pilotée par la config `sessionSync` : le store de
    // config est surveillé pour (re)démarrer la sonde dès que les valeurs
    // changent — un `provide()` tardif ou une surcharge de config est pris
    // en compte sans redémarrage du shell.
    const sessionConfigStore = getConfigStore('@egen-civitas/esm-api');
    let stopSessionProbe: (() => void) | undefined;
    let appliedSessionSync: string | undefined;

    const applySessionSync = (sync: EsmApiConfigObject['sessionSync'] | undefined) => {
      const key = JSON.stringify(sync ?? null);
      if (key === appliedSessionSync) return;
      appliedSessionSync = key;
      stopSessionProbe?.();
      stopSessionProbe = undefined;
      if (sync?.enabled !== false) {
        stopSessionProbe = startSessionAutoRefresh(sync?.intervalMs, {
          pauseWhenHidden: sync?.pauseWhenHidden,
        });
      }
    };

    const applyFromStore = () => {
      const state = sessionConfigStore.getState();
      if (!state.loaded) return;
      applySessionSync((state.config as EsmApiConfigObject | null)?.sessionSync);
    };

    applyFromStore();
    sessionConfigStore.subscribe(applyFromStore);
  }
}
