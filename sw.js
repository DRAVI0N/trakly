"use strict";
/* App shell cache. index.html and firebase-config.js are NETWORK-FIRST so
   a new deploy/config is never stuck behind a stale cache; only static
   icons are cache-first; manifest is network-first so icon updates reach installed apps. Sales data is in Firestore, never cached. */
const CACHE = "chakz-tracker-shell-v5";
const SHELL = ["./manifest.json", "./icon.svg", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isNetworkFirst(url) {
  const path = new URL(url).pathname;
  return path.endsWith("/") || path.endsWith("/index.html") ||
    path.endsWith("/firebase-config.js") || path.endsWith("/manifest.json");
}

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  if (isNetworkFirst(event.request.url)) {
    event.respondWith(
      fetch(event.request)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }
  // Cache-first only for static shell assets (icons).
  event.respondWith(
    caches.match(event.request).then(hit => hit || fetch(event.request))
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(
    (event.notification.data && event.notification.data.url) || "./?section=reports",
    self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then(clients => {
        for (const client of clients) {
          if ("navigate" in client) {
            return client.navigate(target).then(c => c && c.focus());
          }
          if ("focus" in client) return client.focus();
        }
        return self.clients.openWindow(target);
      })
  );
});
