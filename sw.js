// Hockey du dimanche : copie de l'app sur l'appareil pour qu'elle s'ouvre même sans réseau (vestiaires, aréna).
// - La page (index.html) : réseau d'abord ; sans réseau, la dernière copie gardée.
// - Icônes, manifeste, polices : copie gardée, mise à jour en arrière-plan.
// - Les données (Google Apps Script) ne passent pas par ici : l'app garde déjà sa propre copie.
const CACHE = "hockey-app-v1";
const CORE = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./apple-touch-icon.png"];
const PAGE = new URL("./index.html", self.registration.scope).href;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if(req.method !== "GET") return;
  const url = new URL(req.url);
  if(/(^|\.)script\.google(usercontent)?\.com$/.test(url.hostname) || url.hostname.endsWith("googleusercontent.com")) return;
  const same = url.origin === self.location.origin;
  const isPage = req.mode === "navigate" || (same && (url.pathname.endsWith("/") || url.pathname.endsWith("/index.html")));
  if(isPage){ e.respondWith(networkFirst(req)); return; }
  if(same || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com"){ e.respondWith(staleWhileRevalidate(req)); }
});

function fetchWithTimeout(req, ms){
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    fetch(req).then(r => { clearTimeout(t); resolve(r); }, err => { clearTimeout(t); reject(err); });
  });
}

async function networkFirst(req){
  const c = await caches.open(CACHE);
  try{
    const res = await fetchWithTimeout(req, 5000);
    if(res && res.ok) c.put(PAGE, res.clone());
    return res;
  }catch(err){
    const hit = (await c.match(PAGE)) || (await c.match(req, {ignoreSearch: true}));
    if(hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(req){
  const c = await caches.open(CACHE);
  const cached = await c.match(req, {ignoreSearch: true});
  const net = fetch(req).then(res => {
    if(res && (res.ok || res.type === "opaque")) c.put(req, res.clone());
    return res;
  }).catch(() => cached);
  return cached || net;
}
