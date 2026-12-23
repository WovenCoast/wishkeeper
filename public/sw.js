// Keeps the site usable offline. Wishes live in IndexedDB; this only caches pages, code and icons.
const CACHE = "wishkeeper-v1";
const ICONS = "wishkeeper-icons-v2";
const PAGES = ["/", "/characters", "/history", "/banners", "/profile", "/settings", "/add", "/sync"];
const ICON_HOSTS = ["gi.yatta.moe", "enka.network"];

async function cachePage(cache, path) {
  const res = await fetch(path);
  if (!res.ok) return;
  const html = await res.clone().text();
  await cache.put(path, res);
  // Pages reference hashed assets that haven't been requested yet.
  const assets = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g));
  await Promise.allSettled([...assets].map(async (url) => (await cache.match(url)) || cache.add(url)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(PAGES.map((path) => cachePage(cache, path))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ICONS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}

async function pageFromNetwork(request, path) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(path, res.clone());
    return res;
  } catch (error) {
    const hit = (await cache.match(path)) || (await cache.match("/"));
    if (hit) return hit;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === location.origin) {
    // Sign-in links and Google's reply are pages too, but must always reach the server.
    if (url.pathname.startsWith("/api/")) return;
    if (url.pathname.startsWith("/_next/static/")) event.respondWith(cacheFirst(request, CACHE));
    else if (url.pathname === "/_next/image") event.respondWith(cacheFirst(request, ICONS));
    else if (request.mode === "navigate") event.respondWith(pageFromNetwork(request, url.pathname));
  } else if (request.destination === "image" && ICON_HOSTS.includes(url.hostname)) {
    // Asking with CORS keeps the reply readable. Opaque ones can't be drawn to a canvas, and
    // browsers count each as several megabytes of storage.
    event.respondWith(cacheFirst(new Request(request.url, { mode: "cors", credentials: "omit" }), ICONS));
  }
});
