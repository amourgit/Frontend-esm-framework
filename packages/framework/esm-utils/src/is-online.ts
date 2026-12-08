import type {} from '@egen-civitas/esm-globals';
import { getFrameworkConfig } from '@egen-civitas/esm-runtime-config';

/**
 * Determines if the application should behave as if it is online.
 * When offline mode is enabled (`offline.enabled`), this returns the
 * provided `online` parameter or falls back to `navigator.onLine`.
 * When offline mode is disabled, this always returns `true`.
 *
 * @param online Optional override for the online status. If provided and offline
 *   mode is enabled, this value is returned directly.
 * @returns `true` if the application should behave as online, `false` otherwise.
 *
 * @category Utility
 */
export function isOnline(online?: boolean) {
  return getFrameworkConfig().offline.enabled ? online ?? navigator.onLine : true;
}
