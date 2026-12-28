/* Service worker: busca sempre a versão mais nova na internet e
   usa a cópia guardada só quando estiver sem conexão. */
const CACHE = "financas-v6";
const BASE = ["./", "./index.html", "./app.js", "./theme.js", "./config.js", "./manifest.webmanifest",
  "./lib/supabase.js", "./lib/chart.umd.min.js", "./icons/icon-192.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== self.location.origin) return; // Supabase e bibliotecas vão direto à rede
  e.respondWith(
    fetch(req).then(resp => {
      if (resp.ok) { const copia = resp.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
      return resp;
    }).catch(() => caches.match(req).then(m => m || caches.match("./index.html")))
  );
});
