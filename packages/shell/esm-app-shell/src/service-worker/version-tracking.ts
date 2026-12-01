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
// La sonde version.json est le signal fiable : une SPA déjà chargée ne retélécharge pas ses
// modules, donc les ETag ne suffisent pas — il faut interroger activement le serveur.
const VERSION_PROBE_INTERVAL_MS = 30_000;

let lastNotifiedAt = 0;
let lastVersionProbeAt = 0;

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

function getVersionProbeUrl() {
  return new URL('version.json', self.registration.scope).href;
}

/**
 * Probes the deployment version endpoint and notifies clients when it changed.
 * The version is stored in the same Dexie table as resource versions, under the probe URL.
 * Never throws — a missing endpoint (non-serve-prod hosts) simply disables the probe.
 */
export async function checkDeploymentVersion() {
  try {
    const now = Date.now();
    if (now - lastVersionProbeAt < VERSION_PROBE_INTERVAL_MS) {
      return;
    }
    lastVersionProbeAt = now;

    const probeUrl = getVersionProbeUrl();
    const response = await fetch(probeUrl, { cache: 'no-store' });
    if (!response.ok) {
      return;
    }
    const { v: version } = await response.json();
    if (typeof version !== 'string' || !version) {
      return;
    }

    const db = new ServiceWorkerDb();
    const known = await db.resourceVersions.get(probeUrl);
    if (known?.version === version) {
      return;
    }

    await db.resourceVersions.put({ url: probeUrl, version });

    // First probe only records the baseline — same rule as per-resource tracking.
    if (known) {
      await notifyClients();
    }
  } catch (e) {
    console.warn('[SW] Deployment version probe failed.', e);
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
