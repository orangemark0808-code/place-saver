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

async function share({ url, withImage }) {
  await page.evaluate(async ({ base, bytes, url, withImage }) => {
    const m = await import(base + 'src/share.mjs');
    const form = new FormData();
    if (url) form.set('url', url);
    if (withImage) form.append('image', new File([new Uint8Array(bytes)], 's.png', { type: 'image/png' }));
    const res = await m.handleShareRequest(new Request(base + 'share-target', { method: 'POST', body: form }), caches, base);
    if (res.status !== 303) throw new Error('共有の受け取りに失敗');
  }, { base, bytes, url, withImage });
  await page.goto(`${base}?share=1`);
  await page.waitForSelector('.card');
  await page.waitForFunction(() => !/読み取っています/.test(document.getElementById('toast').innerText));
}

await share({ withImage: true });                                              // 1軒目：スクショだけ
await share({ withImage: true });                                              // 2軒目：スクショだけ
assert.equal(await page.locator('.card').count(), 2, 'スクショだけを続けて共有しても、別々の場所になる');
await share({ url: 'https://www.instagram.com/p/AAA1/' });                    // 3軒目：URLだけ
await share({ url: 'https://www.instagram.com/p/BBB2/' });                    // 4軒目：別のURL
assert.equal(await page.locator('.card').count(), 4, '別のURLは別の場所になる');
await share({ url: 'https://www.instagram.com/p/BBB2/?igsh=x' });            // 同じ投稿をもう一度
assert.equal(await page.locator('.card').count(), 4, '同じ投稿は二重にならない');
await browser.close(); web.close();
console.log('OK: 続けて共有しても、前の場所に上書きされないことを確認しました。');
