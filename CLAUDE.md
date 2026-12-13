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
```

- `e2e.mjs` は Android・iPad（縦・横）・PC の画面サイズで動作確認と撮影を行い、`tests/screenshots/` に保存する（Gitには含めない）。
- 撮影した画像を自分で見て確認し、要点の画像を利用者に送る。
- 利用者は Android・iPad・PC で使っている。実機との細かな差はありうるので、最終確認は利用者に実機でお願いする。
- 画面を変えたら、`index.html` の `?v=`（`styles.css` と `main.mjs`）の番号を上げる。
- 本物の文字認識（OCR）は外部のCDNから部品を読むため、検証環境では試せない。`e2e.mjs` では認識部分を差し替えて確認している。

## 作りの要点

- 静的サイト（GitHub Pages）。保存先は端末内（`src/store.mjs`）。友達との共有（Firebase）は、同じ形の保存先を追加して切り替える予定。
- 中核のロジックは `src/core.mjs`（共有の解釈、地域・ジャンルの判定、地図リンク、絞り込み）。画面は `src/main.mjs`。
- 共有メニューの受け取りは `sw.js` と `src/share.mjs`（POST）。`manifest.webmanifest` の `share_target` と対になっている。
- 新しい場所の地域の標準は大阪府（`DEFAULT_PREF`）。
