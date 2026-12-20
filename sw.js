const CACHE = "lm-attitude-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./css/trainer.css",
  "./js/trainer.js",
  "./img/panel3-ref.jpg",
  "./img/fdai-ref.jpg",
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
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fresh = fetch(event.request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});
