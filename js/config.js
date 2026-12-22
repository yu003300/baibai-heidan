/* 倍々兵団 — Googleログインの接続先
   Firebaseコンソールの「プロジェクトの設定 → マイアプリ」に出る firebaseConfig の中身をここに書く。
   これは接続先を示す値で、秘密の鍵ではない。記録を守っているのは firestore.rules のほう。
   null のあいだは、ログインなし(このブラウザに保存)で動く。 */
window.BB = window.BB || {};
BB.firebase = {
  apiKey: 'AIzaSyBWwRhU_yQnDYdrth177lm22HWUgT1WkRc',
  authDomain: 'baibai-heidan.firebaseapp.com',
  projectId: 'baibai-heidan',
  messagingSenderId: '633988608578',
  appId: '1:633988608578:web:f1c16d26e24a889a5e73db',
  // Google Cloud の「OAuth 2.0 クライアントID」(Web client)。承認済みのリダイレクトURIに BB.site を登録しておく
  clientId: '633988608578-n5gvoacib8i56u950gsmfunaj7vh3834.apps.googleusercontent.com',
};
// Firebase側の設定(Googleログイン、承認済みドメイン、Firestore)がそろったら true にする。false のあいだはログインボタンを出さない
BB.login = true;
// ブラウザ版の公開先。書くと、Claudeの中の画面に「ブラウザ版へ」の引っ越しリンクが出る
BB.site = 'https://yu003300.github.io/baibai-heidan/';
