// 古い形式（種類なし・写真だけでトリミングなし）で保存された場所でも、タップで編集画面が開くことを確認する。
import { createRequire } from 'node:module';
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const web = http.createServer(async (q, r) => { const raw = new URL(q.url, 'http://x').pathname; const p = raw === '/' ? '/index.html' : raw; try { const d = await readFile(join(root, p)); r.writeHead(200, { 'content-type': (types[extname(p)] || 'text/plain') + '; charset=utf-8' }); r.end(d); } catch { r.writeHead(404).end(); } });
await new Promise(r => web.listen(0, r));
const legacy = [
  { id: 'a', url: 'https://www.instagram.com/p/a/', type: 'shop', createdAt: '2026-12-01T00:00:00Z' },
  { id: 'b', url: 'https://www.instagram.com/p/b/', name: '店', type: 'shop', genre: 'ラーメン', pref: '大阪府', photo: 'data:image/jpeg;base64,/9j/4AAQ' , createdAt: '2026-12-02T00:00:00Z' },
  { id: 'c', url: 'https://www.instagram.com/p/c/', name: '昔の', createdAt: '2026-12-03T00:00:00Z', pinned: true },
];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true });
await ctx.addInitScript(v => { if (!localStorage.getItem('seeded')) { localStorage.setItem('place-saver:v1', v); localStorage.setItem('seeded', '1'); } }, JSON.stringify(legacy));
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${web.address().port}/`);
await page.waitForSelector('.card');
const n = await page.locator('.card').count();
for (let i = 0; i < n; i++) {
  const c = page.locator('.card').nth(i);
  await c.locator('.card-main').tap();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.getElementById('sheet').open), true, `${i}番目の場所の編集画面が開かない`);
  await page.evaluate(() => document.getElementById('sheet').close());
}
assert.deepEqual(errs, [], '画面のエラー');
console.log('OK: 古い形式のデータでも編集画面が開くことを確認しました。');
await b.close(); web.close();
