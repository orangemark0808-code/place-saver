// 共有メニューに出るための Service Worker。共有のPOST（URL・文章・スクショ）を受け取り、画面に渡す。
import { handleShareRequest } from './src/share.mjs';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === 'POST') {
    if (url.pathname !== new URL('share-target', self.registration.scope).pathname) return;
    event.respondWith(handleShareRequest(request, caches, self.registration.scope));
    return;
  }
  // 同じサイトのファイルは毎回「変わっていないか」を確認する（更新直後に新旧が混ざらないように）。
  if (request.method === 'GET' && url.origin === self.location.origin) {
    event.respondWith(fetch(request, { cache: 'no-cache' }));
  }
});
