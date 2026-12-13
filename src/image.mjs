// 場所の写真（一覧に出す小さな画像）を作る。元の画像は保存せず、正方形に切り出して小さくしたものだけを残す。

// 切り出す範囲（正方形）。インスタの投稿のスクショは縦長で、写真は上のほうにあるので、縦長は上寄りを切り出す。
export function thumbCrop(width, height) {
  const side = Math.min(width, height);
  if (width >= height) return { sx: Math.round((width - side) / 2), sy: 0, sw: side, sh: side };
  const ratio = height / width;
  const anchor = ratio > 1.6 ? 0.3 : 0.5; // 0 = いちばん上、1 = いちばん下
  return { sx: 0, sy: Math.round((height - side) * anchor), sw: side, sh: side };
}

// 画像ファイル → 小さな正方形のJPEG（data URL、約20KB）。画面（ブラウザ）の中だけで使える。
export async function makeThumbnail(file, { size = 360, quality = 0.72 } = {}) {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, sw, sh } = thumbCrop(bitmap.width, bitmap.height);
    const out = Math.min(size, sw);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    canvas.getContext('2d').drawImage(bitmap, sx, sy, sw, sh, 0, 0, out, out);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    bitmap.close?.();
  }
}
