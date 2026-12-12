// Retired service worker. Lyrical moved from /lyrics/ to /lyrical/ (12 Dec 2026), which registers its own worker.
// A device that still has the old /lyrics/ worker fetches this file on its next update check: it takes over,
// deletes the old app's saved copies (lyrics-shell-*) and unregisters itself, so /lyrics/ is served fresh
// (the forwarding page). It has no fetch handler, so it never serves anything.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lyrics-shell-')).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
