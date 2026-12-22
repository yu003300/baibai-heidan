# 倍々兵団

広告でよく見る「数が増える」兵隊ゲームを、実際に遊べるようにした3Dブラウザゲーム。突撃・防衛・大砲の3種類。
ビルドは不要で、`index.html` をそのまま配信すれば動く。

## 公開(GitHub Pages)
Settings → Pages → Source を「Deploy from a branch」、ブランチを `main` / `/(root)` にして Save。

更新したら `index.html` の `?v=` の数字を1つ上げる(古いファイルがブラウザに残って、新旧が混ざるのを防ぐ)。`vendor/firebase.min.js` を替えたときは `js/cloud.js` の数字も上げる。

## Googleログインと記録の保存(Firebase)
1. Firebaseでプロジェクトとウェブアプリを作り、`firebaseConfig` の中身を `js/config.js` の `BB.firebase` に書く。
2. Authentication で Google を有効にし、「承認済みドメイン」に公開先(`<ユーザー名>.github.io`)を足す。
   続けて Google Cloud の「認証情報」で Web client を開き、「承認済みのリダイレクトURI」に公開先のURLを足して、クライアントIDを `clientId` に書く。
3. Firestore を作り、`firestore.rules` の中身をルールとして公開する。
4. `js/config.js` の `BB.login` を `true` にする。

`BB.login` が `false`(または `BB.firebase` が `null`)のあいだは、ログインなし(遊んだブラウザに保存)で動く。

## 中身
- `js/save.js` 記録の保存と、複数の端末の分を合わせる処理
- `js/cloud.js` Googleログインと Firestore
- `js/mode_run.js` `mode_shoot.js` `mode_cannon.js` 3つの戦場
- `js/pets.js` 防衛の動物。強さと技、何面でだれが来るか(`LINE`)。威力や順番を変えたら、`mode_shoot.js` の `FORCE` を測り直す
- `vendor/three.min.js` three.js r159(MIT) / `vendor/firebase.min.js` Firebase JS SDK 12.19.0 のうち Auth と Firestore Lite(Apache-2.0)
