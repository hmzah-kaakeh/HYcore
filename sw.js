// hycore-v14 (Mandatory Core Asset Install + Scoped Cache Cleanup + Logged Secondary Failures)
const CACHE_PREFIX = 'hycore-shell-';
const CACHE_NAME = 'hycore-shell-v14-18';
const CORE_ASSETS = ['./index.html'];
const SECONDARY_ASSETS = [
  './',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-light-192.png',
  './icon-light-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // CORE assets are MANDATORY: if index.html fails, install MUST fail loudly!
      for (const url of CORE_ASSETS) {
        const resp = await fetch(url, { cache: 'no-cache' });
        if (!resp || !resp.ok) {
          throw new Error('HY CORE sw.js install failed: core asset unavailable -> ' + url);
        }
        await cache.put(url, resp);
      }
      // SECONDARY assets are best-effort, but failures are explicitly logged (never silently hidden).
      const results = await Promise.allSettled(
        SECONDARY_ASSETS.map(async (url) => {
          const resp = await fetch(url, { cache: 'no-cache' });
          if (!resp || !resp.ok) {
            throw new Error('HTTP ' + (resp ? resp.status : 'NO_RESPONSE') + ' for ' + url);
          }
          await cache.put(url, resp);
        })
      );
      results.forEach((r, idx) => {
        if (r.status === 'rejected') {
          console.warn('[HY CORE SW] Secondary asset cache failed:', SECONDARY_ASSETS[idx], r.reason);
        }
      });
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  // Best-effort in-memory timer ONLY while the Service Worker stays alive.
  // NOT guaranteed if the operating system terminates the app or browser.
  // Reliable alarms use the Native Android Clock Intent / ICS calendar alarm.
  if (data.type === 'SCHEDULE_ALARM' && data.logId && data.delayMs > 0) {
    if (!self._timers) self._timers = new Map();
    if (self._timers.has(data.logId)) clearTimeout(self._timers.get(data.logId));
    const tid = setTimeout(() => {
      self._timers.delete(data.logId);
      self.registration.showNotification(data.title || 'انتهى وقت الجلسة — HY CORE', {
        body: data.body || 'اضغط لفتح التطبيق وإنهاء الجلسة.',
        icon: './icon-512.png',
        badge: './icon-192.png',
        tag: 'hycore-alarm-' + data.logId,
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [600, 200, 600, 200, 1000],
        data: { logId: data.logId }
      });
    }, Math.min(data.delayMs, 2147483647));
    self._timers.set(data.logId, tid);
  }
  if (data.type === 'CANCEL_ALARM' && data.logId && self._timers && self._timers.has(data.logId)) {
    clearTimeout(self._timers.get(data.logId));
    self._timers.delete(data.logId);
  }
});

self.addEventListener('fetch', (e) => {
  try {
    const reqUrl = new URL(e.request.url);
    if (reqUrl.origin !== self.location.origin) return;
  } catch (err) {
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: 'no-store' })
      .then((resp) => {
        if (resp && resp.ok && e.request.method === 'GET') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone)).catch((err) => {
            console.warn('[HY CORE SW] Cache put failed:', e.request.url, err);
          });
        }
        return resp;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ('focus' in c) return c.focus();
      }
      if (clients.openWindow) return clients.openWindow('./index.html');
    })
  );
});