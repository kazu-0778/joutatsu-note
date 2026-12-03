/* 初心者モード専用。オフラインでも開けるようにキャッシュする。
 * ページ（HTML・JS）は通信できるときは常に最新を取り、取れないときだけキャッシュを使う。
 * 今のアプリの sw.js と同じ方針。
 */
const CACHE = "joutatsu-note-beginner-v5";
const SHELL = ["./", "index.html", "logic.js", "presets.js", "manifest.webmanifest", "../icons/icon-192.png", "../icons/icon-512.png"];
const EXTRA = ["https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(SHELL);
    // 外部のJSZipは取れなくても全体の導入は止めない
    await Promise.all(EXTRA.map((u) => c.add(u).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k.startsWith("joutatsu-note-beginner-")).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (/googleapis\.com$|accounts\.google\.com$|gstatic\.com$/.test(url.hostname) && !url.hostname.startsWith("fonts")) return;
  if (req.mode === "navigate" || (url.origin === location.origin && /\.(js|webmanifest)$/.test(url.pathname))) {
    e.respondWith(fetch(url.href, { cache: "no-cache", credentials: "same-origin" }).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; }).catch(() => caches.match(req).then((r) => r || caches.match("index.html"))));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
    if (r.ok && (url.origin === location.origin || /cdnjs\.cloudflare\.com/.test(url.hostname))) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  })));
});
