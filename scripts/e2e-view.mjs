// 閲覧専用リンクの動作確認（作る人と、ログインなしで見る友達）。偽のサーバーで確認する。
//   node scripts/e2e-view.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { createFakeServer, fakeBackendInit } from '../tests/fake-backend.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = new URL('..', import.meta.url).pathname;
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const web = http.createServer(async (req, res) => {
  const raw = new URL(req.url, 'http://x').pathname;
  const path = raw === '/' ? '/index.html' : raw;
  try {
    const data = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': (types[extname(path)] || 'text/plain') + '; charset=utf-8' });
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => web.listen(0, r));
const base = `http://localhost:${web.address().port}/`;
const out = join(root, 'tests/screenshots');
await mkdir(out, { recursive: true });

const server = createFakeServer();
const browser = await chromium.launch();
const errors = [];
const viewport = { width: 412, height: 915 };

async function openAs(user) {
  const ctx = await browser.newContext({ viewport });
  await ctx.exposeFunction('__srv', (op, ...args) => {
    try { return server.call(op, ...args); } catch (e) { throw new Error(e.message); }
  });
  await ctx.addInitScript(fakeBackendInit, { user });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${user?.name ?? "友達"}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${user?.name ?? "友達"}: ${m.text()}`); });
  return { ctx, page };
}
const waitToast = (page, re) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('toast').innerText), re.source);
const share = (page, url) => page.goto(`${base}?url=${encodeURIComponent(url)}`);

const alice = { uid: 'uidAlice', name: 'アリス' };
const bob = { uid: 'uidBob', name: 'ボブ' };

// ---- アリス：共有リストを作り、閲覧専用リンクを作る
const A = await openAs(alice);
await share(A.page, 'https://www.instagram.com/p/AAA111/');
await A.page.waitForSelector('.card');
await A.page.locator('#shareBtn').click();
await A.page.locator('#sheet button', { hasText: 'Googleでログイン' }).click();
await A.page.waitForSelector('#sheet button:has-text("作る")');
await A.page.fill('#sheet input[maxlength="30"]', '大阪グルメ部');
await A.page.locator('#sheet button', { hasText: /^作る$/ }).click();
await A.page.waitForSelector('#sheet input[readonly]');
await A.page.locator('#sheet button', { hasText: '閲覧専用リンクを作る' }).click();
await A.page.waitForFunction(() => document.querySelectorAll('#sheet input[readonly]').length === 2);
const viewLink = await A.page.locator('#sheet input[readonly]').nth(1).inputValue();
assert.match(viewLink, /\?view=view\d+$/);
await A.page.screenshot({ path: `${out}/view-1-owner.png` });
await A.page.locator('#sheet .btn', { hasText: '閉じる' }).click();

// ---- 友達：ログインなしで、リンクを開くだけで見られる（見るだけ）
const F = await openAs(null);
await F.page.goto(viewLink);
await F.page.waitForSelector('.card');
assert.equal(await F.page.locator('.card').count(), 1);
assert.match(await F.page.locator('#viewBanner').innerText(), /閲覧専用：大阪グルメ部/);
assert.equal(await F.page.locator('#addBtn').isVisible(), false, '追加ボタンは出ない');
assert.equal(await F.page.locator('#shareBtn').isVisible(), false);
assert.equal(await F.page.locator('#backupBtn').isVisible(), false);
assert.equal(await F.page.locator('.card .pin').count(), 0, 'ピンは出ない');
await F.page.locator('.card-main').first().click();
await F.page.waitForSelector('#sheet[open] .view-detail');
assert.equal(await F.page.locator('#sheet input, #sheet textarea').count(), 0, '編集できる欄は出ない');
await F.page.screenshot({ path: `${out}/view-2-friend-detail.png` });
await F.page.locator('#sheet .btn', { hasText: '閉じる' }).click();
await F.page.screenshot({ path: `${out}/view-3-friend-list.png` });

// ---- アリスが追加・ピン留めすると、友達の画面にも反映される（ピンは見えない）
await share(A.page, 'https://www.instagram.com/p/CCC333/');
await A.page.waitForSelector('.card >> nth=1');
await A.page.locator('.card .pin').first().click();
await F.page.waitForFunction(() => document.querySelectorAll('.card').length === 2);
assert.equal(await F.page.locator('.card .pin').count(), 0);
assert.equal([...server.groups.values()][0].viewToken !== undefined, true);

// ---- リンクを無効にすると、友達は見られなくなる
await A.page.locator('#shareBtn').click();
A.page.once('dialog', d => d.accept());
await A.page.locator('#sheet button', { hasText: 'このリンクを無効にする' }).click();
await A.page.waitForSelector('#sheet button:has-text("閲覧専用リンクを作る")');
await F.page.waitForFunction(() => /無効/.test(document.getElementById('viewBanner').innerText));
assert.equal(await F.page.locator('.card').count(), 0);

assert.deepEqual(errors, [], '画面のエラー');
await browser.close(); web.close();
console.log('OK: 閲覧専用リンク（ログインなしで閲覧・見るだけ・反映・無効化）を確認しました。');
