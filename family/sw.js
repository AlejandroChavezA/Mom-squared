self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL('/#familia', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    const win = wins.find(w => {
      const address = new URL(w.url);
      return w.frameType !== 'nested' && address.pathname === '/' && address.searchParams.get('expo') !== '1';
    });
    if (win) { await win.navigate(url); return win.focus(); }
    return self.clients.openWindow(url);
  })());
});

const cacheName = 'mom2-shell-2026-11-28-empleo-1';
const shell = ['/', '/app.js','/styles.css','/planner.js','/demo-data.js','/si/schedule.mjs','/hero.jpg','/brand-mark.svg',
  '/fonts/fonts.css','/fonts/inter.woff2','/fonts/plus-jakarta-sans.woff2',
  '/brand/welcome.js','/family/family.css','/family/entry.js','/growth.js','/growth-web.js','/growth.css','/family/household.js','/family/voice.js','/family/reminders.js','/family/push-client.js','/manifest.webmanifest','/brand/app-192.png','/brand/app-512.png',
  '/school/ui.js','/school/notices.js','/school/school.css','/extras/family.js','/extras/model.js','/extras/extra.css',
  '/extras/jobs-search.js','/extras/empleo.html','/extras/empleo.js','/extras/empleo.css',
  '/extras/job-fit.js','/extras/job-fit-ui.js','/extras/daycare-directory.js','/extras/daycares-imss.json'];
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
  // The framed document has a different CSP. Keep the stand-alone shell's cached headers intact.
  if (url.pathname === '/' && url.searchParams.get('expo') === '1') return;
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
