import type { EgenOfflineCachingStrategy } from '@egen-civitas/esm-offline';
import type { Table } from 'dexie';
import Dexie from 'dexie';

/**
 * Contains information about dynamic route registrations.
 * Dynamic route registrations are routes which should be kept in the cache,
 * but are not by default known by the Service Worker.
 * They are typically registerd by the the window/app at runtime as soon as they are known.
 */
export interface DynamicRouteRegistration {
  /**
   * A regular expression which matches against a URL.
   * If it matches, the URL should be cached using the `strategy`.
   */
  pattern: string;
  /**
   * The caching strategy to be used for caching matching URLs.
   * Due to historical reasons, this value might be missing.
   * In such cases, `network-first` should be assumed (the historical default).
   */
  strategy?: EgenOfflineCachingStrategy;
}

/**
 * Last known version (ETag or Last-Modified) of a resource served under the SPA scope.
 * Used to detect that a new deployment replaced the files a client has already loaded,
 * so the client can be told to reload instead of running stale code.
 */
export interface ResourceVersion {
  /** Full URL of the resource. */
  url: string;
  /** The version identifier reported by the server (ETag, falling back to Last-Modified). */
  version: string;
}

/**
 * Provides access to persistent data used by the Service Worker.
 */
export class ServiceWorkerDb extends Dexie {
  dynamicRouteRegistrations: Table<DynamicRouteRegistration, number>;
  resourceVersions: Table<ResourceVersion, string>;

  constructor() {
    super('ServiceWorker');
    this.version(1).stores({ dynamicRouteRegistrations: '++,&pattern' });
    this.version(2).stores({
      dynamicRouteRegistrations: '++,&pattern',
      resourceVersions: 'url',
    });

    this.dynamicRouteRegistrations = this.table('dynamicRouteRegistrations');
    this.resourceVersions = this.table('resourceVersions');
  }
}
