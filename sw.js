// 디데이 달력 서비스워커 — 파일을 바꾸면 VERSION을 올리세요.
const VERSION = 'dday-v2';
const ASSETS = ['./', './index.html', './app.js', './core.js', './lunar.js', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
importScripts('lunar.js', 'core.js');

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const same = new URL(req.url).origin === location.origin;
  // 내 파일은 네트워크 우선(최신 반영), 오프라인이면 캐시
  if (same) {
    e.respondWith(fetch(req).then(r => {
      if (r.ok) { const c = r.clone(); caches.open(VERSION).then(x => x.put(req.mode === 'navigate' ? './index.html' : req, c)); }
      return r;
    }).catch(() => caches.match(req.mode === 'navigate' ? './index.html' : req, { ignoreSearch: true })));
    return;
  }
  // 글꼴 등 외부 파일은 캐시 우선
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(VERSION).then(x => x.put(req, c)); }
    return r;
  })));
});

// 백그라운드 알림 확인 (안드로이드 크롬에 설치한 앱에서 동작)
const show = d => self.registration.showNotification(d.title, {
  body: d.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: d.key, data: { id: d.id }
});
self.addEventListener('periodicsync', e => {
  if (e.tag === 'dday-check') e.waitUntil(DD.notifyDue(show).catch(() => 0));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    for (const c of cs) { if ('focus' in c) { if (id) c.postMessage({ open: id }); return c.focus(); } }
    return self.clients.openWindow(id ? './#item-' + id : './');
  }));
});
