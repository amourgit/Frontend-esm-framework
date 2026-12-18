/** @module @category Regions */

// Règle de visibilité par adresse : `{ "route": "/notes*" }` (visible seulement ici) ou `{ "notRoute": ["/login*"] }`.
// Un motif n'est PAS une expression régulière (un document venu de l'extérieur ne doit pas pouvoir en écrire une
// coûteuse) : `*` remplace n'importe quelle suite de caractères, le reste est littéral.

const cache = new Map<string, RegExp>();

function glob(pattern: string): RegExp {
  let re = cache.get(pattern);
  if (!re) {
    const source = pattern
      .slice(0, 200)
      .split('*')
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*');
    re = new RegExp(`^${source}$`);
    cache.set(pattern, re);
  }
  return re;
}

const list = (value: unknown): string[] | null =>
  typeof value === 'string' ? [value] : Array.isArray(value) && value.every((v) => typeof v === 'string') ? value : null;

export const isRouteRule = (rule: unknown): boolean =>
  !!rule && typeof rule === 'object' && ('route' in rule || 'notRoute' in rule);

/** Adresse sans la base de l'application (`window.spaBase`), toujours précédée d'une barre oblique. */
export function normalizePath(path: string, base = ''): string {
  // La base peut se terminer par `/` (`getEgenSpaBase()`) : on la compare sans, et sur une frontière de segment
  // (`/spa` ne retire rien de `/spaghetti`).
  const root = base.replace(/\/+$/, '');
  const inside = root && (path === root || path.startsWith(`${root}/`));
  const trimmed = inside ? path.slice(root.length) : path;
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/** `undefined` : ce n'est pas une règle de route (le port `matches` de l'hôte décide). */
export function evaluateRouteRule(rule: unknown, path: string): boolean | undefined {
  if (!isRouteRule(rule)) return undefined;
  const { route, notRoute } = rule as { route?: unknown; notRoute?: unknown };
  const only = route === undefined ? [] : list(route);
  const not = notRoute === undefined ? [] : list(notRoute);
  // Une règle mal écrite masque : jamais d'affichage par défaut sur une déclaration invalide.
  if (!only || !not) return false;
  return (only.length === 0 || only.some((p) => glob(p).test(path))) && !not.some((p) => glob(p).test(path));
}
