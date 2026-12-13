// 続けて別のお店を共有しても、前の場所に上書きされず、別々の場所として保存されることを確認する。
import { createRequire } from 'node:module';
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
const bytes = [...readFileSync(new URL('../icon-192.png', import.meta.url))];
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const web = http.createServer(async (q, r) => { const raw = new URL(q.url, 'http://x').pathname; const p = raw === '/' ? '/index.html' : raw; try { const d = await readFile(join(root, p)); r.writeHead(200, { 'content-type': (types[extname(p)] || 'text/plain') + '; charset=utf-8' }); r.end(d); } catch { r.writeHead(404).end(); } });
await new Promise(r => web.listen(0, r));
const base = `http://localhost:${web.address().port}/`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
let n = 0;
await page.addInitScript(() => { globalThis.__placeSaverOcr = { async recognize() { return '一軒目のお店 大阪府大阪市北区'; } }; });
await page.goto(base);

async function share({ url, withImage, choose, cover = 'yes' }) {
  await page.evaluate(async ({ base, bytes, url, withImage }) => {
    const m = await import(base + 'src/share.mjs');
    const form = new FormData();
    if (url) form.set('url', url);
    if (withImage) form.append('image', new File([new Uint8Array(bytes)], 's.png', { type: 'image/png' }));
    const res = await m.handleShareRequest(new Request(base + 'share-target', { method: 'POST', body: form }), caches, base);
    if (res.status !== 303) throw new Error('共有の受け取りに失敗');
  }, { base, bytes, url, withImage });
  await page.goto(`${base}?share=1`);
  if (choose) { // 続けて共有したときは、足すか新しくするかを聞かれる
    await page.waitForSelector('#sheet[open] .primary');
    await page.locator('#sheet button', { hasText: choose === 'new' ? '新しい場所として保存' : '前の場所に足す' }).click();
  } else if (!withImage) {
    assert.equal(await page.locator('#sheet[open]').count(), 0, '聞かれないはずの共有で、選ぶ画面が出た');
  }
  if (withImage && cover) { // 写真のない場所に画像を共有すると、カバー画像にするか聞かれる
    await page.waitForSelector('#sheet[open] .choose-prev');
    await page.locator('#sheet button', { hasText: cover === 'yes' ? 'カバー画像にする' : '文字の読み取りだけ' }).click();
  }
  await page.waitForSelector('.card');
  await page.waitForFunction(() => !/読み取っています/.test(document.getElementById('toast').innerText));
}
const count = () => page.locator('.card').count();

await share({ withImage: true, cover: 'no' });                     // 1軒目：スクショ（カバーにしない）
await share({ withImage: true, choose: 'new' });                   // 続けて：別のお店 → 新しい場所
assert.equal(await count(), 2, '「新しい場所」を選ぶと、別々になる');
assert.equal(await page.locator('.card img.thumb').count(), 1, '「読み取りだけ」を選んだ場所には、カバー画像が付かない');
await share({ url: 'https://www.instagram.com/p/AAA1/', choose: 'add' }); // 同じお店のURL → 足す
assert.equal(await count(), 2, '「足す」を選ぶと、前の場所にまとまる');
assert.equal(await page.locator('.card a', { hasText: 'Instagram' }).count(), 1, '足したURLが前の場所に付く');
await share({ url: 'https://www.instagram.com/p/BBB2/' });         // URLどうしが別の投稿 → 聞かずに新しい場所
assert.equal(await count(), 3, '別の投稿のURLは、聞かずに新しい場所になる');
await share({ withImage: true, choose: 'add' });                   // カバー画像を同じお店に足す
assert.equal(await count(), 3);
await share({ url: 'https://www.instagram.com/p/BBB2/?igsh=x' });  // 同じ投稿をもう一度 → 二重にならない
assert.equal(await count(), 3, '同じ投稿は二重にならない');
await browser.close(); web.close();
console.log('OK: 続けて共有したとき、足す・新しくするを選べて、上書きされないことを確認しました。');
