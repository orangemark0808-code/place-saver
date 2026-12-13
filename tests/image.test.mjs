import test from 'node:test';
import assert from 'node:assert/strict';
import { thumbCrop, cropLayout, clampCrop } from '../src/image.mjs';

test('インスタ投稿のスクショ（縦長）は、写真のある上寄りの正方形を切り出す', () => {
  const c = thumbCrop(1080, 2400);
  assert.deepEqual({ sx: c.sx, sw: c.sw, sh: c.sh }, { sx: 0, sw: 1080, sh: 1080 });
  assert.ok(c.sy / 2400 > 0.12 && (c.sy + c.sh) / 2400 < 0.7, '写真のある範囲に収まる');
});

test('横長すぎる写真は左右を中央で切って4:3に。4:3以下の横長・正方形はそのまま', () => {
  assert.deepEqual(thumbCrop(2000, 1000), { sx: 334, sy: 0, sw: 1333, sh: 1000 });
  assert.deepEqual(thumbCrop(1200, 900), { sx: 0, sy: 0, sw: 1200, sh: 900 });
  assert.deepEqual(thumbCrop(1000, 1000), { sx: 0, sy: 0, sw: 1000, sh: 1000 });
  const mid = thumbCrop(1000, 1400);
  assert.deepEqual({ sy: mid.sy, sh: mid.sh }, { sy: 200, sh: 1000 });
});

test('cropLayout: 拡大しないときは枠いっぱいに敷き詰める（はみ出しは中央）', () => {
  const sq = cropLayout({ cx: 0.5, cy: 0.5, z: 1, a: 1 }); // 正方形 → 横が枠ぴったり、縦がはみ出す
  assert.equal(sq.width, 100);
  assert.ok(Math.abs(sq.height - 160) < 1e-9);
  assert.ok(Math.abs(sq.top - -30) < 1e-9);
  assert.equal(sq.left, 0);
  const wide = cropLayout({ cx: 0.5, cy: 0.5, z: 1, a: 4 / 3 }); // 4:3 → 横が枠ぴったり、縦が20%はみ出す
  assert.equal(wide.width, 100);
  assert.ok(Math.abs(wide.height - 120) < 1e-9);
  const pano = cropLayout({ cx: 0.5, cy: 0.5, z: 1, a: 3.2 }); // 横長 → 縦が枠ぴったり
  assert.equal(pano.height, 100);
  assert.ok(Math.abs(pano.width - 200) < 1e-9);
});

test('cropLayout: 中心を上に寄せると上が見え、はみ出しすぎない', () => {
  const top = cropLayout({ cx: 0.5, cy: 0, z: 1, a: 1 });
  assert.equal(top.top, 0);
  const bottom = cropLayout({ cx: 0.5, cy: 1, z: 1, a: 1 });
  assert.ok(Math.abs(bottom.top - -60) < 1e-9);
  const zoom = cropLayout({ cx: 1, cy: 0.5, z: 2, a: 1.6 });
  assert.ok(Math.abs(zoom.left - -100) < 1e-9, '右端まで寄せても、画像の外は見せない');
});

test('clampCrop: 範囲外や壊れた値を直す', () => {
  assert.deepEqual(clampCrop({ cx: -1, cy: 5, z: 9, a: 1 }), { cx: 0, cy: 1, z: 3, a: 1 });
  assert.deepEqual(clampCrop(null), { cx: 0.5, cy: 0.5, z: 1, a: 1.6 });
});
