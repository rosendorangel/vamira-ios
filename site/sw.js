// The old travel site at this address installed a service worker that keeps showing its saved page.
// Browsers that still have it fetch this file, which removes that worker and its saved copies, then reloads.
// Keep this file: a missing sw.js leaves those visitors on the old page.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n.startsWith('vamira-')).map((n) => caches.delete(n)));
  await self.registration.unregister();
  const pages = await self.clients.matchAll({ type: 'window' });
  await Promise.all(pages.map((page) => page.navigate(page.url).catch(() => {})));
})()));
