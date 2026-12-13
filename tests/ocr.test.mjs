import test from 'node:test';
import assert from 'node:assert/strict';
import { createOcr, recognizeAll } from '../src/ocr.mjs';

// 本物のTesseractの代わりに、決まった文字を返す部品。
function fakeLibrary(texts) {
  let n = 0;
  const calls = { created: 0, terminated: 0 };
  return {
    calls,
    lib: {
      async createWorker(lang, _oem, options) {
        calls.created += 1;
        assert.equal(lang, 'jpn');
        options.logger({ status: 'loading language traineddata', progress: 0.5 });
        return {
          async recognize() { options.logger({ status: 'recognizing text', progress: 1 }); return { data: { text: texts[n++] } }; },
          async terminate() { calls.terminated += 1; },
        };
      },
    },
  };
}

test('複数枚を順に読んで、1つの文章にまとめる。進捗が届く', async () => {
  const { lib, calls } = fakeLibrary(['東京都渋谷区', '店名：麺屋']);
  const ocr = createOcr({ loadLibrary: async () => lib });
  const progress = [];
  const text = await recognizeAll(ocr, [new Blob(['a']), new Blob(['b'])], p => progress.push(p));
  assert.equal(text, '東京都渋谷区\n\n店名：麺屋');
  assert.equal(calls.created, 2);
  assert.equal(calls.terminated, 2);
  assert.deepEqual([...new Set(progress.map(p => p.index))], [0, 1]);
  assert.ok(progress.some(p => p.stage === 'read' && p.total === 2));
});

test('部品を読み込めなければ、わかりやすい文言のエラー', async () => {
  const ocr = createOcr({ loadLibrary: async () => { throw new Error('文字認識の部品を読み込めませんでした。'); } });
  await assert.rejects(() => recognizeAll(ocr, [new Blob(['a'])]), /読み込めませんでした/);
});
