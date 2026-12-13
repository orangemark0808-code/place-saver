import {
  TYPES, GENRES, STATUSES, PREFECTURES,
  parseShareParams, extractUrl, urlKey, sourceLabel, detectFromText, mapsUrl,
  createPlace, displayName, filterPlaces, isOrganized, usedPrefectures,
  recentValues, usedCities, eventState, typeInfo, normalizeCity, DEFAULT_PREF, cleanOcrText,
} from './core.mjs';
import { createLocalStore } from './store.mjs';
import { createOcr, recognizeAll } from './ocr.mjs';
import { takeSharedInbox } from './share.mjs';

const store = createLocalStore();
const $ = id => document.getElementById(id);
const filters = { type: '', pref: '', genre: '', status: '', q: '', unorganized: false, pinned: false };
const defaultPref = () => store.getSetting('defaultPref', DEFAULT_PREF);
const RECENT_MS = 10 * 60 * 1000; // 続けて共有したものを同じ場所にまとめる時間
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
  if (!sticky) toastTimer = setTimeout(() => { t.hidden = true; }, action ? 7000 : 3500);
}

function reload() { places = store.load(); }
function persist(place) { place.updatedAt = Date.now(); store.save(place); reload(); }

// ---- 一覧 -------------------------------------------------------
function renderTabs() {
  const nav = $('typeTabs');
  const total = places.length;
  const tabs = [{ id: '', label: 'すべて', icon: '' }, ...TYPES];
  nav.replaceChildren(...tabs.map(t => {
    const n = t.id ? places.filter(p => p.type === t.id).length : total;
    return el('button', {
      type: 'button', class: 'tab', 'aria-pressed': String(filters.type === t.id),
      onClick: () => { filters.type = t.id; filters.genre = ''; render(); },
    }, t.icon ? t.icon + ' ' : '', t.label, el('span', { class: 'n' }, n));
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
  inbox.hidden = pending === 0;
  inbox.textContent = filters.unorganized ? '✓ 未整理だけを表示中（もどす）' : `未整理 ${pending}件（地域かジャンルが未入力）`;
  inbox.setAttribute('aria-pressed', String(filters.unorganized));
  const pins = places.filter(p => p.pinned).length;
  const pinBtn = $('pinFilter');
  pinBtn.hidden = pins === 0 && !filters.pinned;
  pinBtn.textContent = `📌 ${pins}`;
  pinBtn.setAttribute('aria-pressed', String(filters.pinned));
  pinBtn.setAttribute('aria-label', filters.pinned ? 'ピン留めだけの表示をやめる' : `ピン留めだけを表示（${pins}件）`);
}

function card(place) {
  const t = typeInfo(place.type);
  const map = mapsUrl(place);
  const area = [place.pref, normalizeCity(place.city)].filter(Boolean).join(' ');
  const ev = eventState(place);
  return el('li', { class: 'card' + (place.status === 'went' ? ' went' : '') + (place.pinned ? ' pinned' : '') },
    el('button', {
      type: 'button', class: 'pin', 'aria-pressed': String(Boolean(place.pinned)),
      'aria-label': place.pinned ? 'ピン留めを外す' : 'ピン留めする',
      onClick: () => { place.pinned = !place.pinned; persist(place); render(); },
    }, '📌'),
    el('button', { type: 'button', class: 'card-main', onClick: () => openSheet(place.id) },
      el('span', { class: 'card-title' }, t.icon + ' ' + displayName(place)),
      el('span', { class: 'card-meta' },
        area ? el('span', { class: 'tag area' }, area) : el('span', { class: 'tag todo' }, '地域 未入力'),
        place.genre ? el('span', { class: 'tag' }, place.genre) : el('span', { class: 'tag todo' }, 'ジャンル 未入力'),
        place.status === 'went' && el('span', { class: 'tag done' }, '行った'),
        ev === 'past' && el('span', { class: 'tag past' }, '終了'),
        place.type === 'event' && place.eventDate && el('span', { class: 'tag' }, place.eventDate),
      ),
      place.memo && el('span', { class: 'card-memo' }, place.memo),
    ),
    el('span', { class: 'card-actions' },
      map && el('a', { class: 'btn small', href: map, target: '_blank', rel: 'noopener' }, '地図'),
      place.url && el('a', { class: 'btn small', href: place.url, target: '_blank', rel: 'noopener' }, sourceLabel(place.url)),
    ),
  );
}

function renderList() {
  const shown = filterPlaces(places, filters);
  $('list').replaceChildren(...shown.map(card));
  $('count').textContent = places.length ? `${shown.length}件を表示` : '';
  const empty = $('empty');
  empty.hidden = shown.length > 0;
  empty.textContent = places.length
    ? '条件に合う場所がありません。絞り込みを変えてみてください。'
    : 'まだ何もありません。インスタの共有メニューから「Place Saver」を選ぶか、右上の「＋ 追加」でURLを貼り付けてください。';
}

function render() {
  renderTabs();
  renderFilters();
  renderList();
  $('storeInfo').textContent = store.kind === 'local' ? 'この端末に保存中' : '';
}

// ---- 詳細・編集 -------------------------------------------------
function chipGroup(items, current, onPick, { allowClear = true } = {}) {
  const wrap = el('div', { class: 'chips' });
  const draw = value => {
    wrap.replaceChildren(...items.map(([id, label]) => el('button', {
      type: 'button', class: 'chip', 'aria-pressed': String(value === id),
      onClick: () => { const next = allowClear && value === id ? '' : id; onPick(next); draw(next); },
    }, label)));
  };
  draw(current);
  wrap.redraw = draw;
  return wrap;
}

function field(label, ...inputs) {
  return el('label', { class: 'field' }, el('span', { class: 'label' }, label), ...inputs);
}

function openSheet(id) {
  const existing = id ? places.find(p => p.id === id) : null;
  const draft = existing
    ? { ...existing }
    : createPlace({ url: '', type: store.getSetting('lastType', 'shop'), pref: defaultPref() });
  const isNew = !existing;
  const dlg = $('sheet');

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
    genreChips = chipGroup(GENRES[draft.type].map(g => [g.id, g.id]), draft.genre, v => { draft.genre = v; });
    genreBox.replaceChildren(genreChips);
  };
  const genreBox = el('div');
  const dateField = field('開催日（終わる日）', el('input', { type: 'date', value: draft.eventDate, onChange: e => { draft.eventDate = e.target.value; } }));
  const typeChips = chipGroup(TYPES.map(t => [t.id, t.icon + ' ' + t.label]), draft.type, v => {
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
  const ocrBtn = el('button', { type: 'button', class: 'btn', onClick: () => fileInput.click() }, '📷 スクショから読み取る');
  const pinChip = chipGroup([['1', '📌 ピン留め']], draft.pinned ? '1' : '', v => { draft.pinned = v === '1'; });

  const save = () => {
    draft.name = draft.name.trim();
    if (!draft.url && !draft.name) { toast('URLか名前のどちらかを入れてください。'); return; }
    if (draft.url) {
      const dup = places.find(p => p.id !== draft.id && p.url && urlKey(p.url) === urlKey(draft.url));
      if (dup) { toast('同じ投稿はもう保存されています。'); dlg.close(); openSheet(dup.id); return; }
    }
    draft.city = normalizeCity(draft.city);
    persist(draft);
    store.setSetting('lastType', draft.type);
    dlg.close();
    render();
    toast('保存しました。');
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

async function handleShared(shared) {
  const now = Date.now();
  const last = store.getSetting('lastShare', null);
  const lastPlace = last && now - last.at < RECENT_MS ? places.find(p => p.id === last.id) : null;
  const lastType = store.getSetting('lastType', 'shop');
  let place;
  let created = false;
  let duplicate = false;
  if (shared.url) {
    const dup = places.find(p => p.url && urlKey(p.url) === urlKey(shared.url));
    if (dup) { place = dup; duplicate = true; }
    else if (lastPlace && !lastPlace.url) { place = lastPlace; place.url = shared.url; } // 先に届いたスクショにURLをつなぐ
    else { place = createPlace({ url: shared.url, type: lastType, pref: defaultPref() }); created = true; }
  } else if (lastPlace) {
    place = lastPlace; // URLのあとにスクショだけ届いたときは、同じ場所に足す
  } else {
    place = createPlace({ url: '', type: lastType, pref: defaultPref() });
    created = true;
  }
  applyDetected(place, detectFromText(`${shared.title}\n${shared.text}`));
  persist(place);
  store.setSetting('lastShare', { id: place.id, at: now });
  render();
  if (shared.files.length) { await readScreenshots(place, shared.files, shared.dropped); return; }
  if (duplicate) toast('この投稿はもう保存されています。', { label: '開く', run: () => openSheet(place.id) });
  else toast(created ? '保存しました（未整理）。' : '追加しました。', { label: '今すぐ整理する', run: () => openSheet(place.id) });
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

// ---- バックアップ ----------------------------------------------
function openBackup() {
  const dlg = $('sheet');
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

// ---- 起動 -------------------------------------------------------
$('addBtn').addEventListener('click', () => openSheet(null));
$('backupBtn').addEventListener('click', openBackup);
$('pinFilter').addEventListener('click', () => { filters.pinned = !filters.pinned; render(); });
$('inbox').addEventListener('click', () => { filters.unorganized = !filters.unorganized; render(); });
$('q').addEventListener('input', e => { filters.q = e.target.value; renderList(); });
$('fPref').addEventListener('change', e => { filters.pref = e.target.value; renderList(); });
$('fGenre').addEventListener('change', e => { filters.genre = e.target.value; renderList(); });
$('fStatus').addEventListener('change', e => { filters.status = e.target.value; renderList(); });
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').close(); });

render();
takeShare();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { type: 'module' }).catch(() => {});
