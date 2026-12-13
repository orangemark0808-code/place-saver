import test from 'node:test';
import assert from 'node:assert/strict';
import { thumbCrop } from '../src/image.mjs';

test('インスタ投稿のスクショ（縦長）は、写真のある上寄りの4:3を切り出す', () => {
  const c = thumbCrop(1080, 2400);
  assert.deepEqual({ sx: c.sx, sw: c.sw, sh: c.sh }, { sx: 0, sw: 1080, sh: 810 });
  assert.ok(c.sy / 2400 > 0.12 && (c.sy + c.sh) / 2400 < 0.62, '写真のある範囲（上から12〜60%）に収まる');
});

test('横長は左右を中央で切る。ほぼ4:3はそのまま。やや縦長は中央', () => {
  assert.deepEqual(thumbCrop(1200, 900), { sx: 0, sy: 0, sw: 1200, sh: 900 });
  assert.deepEqual(thumbCrop(2000, 1000), { sx: 334, sy: 0, sw: 1333, sh: 1000 });
  assert.deepEqual(thumbCrop(1000, 750), { sx: 0, sy: 0, sw: 1000, sh: 750 });
  const mid = thumbCrop(1000, 1400);
  assert.deepEqual({ sy: mid.sy, sh: mid.sh }, { sy: 325, sh: 750 });
});
