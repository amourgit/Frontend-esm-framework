export { connect, type ConnectOptions, type DiagnosticEvent } from './connect.js';
export { EgenApp, type Diagnosis, type EgenMode } from './app.js';
export { EgenError, isEgenError, type EgenErrorCode } from './errors.js';
export { createStandaloneRuntime, STANDALONE_CAPABILITIES, type StandaloneOptions } from './standalone.js';
export { SDK_VERSION } from './version.js';
// Compatibilité : les apps existantes gardent `connectToEgen` / `EgenClient` (dépréciation : voir roadmap §4).
export { connectToEgen, EgenClient } from '@egen-civitas/esm-embed-client';
export type { ExtensionInfo, NotificationHandle, NotificationInput, TypedTopic, Unsubscribe } from '@egen-civitas/esm-embed-client';
export type { EgenEvent, EnvironmentInfo, NavigateOptions, NavigationResult, NotificationCloseReason, PublishOptions, RouteInfo, LifecycleState, CapabilityId, CapabilityDenied, CapabilityGranted } from '@egen-civitas/esm-embed-protocol';
