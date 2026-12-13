// 場所の写真（一覧に出す写真）を作る。元の画像は保存せず、4:3に切り出して小さくしたものだけを残す。

// 切り出す範囲（4:3の横長）。インスタの投稿のスクショは縦長で、写真は上のほうにあるので、縦長は上寄りを切り出す。
export function thumbCrop(width, height) {
  const ratio = 3 / 4; // 高さ / 幅
  if (height / width <= ratio) { // 4:3より横長：左右を切る
    const sw = Math.round(height / ratio);
    return { sx: Math.round((width - sw) / 2), sy: 0, sw, sh: height };
  }
  const sh = Math.round(width * ratio);
  const aspect = height / width;
  const anchor = aspect > 1.6 ? 0.27 : 0.5; // 0 = いちばん上、1 = いちばん下
  return { sx: 0, sy: Math.round((height - sh) * anchor), sw: width, sh };
}

// 画像ファイル → 4:3のJPEG（data URL、約30KB）。画面（ブラウザ）の中だけで使える。
export async function makeThumbnail(file, { width = 520, quality = 0.68 } = {}) {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, sw, sh } = thumbCrop(bitmap.width, bitmap.height);
    const outW = Math.min(width, sw);
    const outH = Math.round(outW * sh / sw);
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    canvas.getContext('2d').drawImage(bitmap, sx, sy, sw, sh, 0, 0, outW, outH);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    bitmap.close?.();
  }
}
