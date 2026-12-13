// 場所の写真。元の画像は保存せず、小さくしたものと「どこを見せるか（トリミング）」だけを残す。

export const FRAME_ASPECT = 16 / 10; // 一覧・詳細に出す枠の横縦比

// 保存する範囲。横長すぎるものは左右を切って4:3に、縦長のスクショは写真のある上寄りの正方形にする。
export function thumbCrop(width, height) {
  const a = width / height;
  if (a > 4 / 3) { // 横長：左右を中央で切る
    const sw = Math.round(height * 4 / 3);
    return { sx: Math.round((width - sw) / 2), sy: 0, sw, sh: height };
  }
  if (a >= 1) return { sx: 0, sy: 0, sw: width, sh: height }; // ほぼ正方形〜4:3：そのまま
  const aspect = height / width;
  const anchor = aspect > 1.6 ? 0.27 : 0.5; // 0 = いちばん上、1 = いちばん下
  return { sx: 0, sy: Math.round((height - width) * anchor), sw: width, sh: width };
}

export function clampCrop(crop) {
  const c = crop || {};
  const n = (v, d) => (Number.isFinite(v) ? v : d);
  return {
    cx: Math.min(1, Math.max(0, n(c.cx, 0.5))),
    cy: Math.min(1, Math.max(0, n(c.cy, 0.5))),
    z: Math.min(3, Math.max(1, n(c.z, 1))),
    a: n(c.a, FRAME_ASPECT) > 0 ? n(c.a, FRAME_ASPECT) : FRAME_ASPECT,
  };
}

// 枠（16:10）の中で、画像をどの大きさ・位置に置くか（枠に対する%）。
export function cropLayout(crop, frameAspect = FRAME_ASPECT) {
  const { cx, cy, z, a } = clampCrop(crop);
  const W = Math.max(1, a / frameAspect) * z; // 枠の幅に対する画像の幅
  const H = Math.max(1, frameAspect / a) * z;
  const place = (center, size) => Math.min(0, Math.max(1 - size, 0.5 - center * size)) * 100;
  return { width: W * 100, height: H * 100, left: place(cx, W), top: place(cy, H), W, H };
}

// 画像ファイル → { photo: JPEG(data URL), photoCrop }。画面（ブラウザ）の中だけで使える。
export async function makePhoto(file, { width = 640, quality = 0.7 } = {}) {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, sw, sh } = thumbCrop(bitmap.width, bitmap.height);
    const outW = Math.min(width, sw);
    const outH = Math.round(outW * sh / sw);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    canvas.getContext('2d').drawImage(bitmap, sx, sy, sw, sh, 0, 0, outW, outH);
    return { photo: canvas.toDataURL('image/jpeg', quality), photoCrop: { cx: 0.5, cy: 0.5, z: 1, a: outW / outH } };
  } finally {
    bitmap.close?.();
  }
}
