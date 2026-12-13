import test from 'node:test';
import assert from 'node:assert/strict';
import { handleShareRequest, takeSharedInbox, MAX_IMAGES } from '../src/share.mjs';

const BASE = 'https://example.github.io/place-saver/';

// Cache API の代わり（URLをキーにした入れ物）。
function fakeCaches() {
  const stores = new Map();
  return {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const m = stores.get(name);
      return {
        async put(key, response) { m.set(String(key), response); },
        async match(key) { const r = m.get(String(key)); return r ? r.clone() : undefined; },
        async delete(key) { return m.delete(String(key)); },
        size: () => m.size,
      };
    },
  };
}
const png = name => new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], name, { type: 'image/png' });
const post = form => new Request(BASE + 'share-target', { method: 'POST', body: form });

test('URLと文章が届く（URLが text に入る形も）。画面は ?share=1 に移動', async () => {
  const caches = fakeCaches();
  const form = new FormData();
  form.set('text', '渋谷のラーメン https://www.instagram.com/p/AAA/?igsh=1');
  const res = await handleShareRequest(post(form), caches, BASE);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), BASE + '?share=1');
  const got = await takeSharedInbox(caches, BASE);
  assert.equal(got.url, 'https://www.instagram.com/p/AAA/');
  assert.equal(got.text, '渋谷のラーメン');
  assert.equal(got.files.length, 0);
});

test('スクショが届く。取り出したあとは空になる（再読み込みで二重にならない）', async () => {
  const caches = fakeCaches();
  const form = new FormData();
  form.append('image', png('a.png'));
  form.append('image', png('b.png'));
  await handleShareRequest(post(form), caches, BASE);
  const got = await takeSharedInbox(caches, BASE);
  assert.equal(got.files.length, 2);
  assert.equal(got.files[0].type, 'image/png');
  assert.equal(got.files[0].size, 7);
  assert.equal(await takeSharedInbox(caches, BASE), null);
  const cache = await caches.open('place-saver-share-inbox');
  assert.equal(cache.size(), 0);
});

test('画像は5枚まで。超えた枚数を伝える', async () => {
  const caches = fakeCaches();
  const form = new FormData();
  for (let i = 0; i < MAX_IMAGES + 2; i++) form.append('image', png(`${i}.png`));
  await handleShareRequest(post(form), caches, BASE);
  const got = await takeSharedInbox(caches, BASE);
  assert.equal(got.files.length, MAX_IMAGES);
  assert.equal(got.dropped, 2);
});

test('壊れた共有でも画面は開く。何も届いていなければ null', async () => {
  const caches = fakeCaches();
  const res = await handleShareRequest(new Request(BASE + 'share-target', { method: 'POST', body: 'x', headers: { 'content-type': 'text/plain' } }), caches, BASE);
  assert.equal(res.status, 303);
  assert.equal(await takeSharedInbox(caches, BASE), null);
});

test('あとから届いた共有は、前の未取り出しの内容を置き換える', async () => {
  const caches = fakeCaches();
  const a = new FormData(); a.append('image', png('a.png'));
  await handleShareRequest(post(a), caches, BASE);
  const b = new FormData(); b.set('url', 'https://www.instagram.com/p/ZZZ/');
  await handleShareRequest(post(b), caches, BASE);
  const got = await takeSharedInbox(caches, BASE);
  assert.equal(got.url, 'https://www.instagram.com/p/ZZZ/');
  assert.equal(got.files.length, 0);
});
