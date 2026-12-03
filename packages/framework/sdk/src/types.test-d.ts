/**
 * TESTS DE TYPES (A4) : compilés par `tsc -p tsconfig.types.json` (script `typescript`), jamais exécutés. Ils figent ce que
 * l'API publique PROMET aux développeurs d'apps : un changement de type involontaire casse la CI avant de casser une app.
 */
import { expectTypeOf } from 'vitest';
import { EgenError, connect, isEgenError } from './index.js';
import type { ConnectOptions, DiagnosticEvent, EgenApp, EgenEvent, EgenMode, LifecycleState, NavigationResult, NotificationCloseReason, NotificationHandle, TypedTopic, Unsubscribe } from './index.js';

declare const app: EgenApp;

// connect() et l'application
expectTypeOf(connect).parameter(0).toEqualTypeOf<ConnectOptions>();
expectTypeOf(connect).returns.resolves.toEqualTypeOf<EgenApp>();
expectTypeOf(app.mode).toEqualTypeOf<EgenMode>();
expectTypeOf<EgenMode>().toEqualTypeOf<'embedded' | 'standalone'>();
expectTypeOf(app.state).toEqualTypeOf<LifecycleState>();
expectTypeOf(app.connected).toEqualTypeOf<boolean>();
expectTypeOf(app.diagnose().recentErrors).toBeArray();

// Options : les capacités sont un ensemble FERMÉ
expectTypeOf<ConnectOptions['required']>().toEqualTypeOf<Array<'tenant' | 'locale' | 'navigation' | 'events' | 'notifications' | 'dialogs' | 'flags' | 'config' | 'telemetry' | 'lifecycle' | 'extensions'> | undefined>();
// @ts-expect-error une capacité inconnue est refusée à la compilation
const bad: ConnectOptions = { moduleName: 'x', required: ['session'] };
void bad;
// @ts-expect-error moduleName est obligatoire
const missing: ConnectOptions = { mode: 'standalone' };
void missing;
expectTypeOf<DiagnosticEvent>().toMatchTypeOf<{ type: 'state' | 'error' }>();

// Navigation : l'union de résultats se discrimine
expectTypeOf(app.navigation.navigate).returns.resolves.toEqualTypeOf<NavigationResult>();
declare const r: NavigationResult;
if (r.status === 'blocked') {
  expectTypeOf(r.reason).toEqualTypeOf<'dirty-declined' | 'forbidden-by-shell'>();
} else {
  expectTypeOf(r.path).toBeString();
}
expectTypeOf(app.navigation.link).returns.toBeString();

// Événements : `define` infère la charge utile depuis le garde de type
const isDoc = (p: unknown): p is { id: number } => typeof p === 'object' && p !== null && typeof (p as { id?: unknown }).id === 'number';
const topic = app.events.define('app.demo.doc', { version: 1, validate: isDoc });
expectTypeOf(topic).toEqualTypeOf<TypedTopic<{ id: number }>>();
expectTypeOf(topic.publish).parameter(0).toEqualTypeOf<{ id: number }>();
// @ts-expect-error une charge utile du mauvais type est refusée à la compilation
void topic.publish({ id: 'x' });
void topic.on((e) => expectTypeOf(e).toEqualTypeOf<EgenEvent<{ id: number }>>());
expectTypeOf(app.events.on).returns.resolves.toEqualTypeOf<Unsubscribe>();
expectTypeOf(app.events.request<number>).returns.resolves.toBeNumber();

// Notifications : la poignée ne rejette jamais `closed`
expectTypeOf(app.notifications.show).returns.resolves.toEqualTypeOf<NotificationHandle>();
expectTypeOf<NotificationHandle['closed']>().toEqualTypeOf<Promise<NotificationCloseReason>>();
expectTypeOf<NotificationCloseReason>().toEqualTypeOf<'user' | 'timeout' | 'api' | 'deduplicated'>();

// Cycle de vie, configuration, télémétrie
expectTypeOf(app.lifecycle.onBeforeLeave).returns.toEqualTypeOf<Unsubscribe>();
expectTypeOf(app.config.getValue<number>).returns.resolves.toBeNumber();
expectTypeOf(app.config.environment).returns.resolves.toEqualTypeOf<{ name: 'production' | 'staging' | 'development'; appBaseUrl: string }>();
expectTypeOf(app.telemetry.trace<string>).returns.resolves.toBeString();
expectTypeOf(app.locale.format.number).returns.toBeString();

// Erreurs : `EgenError` est la classe du protocole, `isEgenError` rétrécit
declare const e: unknown;
if (isEgenError(e, 'TIMEOUT')) expectTypeOf(e).toMatchTypeOf<EgenError>();
expectTypeOf(EgenError).instance.toHaveProperty('code');
