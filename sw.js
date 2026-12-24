// Glow – najpierw sieć, kopia w cache tylko jako zapas offline
const CACHE = 'glow-v2.5.0';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const c = r.clone(); caches.open(CACHE).then((ca) => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match('./'))));
});

// Powiadomienia z serwera: { notification: { title, body, navigate } }. iOS wymaga, żeby każde przyjście coś pokazało.
self.addEventListener('push', (e) => {
  let n = {}; try { n = e.data.json().notification || {}; } catch { /* pusta wiadomość */ }
  e.waitUntil(self.registration.showNotification(n.title || 'Glow', { body: n.body || '', lang: n.lang, icon: 'icon-192.png?v=3', data: { url: n.navigate || './' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (l) => { const c = l.find((x) => x.url.startsWith(self.registration.scope)); if (!c) return self.clients.openWindow(url); try { await c.focus(); } catch { /* okno i tak jest na wierzchu */ } c.postMessage({ open: url }); }));
});
