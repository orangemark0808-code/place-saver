import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractUrl, urlKey, parseShareParams, detectFromText, mapsUrl, createPlace,
  filterPlaces, isOrganized, usedPrefectures, recentValues, eventState, displayName, GENRES, TYPES,
  DEFAULT_PREF, cleanOcrText,
} from '../src/core.mjs';

test('URLを取り出し、追跡用パラメータを消す', () => {
  assert.equal(extractUrl('見て！ https://www.instagram.com/p/ABC123/?igsh=xyz&utm_source=a 。'), 'https://www.instagram.com/p/ABC123/');
  assert.equal(extractUrl('https://example.com/a?id=5&igshid=q'), 'https://example.com/a?id=5');
  assert.equal(extractUrl('URLなし'), null);
  assert.equal(extractUrl(''), null);
});

test('同じ投稿はURLの細部が違っても同じキーになる', () => {
  assert.equal(urlKey('https://www.instagram.com/p/ABC/'), urlKey('http://instagram.com/p/ABC?igsh=1'.replace('?igsh=1', '')));
  assert.notEqual(urlKey('https://www.instagram.com/p/ABC/'), urlKey('https://www.instagram.com/p/XYZ/'));
});

test('共有メニューのパラメータを解釈する（URLが text に入る場合も）', () => {
  const a = parseShareParams('?title=&text=' + encodeURIComponent('素敵なお店 https://www.instagram.com/p/AAA/?igsh=1') + '&url=');
  assert.equal(a.url, 'https://www.instagram.com/p/AAA/');
  assert.equal(a.text, '素敵なお店');
  const b = parseShareParams('?url=' + encodeURIComponent('https://www.instagram.com/reel/BBB/'));
  assert.equal(b.url, 'https://www.instagram.com/reel/BBB/');
  assert.equal(parseShareParams(''), null);
  assert.equal(parseShareParams('?text=URLなし'), null);
});

test('住所から都道府県・市区町村・住所を判定', () => {
  const r = detectFromText('📍東京都渋谷区道玄坂1-2-3 ビル2F\n人気のラーメン店');
  assert.equal(r.pref, '東京都');
  assert.equal(r.city, '渋谷区');
  assert.equal(r.address, '東京都渋谷区道玄坂1-2-3');
  assert.equal(r.type, 'shop');
  assert.equal(r.genre, 'ラーメン');
});

test('県名がなくても地名から地域を当てる。「梅田」の梅で花の話にならない', () => {
  const r = detectFromText('梅田のカフェ');
  assert.equal(r.pref, '大阪府');
  assert.equal(r.genre, 'カフェ・喫茶');
});

test('県名の省略形・北海道・市の判定', () => {
  assert.equal(detectFromText('京都で古民家ゲストハウス').pref, '京都府');
  assert.equal(detectFromText('京都で古民家ゲストハウス').type, 'stay');
  const h = detectFromText('北海道札幌市中央区南1条西1丁目');
  assert.equal(h.pref, '北海道');
  assert.equal(h.city, '札幌市');
});

test('観光・イベントの判定', () => {
  assert.deepEqual(
    (({ type, genre }) => ({ type, genre }))(detectFromText('鎌倉の古い神社で御朱印')),
    { type: 'spot', genre: '神社・寺' });
  assert.equal(detectFromText('河口湖の花火大会').genre, '祭り・花火');
  assert.equal(detectFromText('').pref, null);
  assert.equal(detectFromText('今日はいい天気').type, null);
});

test('Googleマップのリンクは住所優先、なければ名前と地域', () => {
  const withAddr = mapsUrl({ name: '麺屋', address: '東京都渋谷区道玄坂1-2-3', pref: '東京都', city: '渋谷区' });
  assert.ok(withAddr.startsWith('https://www.google.com/maps/search/?api=1&query='));
  assert.equal(decodeURIComponent(withAddr.split('query=')[1]), '麺屋 東京都渋谷区道玄坂1-2-3');
  const noAddr = mapsUrl({ name: '麺屋', pref: '東京都', city: '渋谷区' });
  assert.equal(decodeURIComponent(noAddr.split('query=')[1]), '麺屋 東京都渋谷区');
  assert.equal(mapsUrl({ name: '', address: '', pref: '', city: '' }), null);
});

test('絞り込み・未整理・新しい順', () => {
  const mk = (o, t) => ({ ...createPlace({ url: 'https://x/' + t, now: t, pref: '' }), ...o });
  const list = [
    mk({ name: 'A', type: 'shop', pref: '東京都', genre: 'ラーメン' }, 1),
    mk({ name: 'B', type: 'spot', pref: '京都府', genre: '神社・寺', status: 'went' }, 2),
    mk({ name: 'C', type: 'shop' }, 3),
  ];
  assert.deepEqual(filterPlaces(list, {}).map(p => p.name), ['C', 'B', 'A']);
  assert.deepEqual(filterPlaces(list, { type: 'shop' }).map(p => p.name), ['C', 'A']);
  assert.deepEqual(filterPlaces(list, { unorganized: true }).map(p => p.name), ['C']);
  assert.deepEqual(filterPlaces(list, { pref: '京都府', status: 'went' }).map(p => p.name), ['B']);
  assert.deepEqual(filterPlaces(list, { q: 'ラーメン' }).map(p => p.name), ['A']);
  assert.equal(isOrganized(list[0]), true);
  assert.equal(isOrganized(list[2]), false);
  assert.deepEqual(usedPrefectures(list).map(([p]) => p), ['東京都', '京都府']);
  assert.deepEqual(recentValues(list.map((p, i) => ({ ...p, updatedAt: i })), 'pref'), ['京都府', '東京都']);
});

test('イベントは日付で終了を判定', () => {
  const ev = { type: 'event', eventDate: '2026-12-01' };
  assert.equal(eventState(ev, new Date('2026-12-13')), 'past');
  assert.equal(eventState(ev, new Date('2026-11-30')), 'upcoming');
  assert.equal(eventState({ type: 'shop', eventDate: '2026-12-01' }), null);
});

test('名前がなければ共有元を表示。種類とジャンルの定義が揃っている', () => {
  assert.equal(displayName({ name: '', url: 'https://www.instagram.com/p/A/' }), '（名前未入力）Instagram');
  for (const t of TYPES) {
    assert.ok(GENRES[t.id].length > 0);
    assert.ok(GENRES[t.id].at(-1).id.startsWith('その他'));
  }
});

test('新しい場所の地域は大阪府が標準。指定すれば変えられる', () => {
  assert.equal(DEFAULT_PREF, '大阪府');
  assert.equal(createPlace({ url: 'https://x/1' }).pref, '大阪府');
  assert.equal(createPlace({ url: 'https://x/1', pref: '東京都' }).pref, '東京都');
  // 標準の地域が入っていても、ジャンルが空なら未整理のまま
  assert.equal(isOrganized(createPlace({ url: 'https://x/1' })), false);
});

test('ピン留めは常に先頭。ピンだけの絞り込みもできる', () => {
  const mk = (name, t, pinned) => ({ ...createPlace({ url: 'https://x/' + t, now: t }), name, pinned });
  const list = [mk('古い', 1, true), mk('新しい', 3, false), mk('中', 2, false)];
  assert.deepEqual(filterPlaces(list, {}).map(p => p.name), ['古い', '新しい', '中']);
  assert.deepEqual(filterPlaces(list, { pinned: true }).map(p => p.name), ['古い']);
  assert.equal(createPlace({ url: 'x' }).pinned, false);
});

test('読み取った文章（text）も検索の対象', () => {
  const p = { ...createPlace({ url: 'https://x/1' }), text: '営業時間 11:00-22:00 定休日 火曜' };
  assert.equal(filterPlaces([p], { q: '定休日' }).length, 1);
});

test('文字認識の結果から余計な空白を取る', () => {
  assert.equal(cleanOcrText('東 京 都 渋 谷 区 道 玄 坂 1 - 2 - 3'), '東京都渋谷区道玄坂 1-2-3');
  assert.equal(cleanOcrText('店 名 : 麺 屋\n\n\n\nline  \n'), '店名 : 麺屋\n\nline');
  assert.equal(cleanOcrText(''), '');
  assert.equal(cleanOcrText(null), '');
});

test('スクショ由来の文章から名前・住所・地域を判定', () => {
  const text = cleanOcrText('店 名 : 麺 屋 む さ し\n東 京 都 渋 谷 区 道 玄 坂 1 - 2 - 3\n人気のラーメン');
  const r = detectFromText(text);
  assert.equal(r.name, '麺屋むさし');
  assert.equal(r.pref, '東京都');
  assert.equal(r.address, '東京都渋谷区道玄坂1-2-3');
  assert.equal(r.genre, 'ラーメン');
  assert.equal(detectFromText('【ひだまり食堂】おすすめ').name, 'ひだまり食堂');
  assert.equal(detectFromText('📍東京都渋谷区道玄坂1-2-3').name, null);
});

test('貼り付けた文章から店名を取る（【店名】・■店名・「」・項目名の【住所】は店名にしない）', () => {
  const name = t => detectFromText(t).name;
  assert.equal(name('【店名】麺屋むさし\n【住所】東京都渋谷区道玄坂1-2-3'), '麺屋むさし');
  assert.equal(name('■店名 Cafe Hidamari\n大阪市北区'), 'Cafe Hidamari');
  assert.equal(name('店名：麺屋むさし'), '麺屋むさし');
  assert.equal(name('【営業時間】11時\n【麺屋むさし】'), '麺屋むさし');
  assert.equal(name('大阪の絶景カフェ「テスト珈琲」に行ってきた'), 'テスト珈琲');
  assert.equal(name('住所：大阪市北区梅田1-1'), null);
});
