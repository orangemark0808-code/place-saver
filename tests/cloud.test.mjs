import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudStore, placesToMigrate, isPinnedBy, withPinned } from '../src/cloud.mjs';
import { createLocalStore } from '../src/store.mjs';
import { createPlace, urlKey, parseJoinCode } from '../src/core.mjs';

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

// 手元で動かせる小さな偽の backend（保存した内容を、監視している側に流す）
function fakeBackend() {
  const state = { places: [], group: { id: 'g1', name: '共有', members: ['u1'], memberNames: { u1: 'A' } } };
  const placeWatchers = new Set();
  const emit = () => placeWatchers.forEach(cb => cb([...state.places]));
  return {
    state,
    watchGroup(id, cb) { cb(state.group); return () => {}; },
    watchPlaces(id, cb) { placeWatchers.add(cb); cb([...state.places]); return () => placeWatchers.delete(cb); },
    async savePlace(id, p) { state.places = [...state.places.filter(x => x.id !== p.id), p]; emit(); },
    async removePlace(id, pid) { state.places = state.places.filter(x => x.id !== pid); emit(); },
  };
}

test('共有の保存先：保存は先に手元へ反映し、サーバーにも送る。サーバーの変更も届く', async () => {
  const backend = fakeBackend();
  let changes = 0;
  const store = createCloudStore({ backend, local: createLocalStore(memoryStorage()), groupId: 'g1', onChange: () => { changes += 1; } });
  store.start();
  await store.whenReady();
  const p = createPlace({ url: 'https://x/1', name: 'A' });
  store.save(p);
  assert.equal(store.load().length, 1, '手元にはすぐ反映');
  await Promise.resolve();
  assert.equal(backend.state.places.length, 1, 'サーバーにも届く');
  // 友達が追加した場合
  await backend.savePlace('g1', createPlace({ url: 'https://x/2', name: 'B' }));
  assert.equal(store.load().length, 2);
  assert.ok(changes >= 2);
  store.remove(p.id);
  assert.equal(store.load().length, 1);
  assert.equal(store.group.name, '共有');
  store.stop();
});

test('送信に失敗したら、お知らせの処理が呼ばれる（手元の表示は残る）', async () => {
  const errors = [];
  const backend = { ...fakeBackend(), savePlace: async () => { throw Object.assign(new Error('x'), { code: 'permission-denied' }); } };
  const store = createCloudStore({ backend, local: createLocalStore(memoryStorage()), groupId: 'g1', onError: e => errors.push(e.code) });
  store.start();
  store.save(createPlace({ url: 'https://x/1' }));
  await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(errors, ['permission-denied']);
});

test('端末ごとの設定は、共有せず、この端末に置く', () => {
  const local = createLocalStore(memoryStorage());
  const store = createCloudStore({ backend: fakeBackend(), local, groupId: 'g1' });
  store.setSetting('lastType', 'spot');
  assert.equal(local.getSetting('lastType'), 'spot');
});

test('この端末のリストを共有に移すとき、同じ投稿は二重に入れない', () => {
  const mk = (url, id) => ({ ...createPlace({ url }), id });
  const cloud = [mk('https://www.instagram.com/p/AAA/', 'c1')];
  const local = [mk('https://instagram.com/p/AAA', 'l1'), mk('https://www.instagram.com/p/BBB/', 'l2'), { ...mk('', 'c1') }];
  assert.deepEqual(placesToMigrate(local, cloud, urlKey).map(p => p.id), ['l2']);
});

test('ピン留めは人ごと。共有の場所では、自分の分だけが変わる', () => {
  const p = createPlace({ url: 'https://x/1' });
  const a = withPinned(p, 'alice', true);
  assert.equal(isPinnedBy(a, 'alice'), true);
  assert.equal(isPinnedBy(a, 'bob'), false);
  const both = withPinned(a, 'bob', true);
  assert.deepEqual(both.pinnedBy.sort(), ['alice', 'bob']);
  assert.deepEqual(withPinned(both, 'alice', false).pinnedBy, ['bob']);
  // 共有していない（uid なし）ときは、いままでどおり pinned
  assert.equal(isPinnedBy(withPinned(p, '', true), ''), true);
});

test('招待コード：リンクでもコードでも受け取れる', () => {
  assert.equal(parseJoinCode('https://orangemark0808-code.github.io/place-saver/?join=AbCdEf1234567890xyzw'), 'AbCdEf1234567890xyzw');
  assert.equal(parseJoinCode('  AbCdEf1234567890xyzw '), 'AbCdEf1234567890xyzw');
  assert.equal(parseJoinCode('短い'), '');
  assert.equal(parseJoinCode(''), '');
  assert.equal(parseJoinCode('https://example.com/'), '');
});
