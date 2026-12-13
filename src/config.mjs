// Firebase の接続設定（公開しても安全な種類の値。データの守りは firestore.rules の設定で行う）。
// レシピサーバーと同じプロジェクトを使い、データは `ps_groups` という別の置き場に入れる。
export const firebaseConfig = {
  apiKey: 'AIzaSyABS_NRRkZ7tACRYPY3K2uYtSTFwxFMwUU',
  authDomain: 'my-toolbox-7c6cb.firebaseapp.com',
  projectId: 'my-toolbox-7c6cb',
  storageBucket: 'my-toolbox-7c6cb.appspot.com',
  messagingSenderId: '981146031868',
  appId: '1:981146031868:web:5b73490c50499eddaee979',
};
