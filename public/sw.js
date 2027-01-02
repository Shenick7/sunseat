const CACHE = "sunseat-shell-v9";
const SHELL = [
  "/",
  "/index.html",
  "/golden-hour",
  "/golden-hour/",
  "/golden-hour/index.html",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/og.jpg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      await cache.addAll(SHELL);
      // Precache the hashed JS/CSS the shell references, else offline = blank.
      try {
        const html = await (await fetch("/index.html")).text();
        const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
        if (assets.length) await cache.addAll([...new Set(assets)]);
      } catch { /* shell still cached */ }
    }).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    const golden = url.pathname === "/golden-hour" || url.pathname === "/golden-hour/" || url.pathname === "/golden-hour/index.html";
    const shell = golden ? "/golden-hour/index.html" : "/index.html";
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(shell, copy));
          return response;
        })
        .catch(() => caches.match(shell).then((cached) => cached || caches.match("/index.html") || caches.match("/"))),
    );
    return;
  }

  // Network-first so a new deploy or timetable update is never stuck
  // behind a stale cache. Cache is only the offline fallback.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request)),
  );
});
