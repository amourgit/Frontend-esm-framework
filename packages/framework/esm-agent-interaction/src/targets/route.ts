/** Adresse courante de la page : chemin et requête. */
export interface CurrentPath {
  pathname: string;
  search: string;
}

/** Comparaison d'une route demandée avec l'adresse courante (`*` final = préfixe). */
export function routeMatches(current: CurrentPath, route: string): boolean {
  const here = `${current.pathname}${route.includes('?') ? current.search : ''}`;
  return route.endsWith('*') ? here.startsWith(route.slice(0, -1)) : here === route;
}
