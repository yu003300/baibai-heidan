/* 倍々兵団 — Googleログインの接続先
   Firebaseコンソールの「プロジェクトの設定 → マイアプリ」に出る firebaseConfig の中身をここに書く。
   これは接続先を示す値で、秘密の鍵ではない。記録を守っているのは firestore.rules のほう。
   null のあいだは、ログインなし(このブラウザに保存)で動く。 */
window.BB = window.BB || {};
BB.firebase = null;
// ブラウザ版の公開先。書くと、Claudeの中の画面に「ブラウザ版へ」の引っ越しリンクが出る
BB.site = '';
