import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalStore } from '../src/store.mjs';
import { createPlace } from '../src/core.mjs';

function memoryStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
}

test('保存・更新・削除・設定', () => {
  const s = createLocalStore(memoryStorage());
  const p = createPlace({ url: 'https://x/1', name: 'A' });
  s.save(p);
  s.save({ ...p, name: 'B' });
  assert.equal(s.load().length, 1);
  assert.equal(s.load()[0].name, 'B');
  s.remove(p.id);
  assert.equal(s.load().length, 0);
  assert.equal(s.getSetting('lastType', 'shop'), 'shop');
  s.setSetting('lastType', 'spot');
  assert.equal(s.getSetting('lastType'), 'spot');
});

test('書き出しと読み込み（重複は増えない）', () => {
  const a = createLocalStore(memoryStorage());
  const b = createLocalStore(memoryStorage());
  a.save(createPlace({ url: 'https://x/1', name: 'A' }));
  a.save(createPlace({ url: 'https://x/2', name: 'B' }));
  assert.equal(b.importJson(a.exportJson()), 2);
  assert.equal(b.importJson(a.exportJson()), 0);
  assert.equal(b.load().length, 2);
  assert.throws(() => b.importJson('壊れた'));
});

test('壊れた保存データでも落ちない', () => {
  const st = memoryStorage();
  st.setItem('place-saver:v1', '{壊れ');
  assert.deepEqual(createLocalStore(st).load(), []);
});
