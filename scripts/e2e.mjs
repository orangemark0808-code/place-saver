// 画面の動作確認と撮影。  NODE_PATH=$(npm root -g) node scripts/e2e.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const photoBytes = [...readFileSync(new URL('../icon-512.png', import.meta.url))];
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
  await page.addInitScript(() => {
    globalThis.__placeSaverOcr = { async recognize() { return '店 名 : 麺 屋 む さ し\n東 京 都 渋 谷 区 道 玄 坂 1 - 2 - 3\n人気のラーメン'; } };
  });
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
  const fresh = await page.locator('.card').first().innerText();
  assert.match(fresh, /大阪府/, '地域が分からない共有は、標準の大阪府になる');
  assert.doesNotMatch(fresh, /地域未入力/);
  assert.match(fresh, /ジャンル未入力/);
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
  await page.locator('#sheet .detect .btn', { hasText: '文章から' }).click();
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

  // 6b) スクショを共有メニューから共有（POST）→ 自動で文字を読み取って入れる
  await page.evaluate(async ({ base, bytes }) => {
    const m = await import(base + 'src/share.mjs');
    const form = new FormData();
    form.set('url', 'https://www.instagram.com/p/SHOT333/?igsh=q');
    form.append('image', new File([new Uint8Array(bytes)], 's.png', { type: 'image/png' }));
    const res = await m.handleShareRequest(new Request(base + 'share-target', { method: 'POST', body: form }), caches, base);
    if (res.status !== 303) throw new Error('共有の受け取りに失敗');
  }, { base, bytes: photoBytes });
  await page.goto(`${base}?share=1`);
  await page.waitForFunction(() => /読み取りました/.test(document.getElementById('toast').innerText));
  assert.equal(new URL(page.url()).search, '');
  assert.equal(await page.locator('.card').count(), 3);
  const shot = page.locator('.card', { hasText: '麺屋むさし' });
  assert.match(await shot.innerText(), /東京都 渋谷区/);
  assert.match(await shot.innerText(), /ラーメン/);
  // 共有したスクショから、一覧に出す小さな写真ができる
  assert.match(await shot.locator('img.thumb').getAttribute('src'), /^data:image\/jpeg;base64,/);
  // 絵文字（アイコン）は使わない
  const bodyText = await page.locator('body').innerText();
  assert.doesNotMatch(bodyText, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, '画面に絵文字が残っている');
  await page.screenshot({ path: `${out}/${name}-5-ocr-shared.png` });
  // もう一度開いても二重にならない
  await page.goto(`${base}?share=1`);
  await page.waitForSelector('.card');
  assert.equal(await page.locator('.card').count(), 3);

  // 6c) 詳細画面で、スクショを選んで読み取る。読み取った文章は保存され、検索できる
  await page.locator('.card', { hasText: '古民家カフェ' }).locator('.card-main').click();
  // 写真を選ぶ → 保存 → 一覧に写真が出る
  await page.setInputFiles('#sheet input[type=file][accept="image/*"] >> nth=0', new URL('../icon-192.png', import.meta.url).pathname);
  await page.waitForFunction(() => !document.querySelector('#sheet .crop').hidden && document.querySelector('#sheet .crop-img').naturalWidth > 0);
  // トリミング：ドラッグで位置、スライダーで拡大
  const before = await page.locator('#sheet .crop-img').getAttribute('style');
  const fb = await page.locator('#sheet .crop-frame').boundingBox();
  await page.locator('#sheet .crop-range').fill('2');
  await page.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2);
  await page.mouse.down();
  await page.mouse.move(fb.x + fb.width / 2 - 40, fb.y + fb.height / 2 - 20, { steps: 4 });
  await page.mouse.up();
  const after = await page.locator('#sheet .crop-img').getAttribute('style');
  assert.notEqual(before, after, 'トリミングで写真の位置・大きさが変わる');
  await page.screenshot({ path: `${out}/${name}-3b-sheet-photo.png` });
  await page.locator('#sheet .chip.colored >> nth=0').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${out}/${name}-3d-sheet-genres.png` });
  await page.locator('#sheet summary').click();
  await page.setInputFiles('#sheet input[type=file] >> nth=1', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) });
  await page.waitForFunction(() => document.querySelector('#sheet .detect textarea').value.includes('道玄坂'));
  assert.equal(await page.locator('#sheet input[placeholder^="分かれば"]').inputValue(), '東京都渋谷区道玄坂1-2-3');
  await page.locator('#sheet .primary').click();
  await page.waitForFunction(() => !document.getElementById('sheet').open);
  {
    const c = page.locator('.card', { hasText: '古民家カフェ' });
    const style = await c.locator('img.thumb').getAttribute('style');
    assert.match(style, /width:\s*\d/, 'トリミングが一覧に反映される');
    const colors = await c.evaluate(li => ({ title: getComputedStyle(li.querySelector('.card-title')).color, tag: getComputedStyle(li.querySelector('.tag')).backgroundColor }));
    assert.notEqual(colors.title, 'rgb(27, 36, 48)', '店名はジャンルの色になる');
    await page.screenshot({ path: `${out}/${name}-3c-after-crop.png` });
  }
  await page.fill('#q', '道玄坂');
  assert.ok(await page.locator('.card').count() >= 2, '読み取った文章でも検索できる');
  await page.fill('#q', '');

  // 6c-2) コピーした投稿文を、ボタン1つで貼り付けて自動入力する
  await page.evaluate(() => { navigator.clipboard.readText = async () => '大阪府大阪市北区の絶景カフェ「テスト珈琲」\nhttps://www.instagram.com/p/PASTE1/'; });
  await page.click('#addBtn');
  await page.locator('#sheet .btn.strong').click();
  await page.waitForFunction(() => document.querySelector('#sheet .detect textarea').value.includes('テスト珈琲'));
  assert.match(await page.locator('#sheet input[type=url]').inputValue(), /PASTE1/);
  assert.equal(await page.locator('#sheet select').inputValue(), '大阪府');
  assert.match(await page.locator('#sheet input[list="cityList"]').inputValue(), /大阪市/, '地域が入る');
  assert.ok(await page.locator('#sheet .paste-info .btn').isVisible(), 'カバー画像を選ぶボタンが出る');
  await page.screenshot({ path: `${out}/${name}-3e-paste-detect.png` });
  await page.locator('#sheet .sheet-head .btn').click();

  // 6d) ピン留め：先頭に上がり、ピンだけの表示もできる
  const last = page.locator('.card').last();
  const lastTitle = await last.locator('.card-title').innerText();
  await last.locator('.pin').click();
  assert.equal(await page.locator('.card').first().locator('.card-title').innerText(), lastTitle);
  assert.equal(await page.locator('.card').first().locator('.pin').getAttribute('aria-pressed'), 'true');
  await page.locator('#pinFilter').click();
  assert.equal(await page.locator('.card').count(), 1);
  await page.screenshot({ path: `${out}/${name}-6-pinned.png` });
  await page.locator('#pinFilter').click();
  assert.equal(await page.locator('.card').count(), 3);

  // 7) 再読み込みしても残る / 横にはみ出さない
  await page.reload();
  assert.equal(await page.locator('.card').count(), 3);
  assert.equal(await page.locator('.card').first().locator('.pin').getAttribute('aria-pressed'), 'true', 'ピン留めは残る');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.equal(overflow, false, `${name}: 横にはみ出している`);
  await ctx.close();
}
await browser.close();
server.close();
if (errors.length) { console.error('コンソールエラー:\n' + errors.join('\n')); process.exit(1); }
console.log('OK: 4画面サイズで動作確認済み。撮影先 tests/screenshots/');
