import { setCacheNameDetails } from 'workbox-core';
import { handleMessage } from './message.js';
import { precacheAppShell } from './caching.js';
import { registerAllEgenRoutes } from './routing.js';
import { checkDeploymentVersion } from './version-tracking.js';
import { egenCachePrefix } from './constants.js';

self.__WB_DISABLE_DEV_LOGS = true;

// Probe the deployment version once per service worker start — combined with the throttled
// probe inside the fetch handler, this catches redeployments even on light activity.
void checkDeploymentVersion();

// Initial Workbox setup. Renaming its default cache prefix prevents conflicts with other dev envs on localhost.
setCacheNameDetails({ prefix: egenCachePrefix });

registerAllEgenRoutes();

self.addEventListener('message', handleMessage);

self.addEventListener('install', (e) => {
  self.skipWaiting();

  // The app shell files are special in the sense that they can immediately be cached during SW installation.
  // They also don't change in between builds which makes them safe to cache once only.
  // If they change *during* a build, the SW is updated as well which triggers a re-installation.
  e.waitUntil(precacheAppShell());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});
