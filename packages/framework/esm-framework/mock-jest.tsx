import { NEVER } from 'rxjs';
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
export const importDynamic = jest.fn();

/* esm-error-handling */
export const createErrorHandler = () => jest.fn().mockReturnValue(NEVER);

export const reportError = jest.fn().mockImplementation((error) => {
  throw error;
});

/* esm-feature-flags */
export const registerFeatureFlags = jest.fn();
export const getFeatureFlag = jest.fn().mockReturnValue(true);
export const subscribeToFeatureFlag = jest.fn((name: string, callback) => callback(true));

/* esm-navigation */
export { interpolateUrl, interpolateString } from '@egen-civitas/esm-navigation';
export const navigate = jest.fn();
export const getHistory = jest.fn(() => ['https://egen.alpha.vercel.com/home']);
export const clearHistory = jest.fn();
export const goBackInHistory = jest.fn();

/* esm-offline */
export const useConnectivity = jest.fn().mockReturnValue(true);
export const subscribeConnectivity = jest.fn();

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
export const getHostInfo = jest.fn(() => null);
export const getPlatform = jest.fn(() => createMockPlatform());

/* esm-extensions */
export const registerNavBehavior = jest.fn(() => () => {});
export const getNavBehavior = jest.fn();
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

/* esm-regions : la vraie implémentation sert aux tests */
export * from '@egen-civitas/esm-regions';

/* esm-utils */
export {
  getDefaultsFromConfigSchema,
} from '@egen-civitas/esm-utils';


export function isVersionSatisfied() {
  return true;
}
