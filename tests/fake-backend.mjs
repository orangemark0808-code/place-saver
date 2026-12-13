// 友達との共有のテスト用の、偽のサーバー（Firebaseの代わり）。
// Node側で状態を持ち、画面側からは page.exposeFunction 経由で使う。
// 本物の Firestore ルール（firestore.rules.proposed）と同じ考え方で、メンバーだけが読み書きできる。

export function createFakeServer() {
  const groups = new Map();
  let seq = 0;
  const fail = (code, message) => Object.assign(new Error(message), { code });
  const need = (uid, id) => {
    const g = groups.get(id);
    if (!g) throw fail('not-found', '招待コードが見つかりません。コードをご確認ください。');
    if (!g.members.includes(uid)) throw fail('permission-denied', '権限がありません。');
    return g;
  };
  const view = g => ({ id: g.id, name: g.name, members: [...g.members], memberNames: { ...g.memberNames }, viewToken: g.viewToken || '' });
  const views = new Map(); // 閲覧専用の写し（合言葉 → 内容）
  const viewNeed = (uid, token) => { const v = views.get(token); if (!v) throw fail('not-found', 'なし'); need(uid, v.groupId); return v; };
  const ops = {
    createGroup(uid, { name, displayName }) {
      const id = `grp${String(++seq).padStart(17, '0')}`;
      groups.set(id, { id, name, members: [uid], memberNames: { [uid]: displayName }, places: new Map() });
      return id;
    },
    joinGroup(uid, id, displayName) {
      const g = groups.get(id);
      if (!g) throw fail('not-found', '招待コードが見つかりません。コードをご確認ください。');
      if (!g.members.includes(uid)) { g.members.push(uid); g.memberNames[uid] = displayName; }
      return view(g);
    },
    leaveGroup(uid, id) {
      const g = need(uid, id);
      g.members = g.members.filter(u => u !== uid);
      delete g.memberNames[uid];
    },
    getGroup(uid, id) { const g = groups.get(id); return g && g.members.includes(uid) ? view(g) : null; },
    listPlaces(uid, id) { return [...need(uid, id).places.values()]; },
    savePlace(uid, id, place) { need(uid, id).places.set(place.id, JSON.parse(JSON.stringify(place))); },
    removePlace(uid, id, placeId) { need(uid, id).places.delete(placeId); },
    enableView(uid, id, name) {
      const g = need(uid, id);
      const token = `view${String(++seq).padStart(16, '0')}`;
      views.set(token, { groupId: id, name, places: new Map() });
      g.viewToken = token;
      return token;
    },
    disableView(uid, id, token) {
      const g = need(uid, id);
      viewNeed(uid, token);
      views.delete(token);
      delete g.viewToken;
    },
    syncViewPlace(uid, token, place) { viewNeed(uid, token).places.set(place.id, JSON.parse(JSON.stringify(place))); },
    removeViewPlace(uid, token, placeId) { viewNeed(uid, token).places.delete(placeId); },
    // ログインなしで読める（合言葉を知っていれば）
    getView(token) { const v = views.get(token); return v ? { exists: true, name: v.name, places: [...v.places.values()] } : { exists: false, name: '', places: [] }; },
  };
  return {
    call(op, ...args) { return ops[op](...args); },
    groups,
  };
}

// 画面側に差し込む、Firebase 版 backend と同じ形の部品。ログイン状態は localStorage に残す（再読み込みでも続く）。
export function fakeBackendInit({ user }) {
  const KEY = 'fake-logged-in';
  let current = localStorage.getItem(KEY) ? user : null;
  const authCallbacks = [];
  const notify = () => authCallbacks.forEach(cb => cb(current));
  const watch = (loader, callback, onError) => {
    let last = '';
    let stopped = false;
    const tick = async () => {
      if (stopped) return;
      try {
        const value = await loader();
        const json = JSON.stringify(value);
        if (json !== last) { last = json; callback(value); }
      } catch (e) { if (!stopped) { stopped = true; onError(e); } }
    };
    tick();
    const timer = setInterval(tick, 150);
    return () => { stopped = true; clearInterval(timer); };
  };
  const uid = () => { if (!current) throw new Error('ログインしてください。'); return current.uid; };
  globalThis.__placeSaverBackend = {
    watchAuth(callback) { authCallbacks.push(callback); setTimeout(() => callback(current), 0); return () => {}; },
    async login() { localStorage.setItem(KEY, '1'); current = user; notify(); },
    async logout() { localStorage.removeItem(KEY); current = null; notify(); },
    createGroup: opts => globalThis.__srv('createGroup', uid(), opts),
    joinGroup: (id, name) => globalThis.__srv('joinGroup', uid(), id, name),
    leaveGroup: id => globalThis.__srv('leaveGroup', uid(), id),
    watchGroup: (id, cb, err) => watch(() => globalThis.__srv('getGroup', uid(), id), cb, err),
    watchPlaces: (id, cb, err) => watch(() => globalThis.__srv('listPlaces', uid(), id), cb, err),
    savePlace: (id, place) => globalThis.__srv('savePlace', uid(), id, place),
    removePlace: (id, pid) => globalThis.__srv('removePlace', uid(), id, pid),
    enableView: (id, name) => globalThis.__srv('enableView', uid(), id, name),
    disableView: (id, token) => globalThis.__srv('disableView', uid(), id, token),
    syncViewPlace: (token, place) => globalThis.__srv('syncViewPlace', uid(), token, place),
    removeViewPlace: (token, pid) => globalThis.__srv('removeViewPlace', uid(), token, pid),
    watchView: (token, cb, err) => watch(() => globalThis.__srv('getView', token), cb, err),
  };
}
