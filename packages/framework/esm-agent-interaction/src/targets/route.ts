/** Comparaison d'une route demandée avec l'adresse courante (`*` final = préfixe). */
export function routeMatches(location: Pick<Location, 'pathname' | 'search'>, route: string): boolean {
  const here = `${location.pathname}${route.includes('?') ? location.search : ''}`;
  return route.endsWith('*') ? here.startsWith(route.slice(0, -1)) : here === route;
}
