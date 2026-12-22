/* 倍々兵団 — Claudeの外(ふつうのWebサイト)で開いたときの、Googleログインと保存先
   ログインすると Firestore の saves/<本人のID> に記録を置く。読み書きできるのは本人だけ(firestore.rules)。 */
(() => {
  const BB = window.BB, cfg = BB.firebase;
  const C = BB.cloud = { on: !!cfg && BB.login !== false && !window.claude?.use, ready: false, user: null, error: '', onChange() {} };
  const tell = e => { C.error = e || ''; C.onChange(); };
  // LINEなどのアプリ内ブラウザでは、Googleがログインを受け付けない
  const inApp = /\bLine\/|FBA[NV]|Instagram|Twitter/.test(navigator.userAgent);
  const WHY = {
    'auth/popup-blocked': 'ログイン画面がブラウザに止められました。もう一度押すか、設定でポップアップを許可してください。',
    'auth/network-request-failed': '通信できませんでした。電波のよいところで、もう一度押してください。',
    'auth/internal-error': 'Googleのログイン画面を呼び出せませんでした。ページを開き直すか、広告ブロックを切ってみてください。',
    'auth/unauthorized-domain': 'このサイトのアドレスが、Firebaseの「承認済みドメイン」に入っていません。',
    'auth/operation-not-allowed': 'FirebaseでGoogleログインが有効になっていません。',
    'auth/web-storage-unsupported': 'このブラウザではログインを覚えておけません。プライベートブラウズを切って開き直してください。',
  };
  let F, auth, db;

  C.start = async ({ enter, leave }) => {
    try {
      await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'vendor/firebase.min.js'; s.onload = ok; s.onerror = ng; document.head.append(s); });
      F = window.BBFire; const app = F.initializeApp(cfg);
      // 先に部品を読んでおくと、押した瞬間にログイン画面を開ける(遅れるとSafariがポップアップを止める)
      auth = C.auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence, F.inMemoryPersistence], popupRedirectResolver: F.browserPopupRedirectResolver });
      auth.languageCode = 'ja'; db = F.getFirestore(app);
      if (cfg.emulator) { F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); } // 手元での試験用
    } catch (e) { leave(); return tell('ログインの部品を読み込めませんでした。開き直すと直ることがあります。'); }
    F.onAuthStateChanged(auth, u => {
      C.ready = true; C.user = u ? { id: u.uid, mail: u.email || '' } : null;
      if (u) {
        const ref = F.doc(db, 'saves', u.uid);
        enter(u.uid, { get: async () => { const s = await F.getDoc(ref); return { exists: s.exists(), data: () => s.data() }; }, set: d => F.setDoc(ref, d) });
      } else leave();
      tell('');
    });
  };
  C.login = async () => {
    if (inApp) return tell('このアプリの中の画面では、Googleにログインできません。SafariかChromeでこのページを開いてください。');
    if (!C.ready) return tell('準備中です。数秒待って、もう一度押してください。');
    const p = new F.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { C.error = ''; await F.signInWithPopup(auth, p); }
    catch (e) { const c = e && e.code; tell(/popup-closed|cancelled-popup|user-cancelled/.test(c) ? '' : WHY[c] || `ログインできませんでした(${c || '原因不明'})。`); }
  };
  C.logout = async () => { await BB.save.flush(); await F.signOut(auth); };
})();
