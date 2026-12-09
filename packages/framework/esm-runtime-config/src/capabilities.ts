/**
 * Capacités fournies par l'hôte : objets et fonctions qui ne sont PAS de la configuration.
 *
 * Le magasin de configuration gèle ses valeurs en profondeur ; y mettre l'objet du pont natif gèlerait ses
 * fonctions et casserait le handshake. Ces accesseurs gardent un seul module qui connaît les globales de l'hôte,
 * sans les copier ni les geler. Ils ne valident rien : la forme est vérifiée par le consommateur (esm-platform).
 */

/** Objet posé par l'hôte natif avant le chargement de la page (`window.egenHostBridge`), tel quel ; sinon `undefined`. */
export function getHostBridgeObject(): unknown {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { egenHostBridge?: unknown }).egenHostBridge;
}
