"use strict";
/* Marea PA sin conexión: red primero para recibir siempre la última versión y, si no hay señal, la copia guardada.
   Sólo gestiona los archivos de la app; los pronósticos los guarda js/store.js en IndexedDB. */
const CACHE = "marea-pa-v5";
const SHELL = ["./","index.html","manifest.webmanifest","css/app.css","css/reel.css","vendor/leaflet/leaflet.css","vendor/leaflet/leaflet.js",
  "vendor/fonts/bricolage-grotesque-latin-wght-normal.woff2","vendor/fonts/inter-tight-latin-wght-normal.woff2","vendor/fonts/jetbrains-mono-latin-wght-normal.woff2",
  "data/land.js","data/tides.js","data/lugares.js","vendor/slackwater/engine.min.js","js/data.js","js/engine.js","js/sources.js","js/fishid.js","js/docs.js","js/rules.js","js/account.js","js/fishid.worker.js","js/icons.js","js/store.js","js/map.js","js/charts.js","js/app.js","icons/icon.svg","icons/icon-192.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("marea-pa-") && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if(e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = e.request.mode === "navigate" ? "./" : e.request;
    const net = fetch(e.request).then(r => { if(r.ok) c.put(key, r.clone()); return r; });
    const slow = new Promise((_, no) => setTimeout(no, 4000));
    try{ return await Promise.race([net, slow]); }
    catch(err){ return (await c.match(key, {ignoreSearch:true})) || net; }
  })());
});
