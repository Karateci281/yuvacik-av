// Uygulama dosyalari: once internet, yoksa onbellek. Harita ve hava buradan gecmez.
const AD = "yuvacik-4";
const DOSYA = ["./", "index.html", "style.css", "data.js", "doluluk.json", "turler.js", "puan.js", "atis.js", "app.js", "defter.js", "icon.svg", "manifest.webmanifest", "lib/leaflet.js", "lib/leaflet.css", "lib/suncalc.js"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(AD).then((c) => c.addAll(DOSYA)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith("yuvacik-") && x !== AD).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(AD).then((c) => c.put(e.request, k))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
