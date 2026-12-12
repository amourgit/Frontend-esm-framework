/** @module @category Dimensions */
// Portée d'adresse : `<racine SPA>/<template>/<instance>/…/<route de l'app>`. Fonctions pures.
//
// La dimension PAR DÉFAUT (quelle qu'elle soit, au choix de l'administration) vit à la racine du SPA, sans segment.
// Toute autre dimension active fait partie de la base du SPA (`getEgenSpaBase()`), donc toutes les apps la suivent.
// Règle stricte : les paires écrites dans l'adresse doivent être le DÉBUT EXACT du chemin canonique de la sélection
// qu'elles désignent. Une instance inconnue, interdite ou mal rattachée est refusée de la même façon (aucune fuite).
// Ce contrôle protège l'interface, pas les données : le serveur doit autoriser CHAQUE requête.
import { type DimensionContext, pathOf, resolveSelection, type SelectionSources } from './context.js';

/** Routes d'authentification : propres à l'instance EGEN, jamais sous une dimension. */
export const PUBLIC_SEGMENTS: ReadonlyArray<string> = ['login', 'logout', 'change-password'];

type Scoped = Pick<DimensionContext, 'templates' | 'instances' | 'defaults'>;

/** Paires `template/instance` de la sélection, ancêtres compris, dans l'ordre hiérarchique. */
export function scopePairs(context: Scoped, selection: Record<string, string>): string[] {
  const byId = new Map(context.instances.map((i) => [i.id, i]));
  return context.templates.flatMap((template) =>
    pathOf(context.instances, selection[template.id])
      .map((id) => byId.get(id)!)
      .filter((instance) => instance.templateId === template.id)
      .reverse()
      .map((instance) => `${template.slug}/${instance.slug}`),
  );
}

export const scopePath = (context: Scoped, selection: Record<string, string>): string =>
  scopePairs(context, selection)
    .map((pair) => `${pair}/`)
    .join('');

/** La portée d'adresse d'une sélection : vide si c'est celle par défaut (`home`, son chemin complet). */
export const urlScope = (context: Scoped, selection: Record<string, string>, home: string): string => {
  const path = scopePath(context, selection);
  return path === home ? '' : path;
};

export interface SplitPath {
  /** Paires lues en tête d'adresse. */
  pairs: Array<[template: string, instance: string]>;
  /** Route de l'app, sans barre initiale. */
  rest: string;
}

/** Sépare la portée de la route. Seuls les slugs de templates connus sont lus comme portée. */
export function splitScope(relative: string, templateSlugs: ReadonlyArray<string>): SplitPath {
  const segments = relative.replace(/^\/+/, '').split('/');
  const pairs: SplitPath['pairs'] = [];
  let index = 0;
  while (templateSlugs.includes(segments[index]) && segments[index + 1]) {
    pairs.push([segments[index], segments[index + 1]]);
    index += 2;
  }
  return { pairs, rest: segments.slice(index).join('/') };
}

export interface ScopeResolution {
  selection: Record<string, string>;
  /** Portée canonique de la sélection : `a/b/`, ou `''` pour la dimension par défaut. */
  scope: string;
  rest: string;
}

/**
 * Résout la portée demandée par une adresse : ce qu'elle n'écrit pas vaut le défaut. `context` ne doit contenir QUE
 * les instances accessibles à l'utilisateur ; `home` est le chemin de la dimension par défaut déclarée, calculé sur
 * TOUTES les instances (un utilisateur qui n'y a pas accès est donc envoyé sous l'adresse explicite de la sienne).
 * Retourne `null` si l'adresse est refusée.
 */
export function resolveScope(
  context: Scoped,
  { pairs, rest }: SplitPath,
  home = '',
  resolve = resolveSelection,
): ScopeResolution | null {
  const wanted: Record<string, string> = {};
  for (const [templateSlug, instanceSlug] of pairs) {
    const template = context.templates.find((t) => t.slug === templateSlug);
    const instance = context.instances.find((i) => i.templateId === template?.id && i.slug === instanceSlug);
    if (!template || !instance) return null;
    wanted[template.id] = instance.id;
  }
  const selection = resolve(context, [wanted]);
  const canonical = scopePairs(context, selection);
  if (pairs.some((pair, index) => canonical[index] !== pair.join('/'))) return null;
  return { selection, scope: urlScope(context, selection, home), rest };
}
