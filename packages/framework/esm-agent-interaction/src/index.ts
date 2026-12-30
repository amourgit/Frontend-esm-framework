export { createPerception } from './perception/perception.js';
export type { DescribeParams, Perception, PerceptionOptions } from './perception/perception.js';
export type { RefResolution } from './perception/snapshot-store.js';
export { createTargetResolver } from './targets/resolver.js';
export type {
  TargetCandidate,
  TargetFailure,
  ResolveOptions,
  TargetFound,
  TargetResolver,
  TargetResolverOptions,
  TargetResult,
  TargetVia,
} from './targets/resolver.js';
export type { Actionability, Covering, NotInteractableReason } from './targets/actionability.js';
export { createActuators, isEngineEvent } from './actuators/index.js';
export type * from './actuators/index.js';
export { evaluateObservation } from './observation/evaluate.js';
export type { ObservationDeps, ObservationOutcome } from './observation/evaluate.js';
export { createObserver, interruptionResult, lockInput } from './observer/index.js';
export type * from './observer/index.js';
export { createLocalGuard } from './guard/local-guard.js';
export type { LocalGuard, LocalGuardOptions } from './guard/local-guard.js';
