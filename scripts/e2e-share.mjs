// 友達との共有の動作確認（2人が別の端末で使う想定）。本物の Firebase の代わりに、偽のサーバーで確認する。
//   NODE_PATH=$(npm root -g) node scripts/e2e-share.mjs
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
  page.on('pageerror', e => errors.push(`${user.name}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${user.name}: ${m.text()}`); });
  return { ctx, page };
}
const waitToast = (page, re) => page.waitForFunction(r => new RegExp(r).test(document.getElementById('toast').innerText), re.source);
const share = (page, url) => page.goto(`${base}?url=${encodeURIComponent(url)}`);

const alice = { uid: 'uidAlice', name: 'アリス' };
const bob = { uid: 'uidBob', name: 'ボブ' };

// ---- 1) アリス：ログインして、共有リストを作る（この端末の2件も入れる）
const A = await openAs(alice);
await share(A.page, 'https://www.instagram.com/p/AAA111/');
await share(A.page, 'https://www.instagram.com/p/BBB222/');
await A.page.waitForSelector('.card >> nth=1');
assert.match(await A.page.locator('#storeInfo').innerText(), /この端末に保存中/);
await A.page.locator('#shareBtn').click();
await A.page.waitForSelector('#sheet[open] button:has-text("Googleでログイン")');
await A.page.locator('#sheet button', { hasText: 'Googleでログイン' }).click();
await A.page.waitForSelector('#sheet button:has-text("作る")');
assert.match(await A.page.locator('#sheet').innerText(), /この端末の保存済み2件も/);
await A.page.screenshot({ path: `${out}/share-1-create.png` });
await A.page.fill('#sheet input[maxlength="30"]', '大阪グルメ部');
await A.page.locator('#sheet button', { hasText: /^作る$/ }).click();
await A.page.waitForSelector('#sheet input[readonly]');
const link = await A.page.locator('#sheet input[readonly]').inputValue();
assert.match(link, /\?join=grp\d+$/);
assert.match(await A.page.locator('#sheet').innerText(), /1人：アリス/);
await A.page.screenshot({ path: `${out}/share-2-invite.png` });
await A.page.locator('#sheet .btn', { hasText: '閉じる' }).click();
assert.match(await A.page.locator('#storeInfo').innerText(), /共有中：大阪グルメ部（1人）/);
assert.equal(server.groups.size, 1);
assert.equal([...server.groups.values()][0].places.size, 2, 'この端末の2件が共有に入る');
assert.equal(await A.page.locator('.card').count(), 2);

// ---- 2) ボブ：招待リンクから参加する（ログインが先に必要）
const B = await openAs(bob);
await B.page.goto(link);
await B.page.waitForSelector('#sheet[open]');
assert.equal(new URL(B.page.url()).search, '', '招待コードはURLから消える');
await B.page.waitForSelector('#sheet button:has-text("Googleでログイン")');
assert.match(await B.page.locator('#sheet').innerText(), /招待を受け取りました/);
await B.page.locator('#sheet button', { hasText: 'Googleでログイン' }).click();
await B.page.waitForSelector('#sheet button:has-text("参加する")');
assert.match(await B.page.locator('#sheet input[placeholder^="招待"]').inputValue(), /grp\d+/, '招待コードが入っている');
await B.page.screenshot({ path: `${out}/share-3-join.png` });
await B.page.locator('#sheet button', { hasText: '参加する' }).click();
await B.page.waitForSelector('#sheet input[readonly]');
await B.page.locator('#sheet .btn', { hasText: '閉じる' }).click();
await B.page.waitForFunction(() => document.querySelectorAll('.card').length === 2);
assert.match(await B.page.locator('.card').first().innerText(), /アリスさんが追加/);
assert.match(await B.page.locator('#storeInfo').innerText(), /共有中：大阪グルメ部（2人）/);
await B.page.screenshot({ path: `${out}/share-4-bob-list.png` });

// ---- 3) ピン留めは人ごと。ボブのピンは、アリスの画面には出ない
await B.page.locator('.card').first().locator('.pin').click();
assert.equal(await B.page.locator('.card').first().locator('.pin').getAttribute('aria-pressed'), 'true');
await A.page.waitForTimeout(600);
const alicePins = await A.page.locator('.card .pin[aria-pressed="true"]').count();
assert.equal(alicePins, 0, 'ボブのピン留めはアリスには見えない');

// ---- 4) ボブが足した場所が、アリスの画面に届く
await share(B.page, 'https://www.instagram.com/p/CCC333/');
await B.page.waitForSelector('.card >> nth=2');
await A.page.waitForFunction(() => document.querySelectorAll('.card').length === 3);
assert.match(await A.page.locator('.card').first().innerText(), /ボブさんが追加/);
await A.page.screenshot({ path: `${out}/share-5-alice-synced.png` });

// ---- 5) 同じ投稿を、アリスもボブも共有しても、二重にならない
await share(A.page, 'https://www.instagram.com/p/CCC333/');
await waitToast(A.page, /もう保存/);
assert.equal(await A.page.locator('.card').count(), 3);

// ---- 6) アリスが再読み込みしても、ログインと共有リストが続く
await A.page.goto(base);
await A.page.waitForFunction(() => document.querySelectorAll('.card').length === 3);
assert.match(await A.page.locator('#storeInfo').innerText(), /共有中：大阪グルメ部（2人）/);

// ---- 7) 知らない招待コードでは入れない。入れない人は、共有リストの中身を読めない
const C = await openAs({ uid: 'uidCarol', name: 'キャロル' });
await C.page.goto(`${base}?join=grpNOTEXIST000000000`);
await C.page.locator('#sheet button', { hasText: 'Googleでログイン' }).click();
await C.page.locator('#sheet button', { hasText: '参加する' }).click();
await waitToast(C.page, /見つかりません/);
assert.match(await C.page.locator('#storeInfo').innerText(), /この端末に保存中/);
assert.equal(await C.page.locator('.card').count(), 0);
await C.ctx.close();

// ---- 8) ボブが共有をやめる：コピーはボブの端末に残り、アリスのリストは変わらない
await B.page.locator('#shareBtn').click();
B.page.once('dialog', d => d.accept());
await B.page.locator('#sheet button', { hasText: '共有をやめる' }).click();
await waitToast(B.page, /共有をやめました/);
await B.page.locator('#sheet').evaluate(d => d.close());
assert.match(await B.page.locator('#storeInfo').innerText(), /この端末に保存中/);
assert.equal(await B.page.locator('.card').count(), 3, 'コピーが残る');
assert.equal(await B.page.locator('.card .pin[aria-pressed="true"]').count(), 1, '自分のピン留めも残る');
await A.page.waitForFunction(() => /（1人）/.test(document.getElementById('storeInfo').innerText));
assert.equal(await A.page.locator('.card').count(), 3);

await A.ctx.close(); await B.ctx.close();
await browser.close(); web.close();
if (errors.length) { console.error('コンソールエラー:\n' + errors.join('\n')); process.exit(1); }
console.log('OK: 友達との共有の流れ（作成・招待・参加・同期・ピン留め・脱退）を確認しました。');
