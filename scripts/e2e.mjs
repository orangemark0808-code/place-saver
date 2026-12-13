// 画面の動作確認と撮影。  NODE_PATH=$(npm root -g) node scripts/e2e.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = new URL('..', import.meta.url).pathname;
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (req, res) => {
  const raw = new URL(req.url, 'http://x').pathname;
  const path = raw === '/' ? '/index.html' : raw;
  try {
    const data = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': (types[extname(path)] || 'text/plain') + '; charset=utf-8' });
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/`;
const out = join(root, 'tests/screenshots');
await mkdir(out, { recursive: true });

const browser = await chromium.launch();
const sizes = { android: { width: 412, height: 915 }, 'ipad-portrait': { width: 820, height: 1180 }, 'ipad-landscape': { width: 1180, height: 820 }, pc: { width: 1280, height: 800 } };
const errors = [];

for (const [name, viewport] of Object.entries(sizes)) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });

  // 1) 空の状態
  await page.goto(base);
  await page.screenshot({ path: `${out}/${name}-1-empty.png` });

  // 2) インスタ共有（URLが text に入る形）→ 自動で保存される
  const shareText = encodeURIComponent('渋谷のラーメン https://www.instagram.com/p/AAA111/?igsh=zzz');
  await page.goto(`${base}?title=&text=${shareText}&url=`);
  await page.waitForSelector('.card');
  assert.equal(await page.locator('.card').count(), 1);
  assert.match(await page.locator('.toast').innerText(), /保存しました/);
  assert.equal(new URL(page.url()).search, '', '共有パラメータはURLから消える');
  const card = await page.locator('.card').first().innerText();
  assert.match(card, /渋谷区/);
  assert.match(card, /ラーメン/);

  // 同じ投稿をもう一度共有しても増えない
  await page.goto(`${base}?text=${shareText}`);
  await page.waitForSelector('.card');
  assert.equal(await page.locator('.card').count(), 1);
  assert.match(await page.locator('.toast').innerText(), /もう保存/);

  // 3) 地域もジャンルも分からない共有 → 未整理に入る
  await page.goto(`${base}?url=${encodeURIComponent('https://www.instagram.com/reel/BBB222/')}`);
  await page.waitForSelector('.card >> nth=1');
  assert.equal(await page.locator('.card').count(), 2);
  assert.match(await page.locator('#inbox').innerText(), /未整理 1件/);
  await page.screenshot({ path: `${out}/${name}-2-shared.png` });

  // 4) 「今すぐ整理する」→ 名前・地域・ジャンルを選んで保存
  await page.locator('.toast button').click();
  await page.waitForSelector('#sheet[open]');
  await page.fill('#sheet input[placeholder="店名・場所の名前"]', '古民家カフェ ひだまり');
  await page.locator('#sheet .chip', { hasText: '観光・スポット' }).click();
  await page.locator('#sheet .chip', { hasText: '公園・自然' }).click();
  await page.locator('#sheet select').selectOption('京都府');
  await page.fill('#sheet input[list="cityList"]', '京都市');
  await page.fill('#sheet textarea[placeholder^="一言"]', '春に行く');
  const mapHref = await page.locator('#sheet a.btn', { hasText: 'Googleマップ' }).getAttribute('href');
  assert.match(decodeURIComponent(mapHref), /古民家カフェ ひだまり 京都府京都市/);
  await page.screenshot({ path: `${out}/${name}-3-sheet.png` });
  await page.locator('#sheet .primary').click();
  await page.waitForFunction(() => !document.getElementById('sheet').open);
  assert.equal(await page.locator('#inbox').isHidden(), true, '整理したので未整理の箱は消える');

  // 5) 文章からの自動入力（コメント欄の住所を貼る想定）
  await page.locator('.card', { hasText: '渋谷' }).locator('.card-main').click();
  await page.locator('#sheet summary').click();
  await page.fill('#sheet .detect textarea', '東京都渋谷区道玄坂1-2-3');
  await page.locator('#sheet .detect .btn').click();
  assert.equal(await page.locator('#sheet input[placeholder^="分かれば"]').inputValue(), '東京都渋谷区道玄坂1-2-3');
  await page.locator('#sheet .chip', { hasText: '行った' }).click();
  await page.locator('#sheet .primary').click();
  await page.waitForFunction(() => !document.getElementById('sheet').open);

  // 6) 絞り込み
  await page.locator('.tab', { hasText: '観光' }).click();
  assert.equal(await page.locator('.card').count(), 1);
  await page.locator('.tab', { hasText: 'すべて' }).click();
  await page.selectOption('#fPref', '東京都');
  assert.equal(await page.locator('.card').count(), 1);
  assert.match(await page.locator('.card').innerText(), /行った/);
  await page.selectOption('#fPref', '');
  await page.fill('#q', 'ひだまり');
  assert.equal(await page.locator('.card').count(), 1);
  await page.fill('#q', '');
  await page.screenshot({ path: `${out}/${name}-4-list.png` });

  // 7) 再読み込みしても残る / 横にはみ出さない
  await page.reload();
  assert.equal(await page.locator('.card').count(), 2);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(overflow, false, `${name}: 横にはみ出している`);
  await ctx.close();
}
await browser.close();
server.close();
if (errors.length) { console.error('コンソールエラー:\n' + errors.join('\n')); process.exit(1); }
console.log('OK: 4画面サイズで動作確認済み。撮影先 tests/screenshots/');
