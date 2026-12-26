import { describe, expect, it, vi } from 'vitest';
import { createContentArbiter, routeSpecificity, withPageHost } from './content-arbiter.js';

const at = (path: string) => ({ pathname: path }) as Location;
const under = (prefix: string) => (l: Location) => l.pathname.startsWith(prefix);

describe('arbitre de la région de contenu', () => {
  it('une seule page : la route la plus précise, le repli en dernier, quel que soit l’ordre', () => {
    const arbiter = createContentArbiter();
    arbiter.add({ name: '404', specificity: 0, fallback: true, matches: () => true });
    arbiter.add({ name: 'large', specificity: 2, matches: under('/rh') });
    arbiter.add({ name: 'precise', specificity: 9, matches: under('/rh/conges') });
    const active = (path: string) => ['404', 'large', 'precise'].filter((n) => arbiter.isActive(n, at(path)));
    expect(active('/rh')).toEqual(['large']);
    expect(active('/rh/conges')).toEqual(['precise']);
    expect(active('/inconnu')).toEqual(['404']);
  });

  it('précision d’une route', () => {
    expect([routeSpecificity('home'), routeSpecificity(['a', 'abc']), routeSpecificity(/x/), routeSpecificity(true)]).toEqual(
      [4, 3, 0, 0],
    );
  });

  it('le nœud entre avant le montage et sort après le démontage', async () => {
    const log: string[] = [];
    const step = (name: string) => vi.fn(async () => void log.push(name));
    const wrapped = withPageHost(
      { bootstrap: step('boot'), mount: step('mount'), unmount: [step('unmount')] } as never,
      () => log.push('attach'),
      () => log.push('release'),
    );
    for (const fn of [wrapped.mount, wrapped.unmount].flat() as Array<(p: object) => Promise<void>>) await fn({});
    expect(log).toEqual(['attach', 'mount', 'unmount', 'release']);
  });
});
