/** @module @category API */
import { defineService } from '@egen-civitas/esm-runtime-config';
import { egenFetch, sessionEndpoint } from './egen-fetch.js';
import type { FetchConfig } from './egen-fetch.js';
import type { FetchResponse, Session } from './types/index.js';

/**
 * Lecture de la session : où et comment elle est obtenue. Le Core peut la fournir autrement (autre protocole, jeton
 * géré par l'hôte) ou l'envelopper (journal, repli).
 *
 * @category API
 */
export interface SessionProvider {
  /** Obtient la session courante. `init.headers` porte l'éventuelle connexion explicite (Basic). */
  fetchSession(init: FetchConfig): Promise<FetchResponse<Session>>;
}

/**
 * Service `session`. Par défaut : requête REST `egenFetch` sur le point de terminaison de session.
 *
 * @category API
 */
export const sessionService = defineService<SessionProvider>('session', {
  fetchSession: (init) => egenFetch<Session>(sessionEndpoint, init),
});
