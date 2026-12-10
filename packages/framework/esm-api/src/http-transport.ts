/** @module @category API */
import { defineService } from '@egen-civitas/esm-runtime-config';

/**
 * Transport HTTP d'`egenFetch` : l'envoi effectif de la requête, après la préparation de l'URL et des en-têtes et
 * l'autorisation. Le Core peut le remplacer ou l'envelopper (journal, jeton, reprise) avec `overrideService`.
 *
 * @category API
 */
export interface HttpTransport {
  fetch(url: string, init: RequestInit): Promise<Response>;
}

/**
 * Service `http.transport`. Par défaut : `window.fetch`, résolu **à chaque appel** (et non capturé au chargement),
 * pour que le remplacement de `window.fetch` par un test ou par l'hôte reste pris en compte.
 *
 * @category API
 */
export const httpTransportService = defineService<HttpTransport>('http.transport', {
  fetch: (url, init) => window.fetch(url, init),
});
