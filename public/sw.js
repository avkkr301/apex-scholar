// Minimal, safe Service Worker for Apex Scholar Arena PWA
// Never caches /api/, /admin, /teacher, /dashboard, or authenticated mutations.
const CACHE_NAME = "apex-scholar-static-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(["/"]).catch(() => null))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/admin") ||
    url.pathname.startsWith("/teacher") ||
    url.pathname.startsWith("/dashboard") ||
    url.pathname.startsWith("/live/") ||
    url.pathname.startsWith("/exam/")
  ) {
    return;
  }

  event.respondWith(
    fetch(req).catch(() => caches.match(req).then((r) => r || caches.match("/")))
  );
});
