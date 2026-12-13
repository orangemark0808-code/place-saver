// Firebase（ログインと Firestore）につなぐ部分。共有を使うときだけ読み込む。
// 画面側は、ここと同じ形の部品（tests/fake-backend.mjs など）に差し替えて動かせる。
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, getFirestore,
  collection, doc, addDoc, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, arrayUnion, arrayRemove, deleteField, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { firebaseConfig } from './config.mjs';

const GROUPS = 'ps_groups';

export function createBackend() {
  const app = initializeApp(firebaseConfig, 'place-saver');
  const auth = getAuth(app);
  let db;
  try {
    // 電波が悪くても、前回までの内容を表示し、保存は後から自動で送る。
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    db = getFirestore(app);
  }
  const me = () => {
    if (!auth.currentUser) throw new Error('ログインしてください。');
    return auth.currentUser.uid;
  };
  const groupDoc = id => doc(db, GROUPS, id);
  const placesOf = id => collection(db, GROUPS, id, 'places');
  const readGroup = (snap) => {
    if (!snap.exists()) return null;
    const d = snap.data();
    return { id: snap.id, name: d.name || '', members: d.members || [], memberNames: d.memberNames || {} };
  };

  return {
    watchAuth: (callback, onError) => onAuthStateChanged(auth, user => callback(user ? { uid: user.uid, name: user.displayName || 'ゲスト' } : null), onError),
    login() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' }); // 別のアカウントが勝手に選ばれないように
      return signInWithPopup(auth, provider);
    },
    logout: () => signOut(auth),

    async createGroup({ name, displayName }) {
      const uid = me();
      const ref = await addDoc(collection(db, GROUPS), {
        name, members: [uid], memberNames: { [uid]: displayName }, createdBy: uid, createdAt: serverTimestamp(),
      });
      return ref.id;
    },
    // 招待コード（グループのID）を知っている人だけが参加できる。
    async joinGroup(groupId, displayName) {
      const uid = me();
      const ref = groupDoc(groupId);
      try {
        const already = await getDoc(ref); // すでに参加済みなら読める
        if (already.exists()) return readGroup(already);
      } catch { /* 未参加は読めない。参加の手続きへ */ }
      try {
        await updateDoc(ref, { members: arrayUnion(uid), [`memberNames.${uid}`]: displayName });
      } catch (e) {
        if (e && e.code === 'not-found') throw new Error('招待コードが見つかりません。コードをご確認ください。');
        throw new Error('参加できませんでした。招待コードと、通信状態をご確認ください。');
      }
      return readGroup(await getDoc(ref));
    },
    async leaveGroup(groupId) {
      const uid = me();
      await updateDoc(groupDoc(groupId), { members: arrayRemove(uid), [`memberNames.${uid}`]: deleteField() });
    },
    watchGroup: (groupId, callback, onError) => onSnapshot(groupDoc(groupId), snap => callback(readGroup(snap)), onError),
    watchPlaces: (groupId, callback, onError) => onSnapshot(placesOf(groupId), snap => callback(snap.docs.map(d => ({ ...d.data(), id: d.id }))), onError),
    savePlace(groupId, place) {
      me();
      return setDoc(doc(placesOf(groupId), place.id), JSON.parse(JSON.stringify(place))); // undefined を取り除く
    },
    removePlace(groupId, id) {
      me();
      return deleteDoc(doc(placesOf(groupId), id));
    },
  };
}
