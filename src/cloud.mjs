// 友達との共有用の保存先。store.mjs と同じ形（load / save / remove / 設定）で使える。
// 保存は画面にすぐ反映し（先に手元を更新）、サーバーへの送信は裏で行う。
// サーバー側の変更は、リアルタイムで手元に届く。

export function createCloudStore({ backend, local, groupId, onChange = () => {}, onError = () => {} }) {
  let cache = [];
  let group = null;
  let ready = false;
  const stops = [];
  let resolveReady;
  const firstSnapshot = new Promise(resolve => { resolveReady = resolve; });

  const store = {
    kind: 'cloud',
    groupId,
    get group() { return group; },
    get ready() { return ready; },
    // 最初の内容が届くまで待つ（電波が悪いときは、待ち時間で打ち切る）。
    whenReady(timeoutMs = 8000) {
      return Promise.race([firstSnapshot, new Promise(resolve => setTimeout(resolve, timeoutMs))]);
    },
    start() {
      stops.push(backend.watchGroup(groupId, g => { group = g; onChange(); }, e => onError(e)));
      stops.push(backend.watchPlaces(groupId, list => {
        cache = list;
        ready = true;
        resolveReady();
        onChange();
      }, e => { resolveReady(); onError(e); }));
    },
    stop() { while (stops.length) { try { stops.pop()(); } catch { /* 解除に失敗しても続ける */ } } },
    load() { return cache; },
    save(place) {
      const i = cache.findIndex(p => p.id === place.id);
      cache = i >= 0 ? cache.map((p, j) => (j === i ? place : p)) : [...cache, place];
      Promise.resolve(backend.savePlace(groupId, place)).catch(onError);
    },
    remove(id) {
      cache = cache.filter(p => p.id !== id);
      Promise.resolve(backend.removePlace(groupId, id)).catch(onError);
    },
    // 端末ごとの設定（最後に使った種類など）は、共有せず、この端末に置く。
    getSetting: (...a) => local.getSetting(...a),
    setSetting: (...a) => local.setSetting(...a),
    exportJson() {
      return JSON.stringify({ app: 'place-saver', version: 1, places: cache }, null, 2);
    },
    importJson(text) {
      const data = JSON.parse(text);
      const incoming = Array.isArray(data) ? data : data.places;
      if (!Array.isArray(incoming)) throw new Error('形式が違います');
      const have = new Set(cache.map(p => p.id));
      let added = 0;
      for (const p of incoming) {
        if (!p || !p.id || !p.url && !p.name) continue;
        if (!have.has(p.id)) added += 1;
        store.save(p);
      }
      return added;
    },
  };
  return store;
}

// この端末の保存済みの場所を、共有リストに移す。同じ投稿（URL）がすでにあれば入れない。
export function placesToMigrate(localPlaces, cloudPlaces, urlKey) {
  const haveIds = new Set(cloudPlaces.map(p => p.id));
  const haveUrls = new Set(cloudPlaces.filter(p => p.url).map(p => urlKey(p.url)));
  return localPlaces.filter(p => !haveIds.has(p.id) && !(p.url && haveUrls.has(urlKey(p.url))));
}

// ピン留めは人ごとの好み。共有の場所には「ピン留めした人の一覧」を持たせ、自分の分だけを切り替える。
export function isPinnedBy(place, uid) {
  return uid ? (place.pinnedBy || []).includes(uid) : Boolean(place.pinned);
}
export function withPinned(place, uid, pinned) {
  if (!uid) return { ...place, pinned };
  const rest = (place.pinnedBy || []).filter(u => u !== uid);
  return { ...place, pinned: false, pinnedBy: pinned ? [...rest, uid] : rest };
}
