// Service worker for gym-tracker. Bump VERSION on every release so users get the new files.
const VERSION = "v9";
const PREFIX = "gym-tracker-";
const CACHE = PREFIX + VERSION;
const TIMEOUT_MS = 3000;
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  // Delete only this app's old caches: other apps on the same origin have their own.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first. The cache answers when the network fails or takes longer than TIMEOUT_MS;
// a slow answer still updates the cache for the next time.
async function fromNetwork(request) {
  const res = await fetch(request);
  if (res.ok) {
    const copy = res.clone();
    const cache = await caches.open(CACHE);
    await cache.put(request, copy);
  }
  return res;
}

async function respond(request, network) {
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS));
  try {
    return await Promise.race([network, timeout]);
  } catch (_) {
    const cache = await caches.open(CACHE);
    // Nothing in the cache: keep waiting for the network.
    return (await cache.match(request, { ignoreSearch: true })) || network;
  }
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const network = fromNetwork(event.request);
  event.waitUntil(network.catch(() => {}));
  event.respondWith(respond(event.request, network));
});
