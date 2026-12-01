import { ServiceWorkerDb } from './storage.js';

/**
 * Deployment freshness detection.
 *
 * The shell is a long-lived SPA: once a module has been evaluated it stays in memory until a full
 * page reload, and hashed asset URLs never change on disk — the server serves new content under the
 * same URL. The only reliable signal that the deployment changed is a new ETag/Last-Modified on a
 * resource the client fetches. This module records the version of every resource served under the
 * SPA scope and, when one changes, notifies all controlled windows so they can offer a reload.
 */

// Only version-track actual deployable assets — skip API calls, HTML navigations handled
// elsewhere, images/fonts and anything outside the SPA scope.
const TRACKED_EXTENSIONS = /\.(?:m?js|css|json|webmanifest|wasm)$/i;
const NOTIFY_THROTTLE_MS = 30_000;

let lastNotifiedAt = 0;

function getSpaScopePath() {
  try {
    return new URL(self.registration.scope).pathname;
  } catch {
    return '/';
  }
}

function isTrackableRequest(request: Request) {
  if (request.method !== 'GET') {
    return false;
  }

  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }

  return url.origin === self.location.origin && url.pathname.startsWith(getSpaScopePath());
}

function getResourceVersion(response: Response) {
  return response.headers.get('etag') ?? response.headers.get('last-modified');
}

async function notifyClients() {
  const now = Date.now();
  if (now - lastNotifiedAt < NOTIFY_THROTTLE_MS) {
    return;
  }
  lastNotifiedAt = now;

  try {
    const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: false });
    for (const client of windowClients) {
      client.postMessage({ type: 'egen:update-available' });
    }
  } catch (e) {
    console.warn('[SW] Failed to notify clients about the new deployment.', e);
  }
}

/**
 * Records the version of a served response and notifies controlled clients when it changed.
 * Never throws and never consumes the response — safe to fire-and-forget from route handlers.
 */
export async function trackResourceVersion(request: Request, response: Response) {
  try {
    // Offline, strategies may answer from the cache with stale versions — nothing new to report.
    if (!self.navigator.onLine || !response.ok || !isTrackableRequest(request) || !TRACKED_EXTENSIONS.test(new URL(request.url).pathname)) {
      return;
    }

    const version = getResourceVersion(response);
    if (!version) {
      return;
    }

    const db = new ServiceWorkerDb();
    const url = request.url;
    const known = await db.resourceVersions.get(url);

    if (known?.version === version) {
      return;
    }

    await db.resourceVersions.put({ url, version });

    // The very first sighting of a resource just records a baseline — only an actual
    // change relative to a previously seen version means a new deployment.
    if (known) {
      await notifyClients();
    }
  } catch (e) {
    console.warn('[SW] Failed to track the resource version.', e);
  }
}
