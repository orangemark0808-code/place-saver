# place-saver

## 公開の手順（利用者との取り決め）

修正して動作確認ができたら、**プルリクエストを作らずに、`main` へ直接反映して公開する**。
GitHub Pages は `main` から自動で公開されるので、反映すれば公開される。

1. 動作確認を行う（下の「確認手順」）。
2. `main` を取り込んでから、`main` へ直接 push する。

```bash
git fetch origin main
git merge --no-edit origin/main     # 作業用ブランチの場合。mainで直接作業しているなら不要
git push origin HEAD:main
```

3. 反映できなかったときは、**理由をやさしい言葉で利用者に伝える**。専門用語やエラー文をそのまま見せず、
   「何が起きたか」と「利用者にお願いしたいこと」を短く書く。
   - 例（mainが保護されていて直接pushできないとき）：
     「mainに直接反映できませんでした。GitHubの設定で、mainへの直接の書き込みが止められているためです。
     設定を変えていただくか、プルリクエストを作ってマージしていただく必要があります。」
   - 強制push（`--force`）はしない。履歴を書き換えない。

## 確認手順

画面（HTML・CSS・表示まわりのJS）を変更したら、反映前に次を実行する。

```bash
npm test
NODE_PATH=$(npm root -g) node scripts/e2e.mjs
NODE_PATH=$(npm root -g) node scripts/e2e-share.mjs
```

- `e2e.mjs` は Android・iPad（縦・横）・PC の画面サイズで動作確認と撮影を行い、`tests/screenshots/` に保存する（Gitには含めない）。
- 撮影した画像を自分で見て確認し、要点の画像を利用者に送る。
- 利用者は Android・iPad・PC で使っている。実機との細かな差はありうるので、最終確認は利用者に実機でお願いする。
- 画面を変えたら、**バージョン番号を上げる**。`src/version.mjs`（`VERSION` と `BUILD_DATE`）、`version.json`、`index.html` の `?v=`（`styles.css` と `main.mjs`）の3か所を同じ番号にする（`npm test` で揃っているか確認される）。画面の一番下に表示されるので、利用者が更新を確認できる。反映したら、利用者に「v〇が出ていれば更新済み」と伝える。
- `e2e-share.mjs` は、偽のサーバー（`tests/fake-backend.mjs`）で2人分の共有を確認する。本物のFirebase・ログインは、検証環境では試せない。
- 本物の文字認識（OCR）は外部のCDNから部品を読むため、検証環境では試せない。`e2e.mjs` では認識部分を差し替えて確認している。

## 作りの要点

- 静的サイト（GitHub Pages）。保存先は2種類：端末内（`src/store.mjs`）と、友達との共有（`src/cloud.mjs`＋`src/backend.mjs`、Firebase）。同じ形（load / save / remove / 設定）なので、`main.mjs` は、どちらも同じように扱う。
- 共有の仕組み：グループ（`ps_groups/{id}`）のIDが招待コード。場所は `ps_groups/{id}/places/{placeId}`。ピン留めは人ごと（`pinnedBy`）。Firestoreのルール案は `firestore.rules.proposed`（利用者がFirebase Consoleで設定する。こちらからは設定できない）。
- Firebaseは、レシピサーバーと同じプロジェクト（`my-toolbox-7c6cb`）を使う。
- 中核のロジックは `src/core.mjs`（共有の解釈、地域・ジャンルの判定、地図リンク、絞り込み）。画面は `src/main.mjs`。
- 共有メニューの受け取りは `sw.js` と `src/share.mjs`（POST）。`manifest.webmanifest` の `share_target` と対になっている。
- 新しい場所の地域の標準は大阪府（`DEFAULT_PREF`）。

## デザインの方針（利用者との取り決め）

- 書体と形は **OrangeMania UI** に合わせる（`/mytool` の `journal-editor/style.css` が基準）。本文・見出しは Nunito＋Zen Maru Gothic＋Noto Sans JP、ラベル・件数などの補足は DM Mono。影は使わず、細い線で区切る。角丸は 8 / 12 / 14px。
- 配色は**ターコイズ**（アクセント `#00a896`、文字・見出し `#1b2430`。ボタンの白文字は読みやすい濃い `#00857a` を使う。ジャンルの色とは重ならないUI色にする、背景 白）。**オレンジ系・緑系の色は使わない。緑と黒の組み合わせにもしない。くすんだ色にしない**（鮮やかで澄んだ色）。
- **アイコン（絵文字・記号）は使わず**、文字だけで表す。
- 一覧は、写真を大きく見せるカード（写真がないときは、種類ごとの色）。
- 色・書体は `tests/design.test.mjs` で確認される。色やフォントを変えるときは、利用者に確認してから変える。
