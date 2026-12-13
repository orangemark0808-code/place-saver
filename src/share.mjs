// 共有メニュー（Web Share Target）で届いた内容の受け渡し。
// service worker が共有のPOSTを受け取って一時置き場（Cache）に入れ、画面を開き直す。
// 画面は起動時に一時置き場から取り出して、すぐ空にする（再読み込みで二重に保存されない）。
import { extractUrl } from './core.mjs';

export const SHARE_CACHE = 'place-saver-share-inbox';
export const MAX_IMAGES = 5;

const keys = base => ({
  meta: new URL('__shared__/meta', base).href,
  image: i => new URL(`__shared__/image-${i}`, base).href,
});

async function clear(cache, base) {
  const k = keys(base);
  await cache.delete(k.meta);
  for (let i = 0; i < MAX_IMAGES; i++) await cache.delete(k.image(i));
}

// service worker 側。失敗しても画面は開く。
export async function handleShareRequest(request, caches, base) {
  try {
    const form = await request.formData();
    const cache = await caches.open(SHARE_CACHE);
    await clear(cache, base);
    const text = String(form.get('text') || '');
    const title = String(form.get('title') || '');
    const url = extractUrl(String(form.get('url') || '')) || extractUrl(text) || extractUrl(title) || '';
    const images = form.getAll('image').filter(f => f && typeof f === 'object' && f.size > 0);
    const k = keys(base);
    const kept = images.slice(0, MAX_IMAGES);
    for (const [i, file] of kept.entries()) {
      await cache.put(k.image(i), new Response(file, { headers: { 'Content-Type': file.type || 'application/octet-stream' } }));
    }
    await cache.put(k.meta, new Response(JSON.stringify({
      url, title, text: text.replace(/https?:\/\/\S+/g, '').trim(),
      images: kept.length, dropped: images.length - kept.length,
    }), { headers: { 'Content-Type': 'application/json' } }));
  } catch { /* 受け取れなくても、画面は開く */ }
  return Response.redirect(new URL('./?share=1', base).href, 303);
}

// 画面側。届いた内容を取り出して空にする。なければ null。
export async function takeSharedInbox(caches, base) {
  const cache = await caches.open(SHARE_CACHE);
  const k = keys(base);
  const metaResponse = await cache.match(k.meta);
  if (!metaResponse) return null;
  let meta = {};
  try { meta = await metaResponse.json(); } catch { /* 壊れていたら空として扱う */ }
  const files = [];
  for (let i = 0; i < (meta.images || 0); i++) {
    const r = await cache.match(k.image(i));
    if (!r) continue;
    const blob = await r.blob();
    files.push(new File([blob], `screenshot-${i + 1}`, { type: blob.type }));
  }
  await clear(cache, base);
  return { url: meta.url || '', title: meta.title || '', text: meta.text || '', files, dropped: meta.dropped || 0 };
}
