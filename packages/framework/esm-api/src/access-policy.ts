/** @module @category API */
import { defineService } from '@egen-civitas/esm-runtime-config';
import { isUndefined } from 'lodash-es';
import type { Privilege, Role } from './types/index.js';

/**
 * Politique de droits : qui est super-utilisateur et quand un utilisateur détient un privilège.
 * `userHasAccess` orchestre ces deux règles ; le Core peut remplacer chacune sans copier le code du framework.
 *
 * Ne pas confondre avec `AuthorizationProvider` (fournisseur de l'en-tête `Authorization`, cibles natives).
 *
 * @category API
 */
export interface AccessPolicy {
  /** `true` si l'utilisateur contourne les contrôles de privilèges. */
  isSuperUser(user: { roles: Array<Role> }): boolean;
  /** `true` si l'utilisateur détient tous les privilèges exigés (`undefined` : aucune exigence). */
  hasPrivilege(requiredPrivilege: string | string[] | undefined, user: { privileges: Array<Privilege> }): boolean;
}

/**
 * Service `authorization`. Par défaut : le rôle « System Developer » est super-utilisateur, et un privilège se compare
 * à `display`.
 *
 * @category API
 */
export const authorizationService = defineService<AccessPolicy>('authorization', {
  isSuperUser(user) {
    return !isUndefined(user.roles.find((role) => role.display === 'System Developer'));
  },
  hasPrivilege(requiredPrivilege, user) {
    if (typeof requiredPrivilege === 'string') {
      return !isUndefined(user.privileges.find((p) => requiredPrivilege === p.display));
    } else if (Array.isArray(requiredPrivilege)) {
      return requiredPrivilege.every((rp) => !isUndefined(user.privileges.find((p) => rp === p.display)));
    } else if (!isUndefined(requiredPrivilege)) {
      console.error(`Could not understand privileges "${requiredPrivilege}"`);
    }

    return true;
  },
});
