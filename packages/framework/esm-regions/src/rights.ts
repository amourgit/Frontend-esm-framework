/** @module @category Regions */
import type { LayerScope } from './layers.js';
import type { NodeKind } from './types.js';

export type RegionAction = 'arrange' | 'style' | 'add' | 'move' | 'publish' | 'delegate';

export interface Grant {
  /** Rôle métier ; `*` = tout utilisateur. */
  role: string;
  actions: RegionAction[];
  /** Pour qui les changements s'appliquent. */
  scopes: LayerScope[];
  /** Absent : toute la page. */
  on?: NodeKind;
  /** Motif d'identifiant (`topbar.*`). Absent : tout. */
  match?: string;
}

export interface RightsPolicy {
  grants: Grant[];
  /** Ces rôles ne peuvent pas être verrouillés dehors : ni droits ni restrictions ne les arrêtent. */
  adminRoles: string[];
}

export const matchesPattern = (pattern: string, id: string) =>
  pattern.endsWith('*') ? id.startsWith(pattern.slice(0, -1)) : pattern === id;

export const isAdmin = (policy: RightsPolicy, roles: readonly string[]) =>
  roles.some((role) => policy.adminRoles.includes(role));

/** Refus par défaut : sans droit accordé, personne ne modifie. */
export function can(
  policy: RightsPolicy,
  roles: readonly string[],
  action: RegionAction,
  scope: LayerScope,
  target?: { kind: NodeKind; id: string },
): boolean {
  if (isAdmin(policy, roles)) return true;
  return policy.grants.some(
    (grant) =>
      (grant.role === '*' || roles.includes(grant.role)) &&
      grant.actions.includes(action) &&
      grant.scopes.includes(scope) &&
      (!target ||
        ((!grant.on || grant.on === target.kind) && (!grant.match || matchesPattern(grant.match, target.id)))),
  );
}
