// Minimal service worker: lets Android install the page as an app (and receive
// Google Maps links via Share). It caches nothing, so updates show immediately.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
