/* 倍々兵団 — Claudeの外(ふつうのWebサイト)で開いたときの、Googleログインと保存先
   Googleの画面へ移動し、このページへ直接もどってくる方式。Firebase標準のポップアップは途中で firebaseapp.com を通り、
   iPhoneのSafariがそこでの保存を許さず失敗することがあるため使わない。
   ログインすると Firestore の saves/<本人のID> に記録を置く。読み書きできるのは本人だけ(firestore.rules)。 */
(() => {
  const BB = window.BB, cfg = BB.firebase;
  const C = BB.cloud = { on: !!cfg && BB.login !== false && !window.claude?.use, ready: false, user: null, error: '', onChange() {} };
  const tell = e => { C.error = e || ''; C.onChange(); };
  // LINEなどのアプリ内ブラウザでは、Googleがログインを受け付けない
  const inApp = /\bLine\/|FBA[NV]|Instagram|Twitter/.test(navigator.userAgent);
  const WHY = {
    'auth/network-request-failed': '通信できませんでした。電波のよいところで、もう一度押してください。',
    'auth/operation-not-allowed': 'FirebaseでGoogleログインが有効になっていません。',
  };
  let F, auth, db;

  // ------------------------------------------------------------ Googleとの行き来
  const KEY = 'baibai-heidan-login', hex = b => [...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''), rnd = () => hex(crypto.getRandomValues(new Uint8Array(24)));
  const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  // もどってきた直後なら、結果を受け取ってアドレス欄から消す。出発時の控え(state)と合わないものは使わない
  const back = (() => {
    const q = new URLSearchParams(location.hash.slice(1)); if (!C.on || !q.get('state') || !(q.get('id_token') || q.get('error'))) return null;
    history.replaceState(null, '', location.pathname + location.search);
    let kept = null; try { kept = JSON.parse(localStorage.getItem(KEY)); localStorage.removeItem(KEY); } catch (e) { /* 控えなし */ }
    if (q.get('error')) return { why: q.get('error') === 'access_denied' ? '' : `Googleからエラーが返りました(${q.get('error')})。` };
    return kept && kept.state === q.get('state') ? { token: q.get('id_token'), raw: kept.raw } : { why: 'ログインの確認がとれませんでした。もう一度「Googleで保存」を押してください。' };
  })();
  const finish = async () => {
    const nonce = JSON.parse(atob(back.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).nonce;
    if (nonce !== await sha(back.raw)) throw { code: 'nonce' };
    try { await F.signInWithCredential(auth, new F.OAuthProvider('google.com').credential({ idToken: back.token, rawNonce: back.raw })); }
    catch (e) { if (e.code !== 'auth/missing-or-invalid-nonce') throw e; await F.signInWithCredential(auth, F.GoogleAuthProvider.credential(back.token)); }
  };

  C.start = async ({ enter, leave }) => {
    try {
      await new Promise((ok, ng) => { const s = document.createElement('script'); s.src = 'vendor/firebase.min.js?v=2'; s.onload = ok; s.onerror = ng; document.head.append(s); });
      F = window.BBFire; const app = F.initializeApp(cfg);
      auth = C.auth = F.initializeAuth(app, { persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence, F.inMemoryPersistence] });
      db = F.getFirestore(app);
      if (cfg.emulator) { F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); F.connectFirestoreEmulator(db, '127.0.0.1', 8080); } // 手元での試験用
    } catch (e) { leave(); return tell('ログインの部品を読み込めませんでした。開き直すと直ることがあります。'); }
    let why = back ? back.why || '' : '';
    if (back && back.token) try { await auth.authStateReady(); await finish(); } catch (e) { const c = e && e.code; why = WHY[c] || `ログインできませんでした(${c || '原因不明'})。`; }
    F.onAuthStateChanged(auth, u => {
      C.ready = true; C.user = u ? { id: u.uid, mail: u.email || '' } : null;
      if (u) {
        const ref = F.doc(db, 'saves', u.uid);
        enter(u.uid, { get: async () => { const s = await F.getDoc(ref); return { exists: s.exists(), data: () => s.data() }; }, set: d => F.setDoc(ref, d) });
      } else leave();
      tell(u ? '' : why); why = '';
    });
  };
  C.login = async () => {
    if (inApp) return tell('このアプリの中の画面では、Googleにログインできません。SafariかChromeでこのページを開いてください。');
    const raw = rnd(), state = rnd();
    try { localStorage.setItem(KEY, JSON.stringify({ state, raw })); } catch (e) { return tell('このブラウザは保存が止められているため、ログインできません。SafariのCookieのブロックかプライベートブラウズを切って、開き直してください。'); }
    const site = BB.site && location.href.startsWith(BB.site) ? BB.site : location.origin + location.pathname;
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: cfg.clientId, redirect_uri: site, response_type: 'id_token', scope: 'openid email', state, nonce: await sha(raw), prompt: 'select_account', hl: 'ja' }));
  };
  C.logout = async () => { await BB.save.flush(); await F.signOut(auth); };
})();
