/* Service worker — cache do site, catálogo e capas para uso offline */

const VERSION = "ojogos-v3";
const SHELL = [
  "./",
  "./index.html",
  "./assets/css/app.css",
  "./assets/js/core.js",
  "./assets/js/home.js",
  "./assets/js/controls-map.js",
  "./assets/img/favicon.ico",
  "./assets/icons/icon-192.png",
  "./data/home.json",
  "./data/categories.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isThumb = (url) => url.pathname.includes("/assets/img/thumbs/");
const isData = (url) => url.pathname.includes("/data/");
const isCdnThumb = (url) => url.hostname.endsWith("gamedistribution.com") || url.hostname.endsWith("gamesgamescdn.com");

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== location.origin && !isCdnThumb(url)) return;

  // Navegação: rede primeiro, cache depois (permite atualizações)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(request, copy));
          return res;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match("./404.html")))
    );
    return;
  }

  // Capas e dados: cache primeiro com revalidação em segundo plano
  if (isThumb(url) || isData(url) || isCdnThumb(url)) {
    event.respondWith(
      caches.match(request).then((hit) => {
        const network = fetch(request)
          .then((res) => {
            if (res.ok) caches.open(VERSION).then((c) => c.put(request, res.clone()));
            return res;
          })
          .catch(() => hit);
        return hit || network;
      })
    );
    return;
  }

  // Estáticos (css, js, fontes): cache primeiro
  if (url.origin === location.origin && /\.(css|js|woff2|svg|png|jpg|webp|ico)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) caches.open(VERSION).then((c) => c.put(request, res.clone()));
            return res;
          })
      )
    );
  }
});
