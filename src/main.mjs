import {
  TYPES, GENRES, STATUSES, PREFECTURES,
  parseShareParams, extractUrl, urlKey, sourceLabel, detectFromText, mapsUrl,
  createPlace, displayName, filterPlaces, isOrganized, usedPrefectures,
  recentValues, usedCities, genreColor, eventState, typeInfo, normalizeCity, DEFAULT_PREF, cleanOcrText, parseJoinCode,
} from './core.mjs';
import { createLocalStore } from './store.mjs';
import { createCloudStore, placesToMigrate, isPinnedBy, withPinned } from './cloud.mjs';
import { createOcr, recognizeAll } from './ocr.mjs';
import { takeSharedInbox } from './share.mjs';
import { VERSION, BUILD_DATE } from './version.mjs';
import { makePhoto } from './image.mjs';
import { applyCrop, createCropEditor } from './cropui.mjs';

const localStore = createLocalStore(); // この端末の保存先（端末ごとの設定もここ）
let store = localStore;               // いま使っている保存先（共有リストに入ると cloud になる）
const $ = id => document.getElementById(id);
const filters = { type: '', pref: '', genre: '', status: '', q: '', unorganized: false, pinned: false };
const defaultPref = () => localStore.getSetting('defaultPref', DEFAULT_PREF);
const session = { backend: null, user: null, connecting: null };
const sharing = { joinCode: '', busy: false };
const pinUid = () => (store.kind === 'cloud' && session.user ? session.user.uid : '');
const isPinned = p => isPinnedBy(p, pinUid());
const myName = () => localStore.getSetting('myName', '') || session.user?.name || '';
function newPlace(opts) {
  const u = store.kind === 'cloud' ? session.user : null;
  return createPlace({ pref: defaultPref(), addedBy: u?.uid || '', addedByName: u ? myName() : '', ...opts });
}
let ocrEngine = null;
const getOcr = () => globalThis.__placeSaverOcr || (ocrEngine ??= createOcr());
let places = store.load();

// ---- 小さな部品 -------------------------------------------------
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in node && k !== 'list') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return node;
}

let toastTimer;
function toast(message, action, { sticky = false } = {}) {
  const t = $('toast');
  t.replaceChildren(el('span', {}, message));
  if (action) t.append(el('button', { type: 'button', onClick: () => { t.hidden = true; action.run(); } }, action.label));
  t.hidden = false;
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = setTimeout(() => { t.hidden = true; }, action ? 7000 : message.startsWith('保存しました') ? 2200 : 3500);
}

function reload() { places = store.load(); }
function persist(place) {
  place.updatedAt = Date.now();
  try { store.save(place); } catch (e) {
    // この端末の保存容量がいっぱいのとき：写真だけを外して保存し直す。
    if (!place.photo) throw e;
    place.photo = '';
    store.save(place);
    toast('この端末の保存容量がいっぱいで、写真は保存できませんでした。バックアップを取って、不要な写真を整理してください。');
  }
  reload();
}

// ---- 一覧 -------------------------------------------------------
function renderTabs() {
  const nav = $('typeTabs');
  const total = places.length;
  const tabs = [{ id: '', label: 'すべて' }, ...TYPES];
  nav.replaceChildren(...tabs.map(t => {
    const n = t.id ? places.filter(p => p.type === t.id).length : total;
    return el('button', {
      type: 'button', class: 'tab', 'aria-pressed': String(filters.type === t.id),
      onClick: () => { filters.type = t.id; filters.genre = ''; render(); },
    }, t.short || t.label, el('span', { class: 'n' }, n));
  }));
}

function fillSelect(select, options, value, placeholder) {
  select.replaceChildren(el('option', { value: '' }, placeholder), ...options.map(([v, label]) => el('option', { value: v, selected: v === value }, label)));
  select.value = value;
}

function renderFilters() {
  const scope = places.filter(p => !filters.type || p.type === filters.type);
  fillSelect($('fPref'), usedPrefectures(scope).map(([p, n]) => [p, `${p}（${n}）`]), filters.pref, '地域');
  const genreList = filters.type
    ? GENRES[filters.type].map(g => g.id)
    : [...new Set(scope.map(p => p.genre).filter(Boolean))];
  fillSelect($('fGenre'), genreList.map(g => [g, g]), filters.genre, 'ジャンル');
  fillSelect($('fStatus'), STATUSES.map(s => [s.id, s.label]), filters.status, '状態');
  const pending = places.filter(p => !isOrganized(p)).length;
  const inbox = $('inbox');
  inbox.hidden = pending === 0 || store.kind === 'view';
  inbox.textContent = filters.unorganized ? '未整理だけを表示中（押すと全部に戻ります）' : `未整理 ${pending}件（地域かジャンルが未入力）`;
  inbox.setAttribute('aria-pressed', String(filters.unorganized));
  const pins = places.filter(isPinned).length;
  const pinBtn = $('pinFilter');
  pinBtn.hidden = pins === 0 && !filters.pinned;
  pinBtn.textContent = `ピン ${pins}`;
  pinBtn.setAttribute('aria-pressed', String(filters.pinned));
  pinBtn.setAttribute('aria-label', filters.pinned ? 'ピン留めだけの表示をやめる' : `ピン留めだけを表示（${pins}件）`);
}

function card(place) {
  const t = typeInfo(place.type);
  const map = mapsUrl(place);
  const area = [place.pref, normalizeCity(place.city)].filter(Boolean).join(' ');
  const ev = eventState(place);
  const sub = [area || '地域未入力', place.status === 'went' ? '行った' : '行きたい', ev === 'past' ? '終了' : '', place.type === 'event' ? place.eventDate : ''].filter(Boolean);
  const gc = genreColor(place.genre);
  const thumb = place.photo ? el('img', { class: 'thumb', src: place.photo, alt: '', loading: 'lazy' }) : null;
  if (thumb) applyCrop(thumb, place.photoCrop);
  const li = el('li', { class: 'card' + (place.status === 'went' ? ' went' : '') + (place.pinned ? ' pinned' : '') },
    el('button', { type: 'button', class: 'card-main hero', onClick: () => openSheet(place.id) },
      thumb || el('span', { class: 'ph ' + place.type, 'aria-hidden': 'true' }, t.mark),
      el('span', { class: 'tag' + (place.genre ? '' : ' todo') }, place.genre || 'ジャンル未入力'),
    ),
    el('button', { type: 'button', class: 'card-head', onClick: () => openSheet(place.id) },
      el('span', { class: 'card-title' }, displayName(place)),
      el('span', { class: 'card-meta' }, sub.map(x => el('span', {}, x))),
    ),
    store.kind !== 'view' && el('button', {
      type: 'button', class: 'pin', 'aria-pressed': String(Boolean(place.pinned)),
      'aria-label': place.pinned ? 'ピン留めを外す' : 'ピン留めする',
      onClick: () => {
        const original = places.find(p => p.id === place.id);
        if (original) { persist(withPinned(original, pinUid(), !place.pinned)); render(); }
      },
    }, place.pinned ? 'ピン済' : 'ピン'),
    (place.memo || (store.kind === 'cloud' && place.addedByName) || map || place.url) && el('div', { class: 'below' },
      place.memo && el('span', { class: 'card-memo' }, place.memo),
      store.kind === 'cloud' && place.addedByName && el('span', { class: 'card-by' }, `${place.addedByName}さんが追加`),
      el('span', { class: 'card-actions' },
        map && el('a', { class: 'act', href: map, target: '_blank', rel: 'noopener' }, '地図'),
        place.url && el('a', { class: 'act', href: place.url, target: '_blank', rel: 'noopener' }, sourceLabel(place.url)),
      ),
    ),
  );
  li.style.setProperty('--g-bg', gc.bg);
  li.style.setProperty('--g-fg', gc.fg);
  li.style.setProperty('--g-on', gc.on);
  return li;
}

function renderList() {
  const shown = filterPlaces(places.map(p => ({ ...p, pinned: isPinned(p) })), filters);
  $('list').replaceChildren(...shown.map(card));
  $('count').textContent = places.length ? `${shown.length}件を表示` : '';
  const empty = $('empty');
  empty.hidden = shown.length > 0;
  empty.textContent = store.kind === 'view' ? 'まだ何もありません。'
    : places.length
    ? '条件に合う場所がありません。絞り込みを変えてみてください。'
    : 'まだ何もありません。インスタの共有メニューから「Place Saver」を選ぶか、右上の「追加」でURLを貼り付けてください。';
}

function render() {
  renderTabs();
  renderFilters();
  renderList();
  const info = $('storeInfo');
  const gid = localStore.getSetting('groupId', '');
  if (store.kind === 'view') {
    info.textContent = '閲覧専用（ログイン不要）';
  } else if (store.kind === 'cloud') {
    const n = store.group?.members?.length;
    info.textContent = `共有中：${store.group?.name || '…'}${n ? `（${n}人）` : ''}`;
  } else info.textContent = gid ? 'ログインすると共有リストに切り替わります（いまはこの端末のリスト）' : 'この端末に保存中';
  if (store.kind === 'view') return;
  $('shareBtn').textContent = store.kind === 'cloud' ? '共有の設定' : gid ? 'ログインして共有へ' : '友達と共有';
}

// ---- 詳細・編集 -------------------------------------------------
function chipGroup(items, current, onPick, { allowClear = true, colored = false } = {}) {
  const wrap = el('div', { class: 'chips' });
  const draw = value => {
    wrap.replaceChildren(...items.map(([id, label]) => el('button', {
      type: 'button', class: 'chip' + (colored ? ' colored' : ''), 'aria-pressed': String(value === id),
      style: colored ? chipStyle(id) : null,
      onClick: () => { const next = allowClear && value === id ? '' : id; onPick(next); draw(next); },
    }, label)));
  };
  draw(current);
  wrap.redraw = draw;
  return wrap;
}

function chipStyle(genre) {
  const c = genreColor(genre);
  return `--g-bg:${c.bg};--g-fg:${c.fg};--g-on:${c.on}`;
}

function field(label, ...inputs) {
  return el('label', { class: 'field' }, el('span', { class: 'label' }, label), ...inputs);
}

function openSheet(id) {
  if (store.kind === 'view') { openViewSheet(id); return; }
  const existing = id ? places.find(p => p.id === id) : null;
  const draft = existing
    ? { ...existing, pinned: isPinned(existing) }
    : newPlace({ url: '', type: store.getSetting('lastType', 'shop') });
  if (!GENRES[draft.type]) draft.type = 'shop'; // 種類が入っていない古いデータ
  const isNew = !existing;
  const dlg = $('sheet');
  dlg.dataset.kind = 'edit';

  const nameInput = el('input', { type: 'text', value: draft.name, placeholder: '店名・場所の名前', onInput: e => { draft.name = e.target.value; refreshMap(); } });
  const urlInput = el('input', { type: 'url', value: draft.url, placeholder: 'https://www.instagram.com/p/…', inputMode: 'url', onInput: e => { draft.url = e.target.value.trim(); } });
  const pasteBtn = el('button', { type: 'button', class: 'btn', onClick: async () => {
    try {
      const text = await navigator.clipboard.readText();
      const url = extractUrl(text);
      if (!url) { toast('コピーされた中にURLが見つかりませんでした。'); return; }
      urlInput.value = url; draft.url = url;
    } catch { toast('貼り付けできませんでした。URL欄を長押しして貼り付けてください。'); }
  } }, '貼り付け');

  const prefSelect = el('select', { onChange: e => { draft.pref = e.target.value; recentPrefs.redraw(draft.pref); citiesFill(); refreshMap(); } },
    el('option', { value: '' }, '選んでください'),
    ...PREFECTURES.map(p => el('option', { value: p, selected: p === draft.pref }, p)));
  prefSelect.value = draft.pref;
  const recentPrefs = chipGroup(recentValues(places, 'pref').map(p => [p, p]), draft.pref, v => { draft.pref = v; prefSelect.value = v; citiesFill(); refreshMap(); });
  const cityList = el('datalist', { id: 'cityList' });
  const citiesFill = () => cityList.replaceChildren(...usedCities(places, draft.pref).map(c => el('option', { value: c })));
  citiesFill();
  const cityInput = el('input', { type: 'text', value: draft.city, placeholder: '例：渋谷区、京都市', list: 'cityList', onInput: e => { draft.city = e.target.value; refreshMap(); } });
  const addressInput = el('input', { type: 'text', value: draft.address, placeholder: '分かれば（地図の精度が上がります）', onInput: e => { draft.address = e.target.value; refreshMap(); } });
  const mapLink = el('a', { class: 'btn', target: '_blank', rel: 'noopener' }, 'Googleマップで開く');
  function refreshMap() {
    const url = mapsUrl(draft);
    mapLink.hidden = !url;
    if (url) mapLink.href = url;
  }

  let genreChips;
  const drawGenres = () => {
    genreChips = chipGroup(GENRES[draft.type].map(g => [g.id, g.id]), draft.genre, v => { draft.genre = v; }, { colored: true });
    genreBox.replaceChildren(genreChips);
  };
  const genreBox = el('div');
  const dateField = field('開催日（終わる日）', el('input', { type: 'date', value: draft.eventDate, onChange: e => { draft.eventDate = e.target.value; } }));
  const typeChips = chipGroup(TYPES.map(t => [t.id, t.label]), draft.type, v => {
    draft.type = v;
    if (!GENRES[v].some(g => g.id === draft.genre)) draft.genre = '';
    drawGenres();
    dateField.hidden = v !== 'event';
  }, { allowClear: false });
  dateField.hidden = draft.type !== 'event';
  drawGenres();

  const statusChips = chipGroup(STATUSES.map(s => [s.id, s.label]), draft.status, v => { draft.status = v || 'want'; statusChips.redraw(draft.status); }, { allowClear: false });
  const memo = el('textarea', { rows: 3, placeholder: '一言メモ（誰と行く、予算、定休日など）', onInput: e => { draft.memo = e.target.value; } }, draft.memo);

  const caption = el('textarea', { rows: 4, placeholder: '読み取った文章や、貼り付けた投稿文・コメントがここに入ります', onInput: e => { draft.text = e.target.value; } }, draft.text);
  const ocrStatus = el('p', { class: 'sub', role: 'status', hidden: true });
  const runDetect = () => {
    const r = detectFromText(caption.value);
    const got = [];
    if (r.name && !draft.name.trim()) { draft.name = r.name; nameInput.value = r.name; got.push('名前'); }
    if (r.type) { draft.type = r.type; typeChips.redraw(r.type); dateField.hidden = r.type !== 'event'; got.push('種類'); }
    if (r.genre) { draft.genre = r.genre; got.push('ジャンル'); }
    if (r.type || r.genre) drawGenres();
    if (r.pref) { draft.pref = r.pref; prefSelect.value = r.pref; recentPrefs.redraw(r.pref); got.push('地域'); }
    if (r.city) { draft.city = r.city; cityInput.value = r.city; }
    if (r.address) { draft.address = r.address; addressInput.value = r.address; got.push('住所'); }
    citiesFill(); refreshMap();
    toast(got.length ? `${got.join('・')}を入れました。違うところは直してください。` : '見つかりませんでした。下の欄から選んでください。');
  };
  const detectBtn = el('button', { type: 'button', class: 'btn', onClick: runDetect }, '文章から自動で入れる');
  const fileInput = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onChange: async e => {
    const files = [...e.target.files].slice(0, 5);
    e.target.value = '';
    if (!files.length) return;
    ocrStatus.hidden = false;
    if (!draft.photo) { try { Object.assign(draft, await makePhoto(files[0])); drawPhoto(); } catch { /* 写真にできなくても、読み取りは続ける */ } }
    try {
      const raw = await recognizeAll(getOcr(), files, p => { ocrStatus.textContent = ocrProgressText(p); });
      const text = cleanOcrText(raw);
      caption.value = [caption.value.trim(), text].filter(Boolean).join('\n\n');
      draft.text = caption.value;
      ocrStatus.textContent = text ? '読み取りました。' : '文字が見つかりませんでした。';
      if (text) runDetect();
    } catch (err) {
      ocrStatus.textContent = err.message || '読み取れませんでした。';
    }
  } });
  const ocrBtn = el('button', { type: 'button', class: 'btn', onClick: () => fileInput.click() }, 'スクショから読み取る');
  const cropper = createCropEditor(crop => { draft.photoCrop = crop; });
  const drawPhoto = () => {
    cropper.set(draft.photo, draft.photoCrop);
    photoClear.hidden = !draft.photo;
  };
  const photoInput = el('input', { type: 'file', accept: 'image/*', hidden: true, onChange: async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try { Object.assign(draft, await makePhoto(file)); drawPhoto(); } catch { toast('写真を読み込めませんでした。'); }
  } });
  const photoClear = el('button', { type: 'button', class: 'btn', onClick: () => { draft.photo = ''; draft.photoCrop = null; drawPhoto(); } }, '写真を外す');
  const pinChip = chipGroup([['1', 'ピン留め']], draft.pinned ? '1' : '', v => { draft.pinned = v === '1'; });

  const save = () => {
    draft.name = draft.name.trim();
    if (!draft.url && !draft.name) { toast('URLか名前のどちらかを入れてください。'); return; }
    if (draft.url) {
      const dup = places.find(p => p.id !== draft.id && p.url && urlKey(p.url) === urlKey(draft.url));
      if (dup) { toast('同じ投稿はもう保存されています。'); dlg.close(); openSheet(dup.id); return; }
    }
    draft.city = normalizeCity(draft.city);
    persist(withPinned(draft, pinUid(), draft.pinned));
    store.setSetting('lastType', draft.type);
    dlg.close();
    render();
    toast('保存しました');
  };
  const del = () => {
    if (!confirm('この場所を削除しますか？')) return;
    store.remove(draft.id); reload(); dlg.close(); render(); toast('削除しました。');
  };

  dlg.replaceChildren(
    el('div', { class: 'sheet-head' },
      el('strong', {}, isNew ? '場所を追加' : '場所の詳細'),
      el('button', { type: 'button', class: 'btn', onClick: () => dlg.close() }, '閉じる')),
    el('div', { class: 'sheet-body' },
      field('投稿のURL（なくても可）', el('div', { class: 'row' }, urlInput, pasteBtn)),
      draft.url && !isNew && el('a', { class: 'btn', href: draft.url, target: '_blank', rel: 'noopener' }, sourceLabel(draft.url) + 'で投稿を見る'),
      el('div', { class: 'field' }, el('span', { class: 'label' }, '写真'),
        cropper.el,
        el('div', { class: 'row2' }, el('button', { type: 'button', class: 'btn', onClick: () => photoInput.click() }, '写真を選ぶ'), photoClear),
        photoInput),
      field('名前', nameInput),
      el('div', { class: 'field' }, el('span', { class: 'label' }, '種類'), typeChips),
      el('div', { class: 'field' }, el('span', { class: 'label' }, 'ジャンル'), genreBox),
      el('div', { class: 'field' }, el('span', { class: 'label' }, '地域'),
        recentPrefs.childElementCount ? el('div', { class: 'sub' }, '最近使った地域') : null, recentPrefs,
        prefSelect, cityInput, cityList),
      field('住所', addressInput), mapLink,
      el('details', { class: 'detect', open: isNew || Boolean(draft.text) },
        el('summary', {}, 'スクショ・投稿文から、自動で入れる'),
        el('p', { class: 'sub' }, '住所の写ったスクショを選ぶか、投稿文・コメントを貼り付けてください。'),
        el('div', { class: 'row2' }, ocrBtn, detectBtn), fileInput, ocrStatus,
        caption),
      el('div', { class: 'field' }, el('span', { class: 'label' }, '状態'), statusChips, pinChip),
      dateField,
      field('メモ', memo),
    ),
    el('div', { class: 'sheet-foot' },
      !isNew && el('button', { type: 'button', class: 'btn danger', onClick: del }, '削除'),
      el('button', { type: 'button', class: 'primary', onClick: save }, '保存')),
  );
  refreshMap();
  drawPhoto();
  dlg.showModal();
}

// ---- 共有メニューから届いたとき --------------------------------------
function ocrProgressText({ stage, progress, index, total }) {
  const n = total > 1 ? `（${index + 1}/${total}枚目）` : '';
  return stage === 'read'
    ? `文字を読み取っています${n} ${Math.round((progress || 0) * 100)}%`
    : `準備しています${n}（初回は部品の読み込みに時間がかかります）…`;
}

// 読み取った・貼られた文章から分かったことを、まだ空の項目に入れる。標準の地域のままなら、見つかった地域に直す。
function applyDetected(place, r) {
  const got = [];
  if (r.name && !place.name) { place.name = r.name; got.push('名前'); }
  if (r.genre && !place.genre) { place.genre = r.genre; place.type = r.type; got.push('ジャンル'); }
  if (r.pref && (!place.pref || place.pref === defaultPref())) {
    if (place.pref !== r.pref) got.push('地域');
    place.pref = r.pref;
  }
  if (r.pref && place.pref === r.pref && r.city && !place.city) place.city = r.city;
  if (r.address && !place.address) { place.address = r.address; got.push('住所'); }
  return got;
}

async function readScreenshots(place, files, dropped) {
  const open = { label: '確認する', run: () => openSheet(place.id) };
  toast('スクショの文字を読み取っています…', null, { sticky: true });
  let text;
  try {
    text = cleanOcrText(await recognizeAll(getOcr(), files, p => toast(ocrProgressText(p), null, { sticky: true })));
  } catch (err) {
    toast(`${err.message || '読み取れませんでした。'}（場所は保存済みです）`, { label: '開く', run: open.run });
    return;
  }
  const fresh = places.find(p => p.id === place.id) || place;
  const got = text ? applyDetected(fresh, detectFromText(text)) : [];
  if (text) fresh.text = [fresh.text, text].filter(Boolean).join('\n\n').slice(0, 3000);
  persist(fresh);
  render();
  const extra = dropped > 0 ? `（画像は5枚まで。${dropped}枚は読んでいません）` : '';
  toast(!text ? `文字が見つかりませんでした。${extra}`
    : got.length ? `スクショから${got.join('・')}を読み取りました。${extra}`
    : `文字は読み取れましたが、地域やジャンルは分かりませんでした。${extra}`, open);
}

const RECENT_MS = 10 * 60 * 1000; // 続けて共有したとき、前の場所に足すか聞く時間

// 続けて共有されたとき：前の場所に足すか、新しい場所にするかを聞く。足すなら true。
function askAddToLast(lastPlace) {
  return new Promise(resolve => {
    const dlg = $('sheet');
    dlg.dataset.kind = 'choose';
    let answer = false;
    const pick = v => { answer = v; dlg.close(); };
    dlg.replaceChildren(
      el('div', { class: 'sheet-head' }, el('strong', {}, '続けて共有されました')),
      el('div', { class: 'sheet-body' },
        el('p', { class: 'sub' }, `さっき保存した「${displayName(lastPlace)}」の続きですか？ 同じお店のURL・カバー画像・お店情報の画像を、続けて共有したときは「足す」を選んでください。`),
        el('button', { type: 'button', class: 'primary', onClick: () => pick(true) }, '前の場所に足す'),
        el('button', { type: 'button', class: 'btn', onClick: () => pick(false) }, '新しい場所として保存')),
    );
    dlg.addEventListener('close', () => resolve(answer), { once: true });
    dlg.showModal();
  });
}

// 共有された画像を、カバー画像にするか、文字の読み取りだけに使うかを聞く。カバーにするなら true。
function askCover(file) {
  return new Promise(resolve => {
    const dlg = $('sheet');
    dlg.dataset.kind = 'choose';
    let answer = false;
    const pick = v => { answer = v; dlg.close(); };
    const url = URL.createObjectURL(file);
    const img = el('img', { class: 'plain', src: url, alt: '' });
    dlg.replaceChildren(
      el('div', { class: 'sheet-head' }, el('strong', {}, 'この画像は？')),
      el('div', { class: 'sheet-body' },
        el('div', { class: 'crop-frame choose-prev' }, img),
        el('p', { class: 'sub' }, 'どちらの場合も、画像の中の文字は読み取ります。カバー画像は、あとから変えられます。'),
        el('button', { type: 'button', class: 'primary', onClick: () => pick(true) }, 'カバー画像にする'),
        el('button', { type: 'button', class: 'btn', onClick: () => pick(false) }, '文字の読み取りだけ（カバー画像にしない）')),
    );
    dlg.addEventListener('close', () => { URL.revokeObjectURL(url); resolve(answer); }, { once: true });
    dlg.showModal();
  });
}

async function handleShared(shared) {
  const now = Date.now();
  const last = store.getSetting('lastShare', null);
  const lastPlace = last && now - last.at < RECENT_MS ? places.find(p => p.id === last.id) : null;
  const lastType = store.getSetting('lastType', 'shop');
  let place;
  let created = false;
  let duplicate = false;
  const dup = shared.url ? places.find(p => p.url && urlKey(p.url) === urlKey(shared.url)) : null;
  if (dup) {
    place = dup; duplicate = true;
  } else {
    // 前の場所に足せるのは、URLが重ならないとき（別の投稿のURLどうしなら、聞かずに新しい場所）
    const maybeSame = lastPlace && !(shared.url && lastPlace.url);
    if (maybeSame && await askAddToLast(lastPlace)) {
      place = lastPlace;
      if (shared.url && !place.url) place.url = shared.url;
    } else {
      place = newPlace({ url: shared.url || '', type: lastType });
      created = true;
    }
  }
  applyDetected(place, detectFromText(`${shared.title}\n${shared.text}`));
  if (shared.files.length && !place.photo && await askCover(shared.files[0])) {
    try { Object.assign(place, await makePhoto(shared.files[0])); } catch { /* 写真にできなくても、保存と読み取りは続ける */ }
  }
  persist(place);
  store.setSetting('lastShare', { id: place.id, at: now });
  render();
  if (shared.files.length) { await readScreenshots(place, shared.files, shared.dropped); return; }
  if (duplicate) toast('この投稿はもう保存されています。', { label: '開く', run: () => openSheet(place.id) });
  else toast(created ? '保存しました（未整理）' : '前の場所に足しました');
}

async function takeShare() {
  const params = new URLSearchParams(location.search);
  let shared = null;
  if (params.has('share')) {
    // 共有メニュー経由（service worker が一時置き場に入れたもの）
    try { shared = await takeSharedInbox(caches, new URL('./', location.href).href); } catch { shared = null; }
    history.replaceState(null, '', location.pathname);
    if (!shared || (!shared.url && !shared.files.length)) {
      toast('共有された内容にURLもスクショも見つかりませんでした。');
      return;
    }
  } else {
    // URL付きで直接開かれたとき（?url= / ?text=）
    const direct = parseShareParams(location.search);
    if (!direct) return;
    history.replaceState(null, '', location.pathname);
    shared = { ...direct, files: [], dropped: 0 };
  }
  await handleShared(shared);
}

// ---- 閲覧専用（ログインなしで見る側） ------------------------------------
function openViewSheet(id) {
  const place = places.find(p => p.id === id);
  if (!place) return;
  const dlg = $('sheet');
  dlg.dataset.kind = 'view';
  const gc = genreColor(place.genre);
  const area = [place.pref, normalizeCity(place.city)].filter(Boolean).join(' ');
  const map = mapsUrl(place);
  const row = (label, value) => value ? [el('dt', {}, label), el('dd', {}, value)] : [];
  let cover = null;
  if (place.photo) {
    const img = el('img', { class: 'crop-img', src: place.photo, alt: '' });
    applyCrop(img, place.photoCrop);
    cover = el('div', { class: 'crop-frame' }, img);
  }
  const ev = place.type === 'event' ? place.eventDate : '';
  const body = el('div', { class: 'view-detail' },
    cover,
    el('span', { class: 'tag' }, place.genre || typeInfo(place.type).label),
    el('h2', { style: `color:${gc.fg}` }, displayName(place)),
    el('dl', {},
      ...row('地域', area), ...row('住所', place.address), ...row('開催日', ev),
      ...row('状態', place.status === 'went' ? '行った' : '行きたい'), ...row('メモ', place.memo)),
    el('div', { class: 'links' },
      map && el('a', { class: 'btn', href: map, target: '_blank', rel: 'noopener' }, 'Googleマップで開く'),
      place.url && el('a', { class: 'btn', href: place.url, target: '_blank', rel: 'noopener' }, sourceLabel(place.url) + 'で投稿を見る')),
  );
  dlg.replaceChildren(
    el('div', { class: 'sheet-head' }, el('strong', {}, typeInfo(place.type).label), el('button', { type: 'button', class: 'btn', onClick: () => dlg.close() }, '閉じる')),
    el('div', { class: 'sheet-body' }, body));
  dlg.showModal();
}

async function startViewer(token) {
  document.body.classList.add('viewer');
  for (const id of ['addBtn', 'shareBtn', 'backupBtn']) $(id).hidden = true;
  store = {
    kind: 'view', groupId: '', load: () => places, getSetting: (_k, d) => d, setSetting() {}, save() {}, remove() {},
    exportJson: () => '', importJson: () => 0,
  };
  places = [];
  const banner = $('viewBanner');
  banner.hidden = false;
  banner.textContent = '読み込んでいます…';
  render();
  try {
    const backend = await getBackend();
    backend.watchView(token, v => {
      places = v.places;
      banner.textContent = v.exists ? `閲覧専用：${v.name}（見るだけです。編集はできません）` : 'このリンクは無効になったか、まちがっているようです。送ってくれた友達に、確かめてください。';
      render();
    }, () => { banner.textContent = '読み込めませんでした。通信状態をご確認ください。'; });
  } catch { banner.textContent = '読み込めませんでした。通信状態をご確認ください。'; }
}

// ---- バックアップ ----------------------------------------------
function openBackup() {
  const dlg = $('sheet');
  dlg.dataset.kind = 'backup';
  const area = el('textarea', { rows: 8, readOnly: true }, store.exportJson());
  const importArea = el('textarea', { rows: 5, placeholder: 'バックアップの文章をここに貼り付け' });
  dlg.replaceChildren(
    el('div', { class: 'sheet-head' }, el('strong', {}, 'バックアップ'), el('button', { type: 'button', class: 'btn', onClick: () => dlg.close() }, '閉じる')),
    el('div', { class: 'sheet-body' },
      el('p', { class: 'sub' }, 'いまは、この端末の中だけに保存しています。機種変更の前などに、下の文章をコピーして保管してください。'),
      el('div', { class: 'field' }, el('span', { class: 'label' }, '書き出し'), area,
        el('button', { type: 'button', class: 'btn', onClick: async () => { try { await navigator.clipboard.writeText(area.value); toast('コピーしました。'); } catch { area.select(); toast('選択しました。コピーしてください。'); } } }, 'コピー')),
      el('div', { class: 'field' }, el('span', { class: 'label' }, '読み込み'), importArea,
        el('button', { type: 'button', class: 'btn', onClick: () => {
          try { const n = store.importJson(importArea.value); reload(); dlg.close(); render(); toast(`${n}件を追加しました。`); }
          catch { toast('読み込めませんでした。コピーした文章をそのまま貼ってください。'); }
        } }, '読み込む')),
    ),
  );
  dlg.showModal();
}

// ---- 友達との共有 -----------------------------------------------------
let lastSyncError = 0;
function onSyncError(e) {
  if (Date.now() - lastSyncError < 15000) return; // 同じお知らせを続けて出さない
  lastSyncError = Date.now();
  toast(e && e.code === 'permission-denied'
    ? '共有リストを読み書きできません。参加していないか、Firebaseのルール設定がまだかもしれません。'
    : 'うまく同期できませんでした。通信状態をご確認ください。（保存した内容は、つながったときに送られます）');
}

async function getBackend() {
  session.backend ??= globalThis.__placeSaverBackend || (await import('./backend.mjs')).createBackend();
  return session.backend;
}

// ログインの状態と、保存している共有リストから、使う保存先を決める。
function attachStore() {
  const gid = localStore.getSetting('groupId', '');
  const want = session.user && gid ? gid : '';
  if (store.kind === 'cloud' && store.groupId === want) return;
  if (store.kind === 'cloud') store.stop();
  if (want) {
    store = createCloudStore({
      backend: session.backend, local: localStore, groupId: want, onError: onSyncError,
      onChange: () => { places = store.load(); render(); refreshShareSheet(); },
    });
    store.start();
  } else {
    store = localStore;
  }
  places = store.load();
}

// ログインの状態を見張り始める（最初の結果が届くまで待つ。電波が悪くても6秒で先へ進む）。
function connectCloud() {
  session.connecting ??= (async () => {
    const backend = await getBackend();
    await new Promise(resolve => {
      const timer = setTimeout(resolve, 6000);
      backend.watchAuth(user => {
        session.user = user;
        attachStore();
        render();
        refreshShareSheet();
        clearTimeout(timer);
        resolve();
      }, () => { clearTimeout(timer); resolve(); });
    });
  })().catch(err => { session.connecting = null; throw err; });
  return session.connecting;
}

function refreshShareSheet() {
  const dlg = $('sheet');
  if (dlg.open && dlg.dataset.kind === 'share') openShare();
}

// この端末のリストを、共有リストへ移す（同じ投稿は入れない）。
async function migrateLocal() {
  await store.whenReady();
  const uid = session.user.uid;
  const list = placesToMigrate(localStore.load(), store.load(), urlKey);
  for (const p of list) store.save(withPinned({ ...p, addedBy: p.addedBy || uid, addedByName: p.addedByName || myName() }, uid, Boolean(p.pinned)));
  places = store.load();
  return list.length;
}

async function enterGroup(groupId, { migrate }) {
  localStore.setSetting('groupId', groupId);
  attachStore();
  await store.whenReady();
  const moved = migrate ? await migrateLocal() : 0;
  places = store.load();
  render();
  toast(moved ? `共有リストに入りました。この端末の${moved}件も入れました。` : '共有リストに入りました。');
}

async function shareAction(fn) {
  if (sharing.busy) return;
  sharing.busy = true;
  try { await fn(); } catch (err) {
    if (err && (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request')) toast('ログインをやめました。');
    else if (err && err.code === 'permission-denied') toast('共有の許可がまだ設定されていないようです。Firebaseのルール設定が必要です（READMEの「共有の準備」をご覧ください）。');
    else toast(err?.message || '操作できませんでした。通信状態をご確認ください。');
  } finally { sharing.busy = false; refreshShareSheet(); }
}

// 閲覧専用リンク（ログインなしで、見るだけ）の操作欄。
function viewSection() {
  const token = store.group?.viewToken;
  const label = el('span', { class: 'label head' }, '閲覧専用リンク（友達はログイン不要）');
  if (!token) {
    return el('div', { class: 'field' }, label,
      el('p', { class: 'sub' }, '友達が、ログインなしで、見るだけのリンクを作ります。編集はできません。ピン留めは見えません。'),
      el('button', { type: 'button', class: 'btn', disabled: sharing.busy, onClick: () => shareAction(async () => {
        await store.enableView();
        toast('閲覧専用リンクを作りました。');
      }) }, '閲覧専用リンクを作る'));
  }
  const link = `${location.origin}${location.pathname}?view=${token}`;
  return el('div', { class: 'field' }, label,
    el('p', { class: 'sub' }, 'リンクを知っている人は、誰でも見られます（住所やメモも見えます）。送る相手にご注意ください。見せたくなくなったら、リンクを無効にできます。'),
    el('input', { type: 'text', readOnly: true, value: link, onFocus: e => e.target.select() }),
    el('div', { class: 'row2' },
      el('button', { type: 'button', class: 'btn', onClick: async () => { try { await navigator.clipboard.writeText(link); toast('リンクをコピーしました。'); } catch { toast('コピーできませんでした。リンクを長押ししてコピーしてください。'); } } }, 'リンクをコピー'),
      navigator.share ? el('button', { type: 'button', class: 'btn', onClick: () => navigator.share({ title: 'Place Saver', text: '行きたい場所のリストです（見るだけ）', url: link }).catch(() => {}) }, '送る…') : el('span')),
    el('button', { type: 'button', class: 'btn danger', disabled: sharing.busy, onClick: () => shareAction(async () => {
      if (!confirm('閲覧専用リンクを無効にしますか？\n友達は見られなくなります。あとで、新しいリンクを作れます。')) return;
      await store.disableView();
      toast('リンクを無効にしました。');
    }) }, 'このリンクを無効にする'));
}

function openShare(opts = {}) {
  const dlg = $('sheet');
  if (opts.joinCode) sharing.joinCode = opts.joinCode;
  dlg.dataset.kind = 'share';
  const head = el('div', { class: 'sheet-head' }, el('strong', {}, '友達と共有'),
    el('button', { type: 'button', class: 'btn', onClick: () => dlg.close() }, '閉じる'));
  const show = (...body) => {
    dlg.replaceChildren(head, el('div', { class: 'sheet-body' }, ...body));
    if (!dlg.open) dlg.showModal();
  };

  if (!session.user && !session.connecting) {
    show(el('p', { class: 'sub' }, '読み込んでいます…'));
    connectCloud().catch(() => show(el('p', { class: 'note' }, '共有の部品を読み込めませんでした。通信状態をご確認ください。')));
    return;
  }
  if (!session.user) {
    show(
      el('p', {}, 'Googleでログインすると、友達と同じ「行きたい場所」のリストを見たり、足したりできます。'),
      sharing.joinCode && el('p', { class: 'note' }, '招待を受け取りました。ログインすると、参加の画面に進みます。'),
      el('button', { type: 'button', class: 'primary', disabled: sharing.busy, onClick: () => shareAction(async () => { await (await getBackend()).login(); }) }, 'Googleでログイン'),
      el('p', { class: 'sub' }, '共有しない場合は、いままでどおり、この端末の中だけに保存されます。'),
    );
    return;
  }

  const user = session.user;
  const nameInput = el('input', { type: 'text', value: myName(), placeholder: '友達に表示される名前', maxLength: 20,
    onChange: e => localStore.setSetting('myName', e.target.value.trim()) });

  if (store.kind === 'cloud') {
    const g = store.group;
    const link = `${location.origin}${location.pathname}?join=${store.groupId}`;
    const names = g ? Object.values(g.memberNames || {}).join('、') : '';
    show(
      el('div', { class: 'field' }, el('span', { class: 'label' }, '共有リスト'),
        el('strong', {}, g?.name || '…'),
        el('span', { class: 'sub' }, g ? `${g.members.length}人：${names}` : '読み込んでいます…')),
      el('div', { class: 'field' }, el('span', { class: 'label head' }, '友達を招待する'),
        el('p', { class: 'sub' }, 'このリンクを友達に送ってください。開いてログインすると、参加できます。'),
        el('input', { type: 'text', readOnly: true, value: link, onFocus: e => e.target.select() }),
        el('div', { class: 'row2' },
          el('button', { type: 'button', class: 'btn', onClick: async () => { try { await navigator.clipboard.writeText(link); toast('リンクをコピーしました。'); } catch { toast('コピーできませんでした。リンクを長押ししてコピーしてください。'); } } }, 'リンクをコピー'),
          navigator.share ? el('button', { type: 'button', class: 'btn', onClick: () => navigator.share({ title: 'Place Saver', text: `「${g?.name || '行きたい場所'}」に参加してね`, url: link }).catch(() => {}) }, '送る…') : el('span')),
        el('p', { class: 'sub' }, '招待コード：' + store.groupId)),
      field('友達に表示される名前', nameInput),
      viewSection(),
      el('div', { class: 'field' }, el('span', { class: 'label' }, 'その他'),
        el('button', { type: 'button', class: 'btn', disabled: sharing.busy, onClick: () => shareAction(async () => {
          if (!confirm('共有をやめますか？\n共有リストの内容は、この端末にコピーを残します。友達のリストには影響しません。')) return;
          const gid = store.groupId;
          const uid = session.user.uid;
          // 共有リストの内容を、この端末用の形（自分のピン留めだけ）にして残す。
          const copy = store.load().map(({ pinnedBy, ...p }) => ({ ...p, pinned: (pinnedBy || []).includes(uid) }));
          await (await getBackend()).leaveGroup(gid);
          localStore.setSetting('groupId', '');
          attachStore();
          localStore.importJson(JSON.stringify({ places: copy }));
          places = store.load();
          render();
          toast('共有をやめました。いまのリストは、この端末に残してあります。');
        }) }, '共有をやめる（この端末にコピーを残す）'),
        el('button', { type: 'button', class: 'btn', onClick: () => shareAction(async () => { await (await getBackend()).logout(); toast('ログアウトしました。'); }) }, `ログアウト（${user.name}）`)),
    );
    return;
  }

  const localCount = localStore.load().length;
  const migrate = el('input', { type: 'checkbox', checked: true });
  const groupName = el('input', { type: 'text', value: 'みんなの行きたい場所', maxLength: 30 });
  const code = el('input', { type: 'text', value: sharing.joinCode, placeholder: '招待リンクまたはコード', onInput: e => { sharing.joinCode = e.target.value; } });
  show(
    el('p', { class: 'sub' }, `${user.name} でログイン中`),
    field('友達に表示される名前', nameInput),
    localCount > 0 && el('label', { class: 'check' }, migrate, `この端末の保存済み${localCount}件も、共有リストに入れる`),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '新しい共有リストを作る'),
      groupName,
      el('button', { type: 'button', class: 'primary', disabled: sharing.busy, onClick: () => shareAction(async () => {
        localStore.setSetting('myName', nameInput.value.trim());
        const name = groupName.value.trim() || 'みんなの行きたい場所';
        const id = await (await getBackend()).createGroup({ name, displayName: myName() });
        await enterGroup(id, { migrate: migrate.checked });
      }) }, '作る')),
    el('div', { class: 'field' }, el('span', { class: 'label' }, '友達の共有リストに参加する'),
      code,
      el('button', { type: 'button', class: 'primary', disabled: sharing.busy, onClick: () => shareAction(async () => {
        const id = parseJoinCode(code.value);
        if (!id) { toast('招待リンクまたは招待コードを貼り付けてください。'); return; }
        localStore.setSetting('myName', nameInput.value.trim());
        await (await getBackend()).joinGroup(id, myName());
        sharing.joinCode = '';
        await enterGroup(id, { migrate: migrate.checked });
      }) }, '参加する')),
    el('button', { type: 'button', class: 'link', onClick: () => shareAction(async () => { await (await getBackend()).logout(); }) }, 'ログアウト'),
  );
}

// ---- バージョンと更新の確認 ---------------------------------------
async function checkUpdate() {
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    const latest = await res.json();
    if (String(latest.version) === VERSION) { toast(`最新の版です（v${VERSION}）。`); return; }
    toast(`新しい版（v${latest.version}）があります。`, { label: '更新する', run: async () => {
      try { (await navigator.serviceWorker?.getRegistration())?.update(); } catch { /* 更新できなくても再読み込みする */ }
      location.reload();
    } });
  } catch { toast('更新を確認できませんでした。通信状態をご確認ください。'); }
}
$('versionBtn').textContent = `v${VERSION}（${BUILD_DATE}）`;
$('versionBtn').addEventListener('click', checkUpdate);

// ---- 起動 -------------------------------------------------------
$('addBtn').addEventListener('click', () => openSheet(null));
$('backupBtn').addEventListener('click', openBackup);
$('shareBtn').addEventListener('click', () => openShare());
$('pinFilter').addEventListener('click', () => { filters.pinned = !filters.pinned; render(); });
$('inbox').addEventListener('click', () => { filters.unorganized = !filters.unorganized; render(); });
$('q').addEventListener('input', e => { filters.q = e.target.value; renderList(); });
$('fPref').addEventListener('change', e => { filters.pref = e.target.value; renderList(); });
$('fGenre').addEventListener('change', e => { filters.genre = e.target.value; renderList(); });
$('fStatus').addEventListener('change', e => { filters.status = e.target.value; renderList(); });
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').close(); });

// 招待リンク（?join=…）から開かれたときの招待コード。
const viewParam = new URLSearchParams(location.search).get('view');
const joinParam = new URLSearchParams(location.search).get('join');
if (joinParam) history.replaceState(null, '', location.pathname);

render();
if (viewParam) {
  startViewer(viewParam); // 閲覧専用：ログインも、共有の受け取りも使わない
} else (async () => {
  // 共有リストを使っている人は、先に接続して、届いた共有が二重に保存されないようにする。
  if (localStore.getSetting('groupId', '')) {
    try { await connectCloud(); if (store.kind === 'cloud') await store.whenReady(); places = store.load(); render(); } catch { /* 接続できなければ、この端末のリストで続ける */ }
  }
  await takeShare();
  if (joinParam) openShare({ joinCode: parseJoinCode(joinParam) });
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { type: 'module' }).catch(() => {});
