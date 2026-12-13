import { NEVER } from 'rxjs';
import { vi } from 'vitest';
import type {} from '@egen-civitas/esm-globals';
import * as utils from '@egen-civitas/esm-utils/mock';
import { createMockHost, createMockPlatform } from '@egen-civitas/esm-platform/testing';

window.i18next = { ...window.i18next, language: 'en' };

export * from '@egen-civitas/esm-api/mock';
export * from '@egen-civitas/esm-data-api/mock';
export * from '@egen-civitas/esm-config/mock';
export * from '@egen-civitas/esm-context';
export * from '@egen-civitas/esm-expression-evaluator';
export * from '@egen-civitas/esm-extensions/mock';
export * from '@egen-civitas/esm-react-utils/mock';
export * from '@egen-civitas/esm-state/mock';
export * from '@egen-civitas/esm-translations/mock';

export {
  parseDate,
  formatDate,
  formatDatetime,
  formatTime,
  isEgenDateToday,
  matchLocale,
} from '@egen-civitas/esm-utils';

/* esm-globals */

export function setupPaths(config: any) {
  window.egenBase = config.apiUrl;
  window.spaBase = config.spaPath;
  window.spaEnv = config.env || 'production';
  window.spaVersion = process.env.BUILD_VERSION ?? 'local';
  window.getEgenSpaBase = () => `${window.spaBase}/`;
}

/* esm-dynamic-loading */
export const importDynamic = vi.fn();

/* esm-error-handling */
export const createErrorHandler = () => vi.fn().mockReturnValue(NEVER);

export const reportError = vi.fn().mockImplementation((error) => {
  throw error;
});

/* esm-feature-flags */
export const registerFeatureFlags = vi.fn();
export const getFeatureFlag = vi.fn().mockReturnValue(true);
export const subscribeToFeatureFlag = vi.fn((name: string, callback) => callback(true));

/* esm-navigation */
export { interpolateUrl, interpolateString } from '@egen-civitas/esm-navigation';
export const navigate = vi.fn();
export const getHistory = vi.fn(() => ['https://egen.alpha.vercel.com/home']);
export const clearHistory = vi.fn();
export const goBackInHistory = vi.fn();

/* esm-offline */
export const useConnectivity = vi.fn().mockReturnValue(true);
export const subscribeConnectivity = vi.fn();

/* esm-platform : un Platform de test sans Host. Les erreurs et la détection restent les vraies implémentations ;
 * `getPlatform` retourne un Platform dont aucune capacité n'est fournie (comme en production sans adaptateur).
 * Pour simuler une capacité : `getPlatform.mockReturnValue(createMockPlatform({ capabilities: { … } }))`. */
export {
  PlatformError,
  isPlatformError,
  unavailable,
  getPlatformEnvironment,
  isNativePlatform,
  hasHostBridge,
  getHostBridge,
  createBridgeClient,
} from '@egen-civitas/esm-platform';
export { createMockPlatform, createMockHost };
/* Handshake avec le Host : jamais effectué dans un test unitaire ; `createMockHost()` simule `window.egenHostBridge`. */
export const getHostInfo = vi.fn(() => null);
export const getPlatform = vi.fn(() => createMockPlatform());

/* esm-extensions */
export const registerNavBehavior = vi.fn(() => () => {});
export const getNavBehavior = vi.fn();
// Constantes et validateurs purs : on garde les vraies implémentations (aucune raison de les simuler).
export {
  TOPBAR_NAV_SLOT,
  TOPBAR_SLOT,
  isNavEntryMeta,
  registerVisibilityPolicy,
  invalidateVisibility,
  subscribeVisibility,
  isContributionVisible,
  explainVisibility,
} from '@egen-civitas/esm-extensions';

/* esm-dimensions : logique pure, la vraie implémentation sert aux tests */
export * from '@egen-civitas/esm-dimensions';

/* esm-matching : logique pure, la vraie implémentation sert aux tests */
export * from '@egen-civitas/esm-matching';

/* esm-regions : logique et rendu sans dépendance au shell, la vraie implémentation sert aux tests */
export * from '@egen-civitas/esm-regions';

/* esm-utils */
export {
  getDefaultsFromConfigSchema,
} from '@egen-civitas/esm-utils';


export function isVersionSatisfied() {
  return true;
}
