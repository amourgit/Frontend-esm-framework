export type * from './types.js';
export { MatchingConfigError } from './errors.js';
export {
  createMatchingEngine,
  DEFAULT_MATCHING_LIMITS,
  type MatchingEngine,
  type MatchingEngineOptions,
} from './engine.js';
export { matchRule, matchAll, matchAny, matchNone, matchAtLeast, matchExactly } from './builders.js';
export { frameworkPorts, getMatchingStore, type MatchingStoreState } from './ports.js';
export { useMatching, useMatchSnapshot, type UseMatchingOptions } from './hooks.js';
