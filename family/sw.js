self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL('/#familia', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const win = wins.find(w => new URL(w.url).pathname === '/');
    if (win) { await win.navigate(url); return win.focus(); }
    return self.clients.openWindow(url);
  })());
});

const cacheName = 'mom2-shell-2026-11-28-v2';
const shell = ['/', '/app.js','/styles.css','/planner.js','/demo-data.js','/hero.jpg','/brand-mark.svg',
  '/fonts/fonts.css','/fonts/inter.woff2','/fonts/sora.woff2','/fonts/plus-jakarta-sans.woff2',
  '/brand/welcome.js','/family/family.css','/family/household.js','/family/voice.js','/family/reminders.js','/family/push-client.js','/manifest.webmanifest','/brand/app-192.png','/brand/app-512.png',
  '/school/ui.js','/school/notices.js','/school/school.css','/extras/family.js','/extras/model.js','/extras/extra.css'];
self.addEventListener('install', event => event.waitUntil((async () => {
  await (await caches.open(cacheName)).addAll(shell);
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('mom2-shell-') && name !== cacheName) await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !shell.includes(url.pathname)) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) await (await caches.open(cacheName)).put(url.pathname, response.clone());
      return response;
    } catch {
      return await caches.match(url.pathname) || Response.error();
    }
  })());
});

self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('Mom²', {
    body: 'Tienes un pendiente. Abre Familia para revisarlo.',
    tag: 'mom2-familia-push',
    icon: '/brand-mark.svg',
  }));
});
