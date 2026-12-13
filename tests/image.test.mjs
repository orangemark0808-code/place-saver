import test from 'node:test';
import assert from 'node:assert/strict';
import { thumbCrop } from '../src/image.mjs';

test('インスタ投稿のスクショ（縦長）は、写真のある上寄りの正方形を切り出す', () => {
  const c = thumbCrop(1080, 2400);
  assert.deepEqual({ sw: c.sw, sh: c.sh, sx: c.sx }, { sw: 1080, sh: 1080, sx: 0 });
  assert.equal(c.sy, Math.round((2400 - 1080) * 0.3));
  assert.ok(c.sy / 2400 > 0.12 && (c.sy + c.sh) / 2400 < 0.65, '写真のある範囲（上から12〜60%）に収まる');
});

test('横長の写真は中央、ほぼ正方形は中央の正方形', () => {
  assert.deepEqual(thumbCrop(1600, 900), { sx: 350, sy: 0, sw: 900, sh: 900 });
  assert.deepEqual(thumbCrop(1000, 1000), { sx: 0, sy: 0, sw: 1000, sh: 1000 });
  const mid = thumbCrop(1000, 1400);
  assert.equal(mid.sy, 200);
});
