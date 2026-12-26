import type { ActivityFn, LifeCycles } from 'single-spa';

type Url = Parameters<ActivityFn>[0];

/** Région de contenu : UNE seule page y est montée à la fois. */
export const CONTENT_REGION = 'page.principal';

export interface ContentPage {
  name: string;
  /** Longueur de la route littérale (0 : expression régulière). La plus précise l'emporte. */
  specificity: number;
  /** Page de repli (ex. 404) : seulement si aucune autre ne répond. */
  fallback?: boolean;
  matches: (url: Url) => boolean;
}

export const routeSpecificity = (route: unknown): number =>
  Array.isArray(route)
    ? Math.max(0, ...route.map(routeSpecificity))
    : typeof route === 'string'
      ? route.length
      : 0;

/**
 * Désigne la page de contenu d'une adresse. Sans état : le même résultat quel que soit l'ordre d'enregistrement
 * (repli en dernier, puis route la plus précise, puis nom).
 */
export function createContentArbiter() {
  const pages: ContentPage[] = [];
  const rank = (a: ContentPage, b: ContentPage) =>
    Number(!!a.fallback) - Number(!!b.fallback) || b.specificity - a.specificity || a.name.localeCompare(b.name, 'en');
  return {
    add(page: ContentPage): void {
      pages.push(page);
      pages.sort(rank);
    },
    isActive: (name: string, url: Url): boolean => pages.find((p) => p.matches(url))?.name === name,
  };
}

type Step = (props: any) => Promise<unknown>;
const steps = (value: unknown): Step[] => (Array.isArray(value) ? value : value ? [value as Step] : []);

/** Exécute `attach` avant le montage de la page et `release` après son démontage. */
export function withPageHost(lifecycles: LifeCycles, attach: () => void, release: () => void): LifeCycles {
  return {
    ...lifecycles,
    mount: [async () => attach(), ...steps(lifecycles.mount)],
    unmount: [...steps(lifecycles.unmount), async () => release()],
  };
}
