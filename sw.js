// hycore-v7
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  try {
    if (!e.request.url.startsWith(self.location.origin)) return;
  } catch (err) {
    return;
  }
  e.respondWith(
    fetch(e.request, { cache: 'no-store' }).catch(() => fetch(e.request))
  );
});

const scheduledTimers = new Map();

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SCHEDULE_ALARM' && data.logId && data.delayMs > 0) {
    if (scheduledTimers.has(data.logId)) clearTimeout(scheduledTimers.get(data.logId));
    const tid = setTimeout(() => {
      scheduledTimers.delete(data.logId);
      self.registration.showNotification(data.title || 'انتهى وقت الجلسة — HY CORE', {
        body: data.body || 'اضغط لفتح التطبيق وإنهاء الجلسة.',
        icon: './icon-512.png',
        badge: './icon-192.png',
        tag: 'hycore-alarm-' + data.logId,
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [600, 200, 600, 200, 1000],
        actions: [{ action: 'open', title: 'فتح التطبيق' }],
        data: { logId: data.logId }
      });
    }, Math.min(data.delayMs, 2147483647));
    scheduledTimers.set(data.logId, tid);
  }
  if (data.type === 'CANCEL_ALARM' && data.logId) {
    if (scheduledTimers.has(data.logId)) {
      clearTimeout(scheduledTimers.get(data.logId));
      scheduledTimers.delete(data.logId);
    }
  }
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
