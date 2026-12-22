/* 倍々兵団 — 記録の保存
   原本はアカウント側(Claudeの中では claude の db、外では Googleログイン + Firestore。どちらも本人だけが読み書きできる場所)、
   控えはこのブラウザの localStorage。
   両方が別々に進んでいたら、前回そろえた時点(base)からの増減を足し合わせるので、どちらの分も消えない。 */
(() => {
  const BB = window.BB, KEY = 'baibai-heidan-v1', IDS = ['run', 'shoot', 'cannon'];
  const zero = () => ({ coins: 0, mode: 'run', mute: false, best: { run: 1, shoot: 1, cannon: 1 }, lv: { run: 1, shoot: 1, cannon: 1 }, up: { run: [0, 0, 0], shoot: [0, 0, 0], cannon: [0, 0, 0] } });
  const int = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo;
  // 壊れた値や足りない項目があっても、必ず使える形にそろえる
  const clean = d => {
    const s = zero(); if (!d || typeof d !== 'object') return s;
    s.coins = int(d.coins, 0, 1e15); if (IDS.includes(d.mode)) s.mode = d.mode; s.mute = d.mute === true;
    for (const m of IDS) { s.best[m] = int(d.best?.[m], 1, 1e5); s.lv[m] = int(d.lv?.[m], 1, s.best[m]); for (let i = 0; i < 3; i++) s.up[m][i] = int(d.up?.[m]?.[i], 0, 999); }
    return s;
  };
  const same = (a, b) => JSON.stringify(clean(a)) === JSON.stringify(clean(b));
  const merge = (l, b, c, first) => {
    const s = zero(); s.coins = Math.max(0, c.coins + l.coins - b.coins);
    s.mode = !first || l.mode !== b.mode ? l.mode : c.mode; s.mute = !first || l.mute !== b.mute ? l.mute : c.mute;
    for (const m of IDS) {
      s.best[m] = Math.max(l.best[m], c.best[m]); s.lv[m] = Math.min(s.best[m], l.lv[m] !== b.lv[m] && !(first && c.best[m] > l.best[m]) ? l.lv[m] : c.lv[m]);
      for (let i = 0; i < 3; i++) s.up[m][i] = Math.max(0, c.up[m][i] + l.up[m][i] - b.up[m][i]);
    }
    return s;
  };

  // 引っ越しで受け取った記録 n を s に反映する。もう同じかそれ以上に進んでいれば何もしない(古いリンクを開き直しても増えない)
  const raise = (s, n) => {
    if (IDS.every(m => s.best[m] >= n.best[m] && n.up[m].every((v, i) => s.up[m][i] >= v))) return false;
    s.coins = Math.max(s.coins, n.coins);
    for (const m of IDS) { if (n.best[m] > s.best[m]) s.best[m] = s.lv[m] = n.best[m]; for (let i = 0; i < 3; i++) s.up[m][i] = Math.max(s.up[m][i], n.up[m][i]); }
    return true;
  };

  let disk = null, diskOk = true; try { disk = JSON.parse(localStorage.getItem(KEY)); } catch (e) { diskOk = false; }
  const data = clean(disk);
  // base: 最後にアカウント側とそろえた内容 / sent: 送ったが届いたか未確認の内容 / uid: 誰の記録か / imp: 引っ越しで受け取り、まだアカウントに入れていない記録
  let base = clean(disk?.base), sent = disk?.sent?.w ? { w: String(disk.sent.w), s: clean(disk.sent.s) } : null, uid = typeof disk?.uid === 'string' ? disk.uid : null, imp = disk?.imp ? clean(disk.imp) : null;
  let doc = null, seen = null, first = true, busy = false, again = false, timer = 0, tries = 0, dead = false, gen = 0;
  const S = BB.save = { data, state: 'load', onState() {}, onData() {} };
  const state = s => { if (S.state !== s) { S.state = s; S.onState(s); } };
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...data, base, sent, uid, imp })); diskOk = true; } catch (e) { diskOk = false; } };
  const local = code => { dead = true; S.why = code || ''; state(!diskOk ? 'none' : code && BB.cloud?.on ? 'deny' : 'local'); };

  // アカウント側の内容を取り込む。通信で確かめられていない古い写しは使わない
  const take = snap => {
    if (snap.metadata?.fromCache || snap.metadata?.hasPendingWrites) return false;
    const raw = snap.exists ? snap.data() : null;
    if (raw && !(raw.w && raw.w === seen)) {
      if (sent && raw.w === sent.w) base = sent.s;
      const c = clean(raw), next = merge(clean(data), base, c, first); if (imp) raise(next, imp); imp = null; const changed = !same(next, data);
      seen = raw.w || null; base = c; sent = null; Object.assign(data, next); keep(); if (changed) S.onData();
    }
    if (!raw && imp && raise(data, imp)) { keep(); S.onData(); }
    first = false; return true;
  };

  const push = async () => {
    clearTimeout(timer); timer = 0; if (!doc || dead) return; if (busy) { again = true; return; }
    busy = true; again = false; const g = gen, to = doc; // 途中でログアウトや別の人への切り替えがあったら、続きをしない
    try {
      // 書く直前に読み直し、他の端末の分を上書きしない
      const snap = await to.get(); if (g !== gen) return;
      if (!take(snap)) throw { code: 'unavailable' };
      if (!same(data, base) || !seen) {
        if (!seen && same(data, zero())) { /* まだ遊んでいない */ }
        else {
          state('busy'); const s = clean(data), w = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
          sent = { w, s }; keep(); await to.set({ ...s, w, at: Date.now() }); if (g !== gen) return;
          base = s; seen = w; sent = imp = null; keep();
        }
      }
      tries = 0; state('ok');
    } catch (e) {
      if (g !== gen) return;
      const code = e && e.code;
      if (['invalid_argument', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error', 'quota_exceeded', 'permission-denied', 'invalid-argument', 'not-found', 'failed-precondition'].includes(code)) local(code);
      else { state('wait'); timer = setTimeout(push, Math.min(60, 4 * 2 ** tries++) * 1000 * (.8 + Math.random() * .4)); }
    }
    busy = false; if (again && !dead && !timer) push();
  };

  S.store = () => { keep(); if (doc && !dead) { clearTimeout(timer); timer = setTimeout(push, 350); } else if (!diskOk) state('none'); };
  const slowly = () => setTimeout(() => { if (S.state === 'load') state('wait'); }, 10000);
  const enter = (id, d) => {
    if (uid && uid !== id) { Object.assign(data, zero()); base = zero(); sent = null; S.onData(); } // 別の人の記録とは混ぜない
    gen++; busy = again = dead = false; first = true; seen = null; tries = 0; uid = id; doc = d; keep(); state('load'); return push();
  };
  // ログアウト:記録はアカウントに残る。手元の控えも残し、同じ人が戻ってきたら差分だけを足す
  const leave = () => { gen++; clearTimeout(timer); timer = 0; busy = again = dead = false; doc = null; state(diskOk ? 'guest' : 'none'); };
  S.flush = async () => { if (doc && !dead && !same(data, base)) await push(); };

  S.start = async () => {
    if (BB.cloud?.on) { const slow = slowly(); await BB.cloud.start({ enter: async (id, d) => { await enter(id, d); clearTimeout(slow); }, leave: () => { clearTimeout(slow); leave(); } }); return; }
    const use = n => { try { return Promise.resolve(window.claude?.use?.(n)).catch(() => null); } catch (e) { return Promise.resolve(null); } };
    if (!window.claude?.use) return local();
    const slow = slowly(), [db, user] = await Promise.all([use('db'), use('user')]), id = db && user ? await user.id() : null;
    if (!id) { clearTimeout(slow); return local(); }
    let d; try { d = db.doc(`data/users/${id}/progress`); } catch (e) { clearTimeout(slow); return local(); }
    await enter(id, d); clearTimeout(slow);
    if (!dead) d.onSnapshot(s => { if (busy) { again = true; return; } if (take(s) && !same(data, base)) S.store(); }, () => { /* 監視が切れても、保存のたびに読み直す */ });
  };

  // 引っ越し:今の記録を短い文字にして、別の場所の「倍々兵団」へ渡す
  S.code = () => [data.coins, ...IDS.flatMap(m => [data.best[m], ...data.up[m]])].map(n => n.toString(36)).join('-');
  S.accept = code => {
    const v = String(code).split('-').map(x => parseInt(x, 36)); if (v.length !== 13 || v.some(x => !Number.isFinite(x) || x < 0)) return false;
    const c = zero(); c.coins = v[0]; IDS.forEach((m, i) => { c.best[m] = c.lv[m] = v[1 + i * 4]; c.up[m] = v.slice(2 + i * 4, 5 + i * 4); });
    const n = clean(c), was = clean(data); if (!raise(data, n)) return false;
    // 受け取った分は「ここで稼いだ分」に数えない(アカウント側にもう入っていたら二重になるため)
    imp = n; base.coins = Math.max(0, base.coins + data.coins - was.coins); for (const m of IDS) for (let i = 0; i < 3; i++) base.up[m][i] += data.up[m][i] - was.up[m][i];
    keep(); return true;
  };
  document.addEventListener('visibilitychange', () => { if (!doc || dead) return; if (document.hidden) { if (timer) push(); } else push(); });
  addEventListener('online', () => push());
})();
