// Bump this name whenever you ship changes (not required for updates, but it clears old copies).
const CACHE = "wdip-v10";
const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const SHELL = [
  "./",
  "index.html",
  "firebase-config.js",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  SDK + "firebase-app.js",
  SDK + "firebase-firestore.js"
];
// How long to wait for GitHub before falling back to the copy saved on the phone.
const NETWORK_WAIT_MS = 4000;

self.addEventListener("install", (event) => {
  // cache:"reload" skips the browser's normal cache, so an update gets the newest files.
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((n) => n.startsWith("wdip-") && n !== CACHE).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameSite = url.origin === self.location.origin;
  // Only app files and the Firebase code. Firestore's own traffic is left alone.
  if (!sameSite && url.hostname !== "www.gstatic.com") return;

  // Every page load uses the same saved copy of the app, whatever the address looks like.
  const key = req.mode === "navigate" ? "index.html" : req;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(key, { ignoreVary: true });

      // The Firebase code never changes for a given version number, so the saved copy is always fine.
      if (!sameSite && cached) return cached;

      // App files: get the newest copy from GitHub when online, so every open shows the latest version.
      const network = fetch(req, { cache: "no-cache" }).then(async (res) => {
        if (res.ok && res.type !== "opaque") await cache.put(key, res.clone());
        return res;
      });
      if (!cached) return network;

      // Offline or a very slow connection: use the copy saved on the phone.
      const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_WAIT_MS));
      event.waitUntil(network.catch(() => {}));
      const fresh = network.then((res) => (res.ok ? res : cached), () => cached);
      return Promise.race([fresh, timeout]);
    })
  );
});
