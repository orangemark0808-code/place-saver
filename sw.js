// 共有メニューに出るための最小のService Worker。ファイルは毎回、最新かどうかを確認する。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === 'GET' && url.origin === self.location.origin) {
    event.respondWith(fetch(request, { cache: 'no-cache' }));
  }
});
