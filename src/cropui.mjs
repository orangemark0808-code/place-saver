// 写真の表示とトリミング操作（画面の部品）。保存するのは photoCrop = { cx, cy, z, a } だけ。
import { cropLayout, clampCrop } from './image.mjs';

// 画像を、トリミングに合わせて枠の中に置く。トリミングがない古い写真は、枠いっぱいに表示する。
export function applyCrop(img, crop) {
  if (!crop) {
    img.style.cssText = '';
    img.classList.add('plain');
    return;
  }
  img.classList.remove('plain');
  const l = cropLayout(crop);
  img.style.width = l.width + '%';
  img.style.height = l.height + '%';
  img.style.left = l.left + '%';
  img.style.top = l.top + '%';
}

// 詳細シートの写真欄：枠をドラッグして位置を、スライダーで拡大を決める。
export function createCropEditor(onChange) {
  const frame = document.createElement('div');
  frame.className = 'crop-frame';
  const img = document.createElement('img');
  img.className = 'crop-img';
  img.alt = '';
  img.draggable = false;
  frame.append(img);
  const zoom = document.createElement('input');
  zoom.className = 'crop-range'; zoom.type = 'range'; zoom.min = '1'; zoom.max = '3'; zoom.step = '0.01'; zoom.value = '1';
  zoom.setAttribute('aria-label', '拡大');
  const hint = document.createElement('p');
  hint.className = 'sub';
  hint.textContent = '写真をドラッグして位置を、スライダーで大きさを変えられます。';
  const wrap = document.createElement('div');
  wrap.className = 'crop';
  wrap.append(frame, hint, zoom);

  let state = null; // { photo, crop }
  const update = () => { applyCrop(img, state.crop); zoom.value = String(state.crop?.z ?? 1); };
  let drag = null;
  frame.addEventListener('pointerdown', e => {
    if (!state?.crop) return;
    frame.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, crop: { ...state.crop } };
  });
  frame.addEventListener('pointermove', e => {
    if (!drag) return;
    const l = cropLayout(drag.crop);
    const r = frame.getBoundingClientRect();
    const dx = (e.clientX - drag.x) / (r.width * l.W);
    const dy = (e.clientY - drag.y) / (r.height * l.H);
    state.crop = clampCrop({ ...drag.crop, cx: drag.crop.cx - dx, cy: drag.crop.cy - dy });
    update();
  });
  const end = () => { if (drag) { drag = null; onChange(state.crop); } };
  frame.addEventListener('pointerup', end);
  frame.addEventListener('pointercancel', end);
  zoom.addEventListener('input', () => {
    state.crop = clampCrop({ ...state.crop, z: Number(zoom.value) });
    update();
    onChange(state.crop);
  });

  return {
    el: wrap,
    // 写真を差し替える。写真がないときは欄ごと隠す。
    set(photo, crop) {
      wrap.hidden = !photo;
      if (!photo) { state = null; img.removeAttribute('src'); return; }
      state = { photo, crop: crop ? clampCrop(crop) : null };
      if (!state.crop) { // 古い写真：画像の縦横比を読んでから、標準のトリミングを付ける
        img.onload = () => {
          if (state && state.photo === photo && !state.crop) {
            state.crop = clampCrop({ cx: 0.5, cy: 0.5, z: 1, a: img.naturalWidth / img.naturalHeight });
            update();
            onChange(state.crop);
          }
        };
      } else img.onload = null;
      img.src = photo;
      update();
    },
  };
}
