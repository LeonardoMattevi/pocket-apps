// Service worker for the start menu only. Each app has its own. Bump VERSION on every release.
const VERSION = "v1";
const PREFIX = "pocket-menu-";
const CACHE = PREFIX + VERSION;
const TIMEOUT_MS = 3000;
const FILES = [
  "./", "./index.html", "./manifest.webmanifest", "./apps.json",
  "./assets/menu.js", "./assets/style.css", "./icons/icon-192.png", "./icons/icon-512.png"
];
const APPS_URL = new URL("apps/", self.registration.scope).href;

async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES);
  const apps = await (await cache.match("./apps.json")).json();
  await cache.addAll(apps.map((app) => app.icon));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, with the cache as fallback (see apps/gym-tracker/sw.js).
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
  const { method, url } = event.request;
  if (method !== "GET") return;
  // The files of the apps belong to their own service workers. The menu needs only their icons.
  if (url.startsWith(APPS_URL) && !url.includes("/icons/")) return;
  const network = fromNetwork(event.request);
  event.waitUntil(network.catch(() => {}));
  event.respondWith(respond(event.request, network));
});
