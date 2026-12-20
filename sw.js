const PREFIX = "lm-attitude-";
const CACHE = `${PREFIX}v5`;
const ASSETS = [
  "./",
  "./index.html",
  "./css/trainer.css",
  "./js/trainer.js",
  "./js/panels.js",
  "./js/fdai.js",
  "./img/fdai-face.webp",
  "./img/panel3-face.webp",
  "./img/panel3-original.webp",
  "./img/panel1-guide.webp",
  "./img/panel1-monitor.webp",
  "./img/panel1-rate.webp",
  "./img/panel1-rcs.webp",
  "./img/switch-paddle.webp",
  "./img/switch-round.webp",
  "./img/switch-bushing.webp",
  "./img/fdai-panel-ref.jpg",
  "./manifest.webmanifest",
  "./apple-touch-icon.png",
  "./favicon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-1024.png"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(ASSETS.map((asset) => new Request(asset, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys
      .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
      .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => (await cache.match(event.request)) || fetch(event.request))
  );
});
