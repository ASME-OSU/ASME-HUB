const SHELL_CACHE = "asme-hub-shell-v204";
const SHELL_ASSETS = [
  "./assets/css/dark-readability.css?v=20261224audit",
  "./assets/css/transition.css?v=20261224rehearse",
  "./",
  "./index.html",
  "./manifest.webmanifest?v=20260919b",
  "./assets/hub-mark.svg?v=20260801b",
  "./assets/css/styles.css?v=20261224audit",
  "./assets/css/meeting.css?v=20261213tile",
  "./assets/fonts/dm-serif-display-latin.woff2",
  "./assets/fonts/inter-latin.woff2",
  "./assets/icons/select-chevron.svg",
  "./assets/icons/select-chevron-light.svg",
  "./assets/js/config.js?v=20261224audit",
  "./assets/js/shared-resources.js?v=20261224audit",
  "./assets/js/settings-readback.js?v=20261002a",
  "./assets/js/social-health.js?v=20261205windows",
  "./assets/js/website-stats.js?v=20261224audit",
  "./assets/js/app.js?v=20261224rehearse",
  "./assets/js/transition.js?v=20261224rehearse",
  "./assets/js/annual-setup-api.js?v=20261224rehearse",
  "./assets/js/annual-readiness.js?v=20261202a1",
  "./assets/js/annual-controls-bridge.js?v=20261204b",
  "./assets/js/annual-link-draft.js?v=20261224rehearse",
  "./assets/js/annual-settings-input.js?v=20261224rehearse",
  "./assets/js/transition-steps.js?v=20261224rehearse",
  "./assets/js/transition-state.js?v=20261224rehearse",
  "./assets/js/pwa.js?v=20261027a",
  "./assets/js/transition-backups.js?v=20261201p2a",
  "./assets/icons/icon-192.png?v=20260919b",
  "./assets/icons/icon-512.png?v=20260919b",
  "./assets/icons/icon-maskable-512.png?v=20260919b",
  "./assets/icons/apple-touch-icon.png?v=20260919b"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("asme-hub-shell-") && key !== SHELL_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => response)
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  const staticDestinations = new Set(["style", "script", "image", "font", "manifest"]);
  if (!staticDestinations.has(request.destination)) return;

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(request).then((response) => {
        if (!response || response.status !== 200 || response.type !== "basic") {
          return response;
        }

        const copy = response.clone();
        caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
        return response;
      });
    })
  );
});
