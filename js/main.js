/* 倍々兵団 — 進行・画面・入力 */
(() => {
  const BB = window.BB, T = THREE, $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const save = BB.save.data, store = BB.save.store; // 保存のしくみは save.js

  const MODES = {
    run: { name: '突撃', hint: '左右になぞって、門を選ぶ', tip: '数を見くらべて、多く増える門をくぐろう',
      up: [['初期兵数', v => `${5 + v} 体`], ['剣の強さ', v => `${100 + v * 7}%`], ['戦利品', v => `${100 + v * 12}%`]] },
    shoot: { name: '防衛', hint: '左右に動いて、撃つ相手を選ぶ', tip: '右の樽は仲間、左の樽は武器と動物。敵も止めよう',
      line: lv => { const q = BB.lineup(lv), n = q.kinds.map(k => BB.PETS[k].name); return `${n[0]} → ${n[1]}${q.fresh ? '(初登場)' : ''} → 切り札 ${n[2]}`; },
      up: [['初期兵数', v => `${6 + v} 人`], ['矢の威力', v => `${100 + v * 10}%`], ['連射', v => `${100 + v * 6}%`]] },
    cannon: { name: '大砲', hint: '左右に動いて、兵を門へ撃ち込む', tip: 'ゲージが満ちたら、指を離して巨兵を放とう',
      up: [['装填の速さ', v => `${100 + v * 6}%`], ['兵の強さ', v => `${100 + v * 10}%`], ['巨兵ゲージ', v => `${100 + v * 12}%`]] },
  };
  const cost = l => Math.round(32 * Math.pow(1.33, l) / 2) * 2;

  // ------------------------------------------------------------ 描画の準備
  const cv = $('view');
  let renderer;
  try { renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', stencil: true }); }
  catch (e) { $('nogl').hidden = false; $('home').hidden = true; return; }
  renderer.outputColorSpace = T.LinearSRGBColorSpace;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, .5, 420);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; };
  addEventListener('resize', size); size();

  const M = BB.M, world = new BB.World(scene), crowds = {}, mk = (k, geo, cap, o) => crowds[k] = new BB.Crowd(scene, geo, cap, o);
  mk('knight', M.knight(), 560); mk('foe', M.foe(), 760); mk('elite', M.elite(), 120); mk('brute', M.brute(), 14, { stride: .5, pace: 5 });
  mk('mini', M.mini(), 1800); mk('miniFoe', M.miniFoe(), 1800);
  mk('barrel', M.barrel(0), 80, { stride: 0 }); mk('barrelG', M.barrel(1), 60, { stride: 0 });
  mk('plaqueB', M.plaque('blue'), 40, { stride: 0 }); mk('plaqueG', M.plaque('gold'), 40, { stride: 0 });
  for (const k in BB.PETS) mk(k, M[k](), 12, { stride: 0, pace: BB.PETS[k].pace });
  mk('cannon', M.cannon(), 2, { stride: 0 }); mk('saw', M.saw(), 24, { stride: 0 });
  mk('coin', new M.Mesher().add(M.cyl(.34, .34, .1, 16), '#ffc526', { rx: 1.571 }).add(M.cyl(.24, .24, .13, 16), '#ffe58a', { rx: 1.571 }).build(), 90, { stride: 0 });
  for (let i = 1; i < 6; i++) mk('bow' + i, M.bowItem(i), 4, { stride: 0 });
  const texts = new BB.Texts(scene, 420, false), topTexts = new BB.Texts(scene, 160, true), bars = new BB.Bars(scene, 24), bolts = new BB.Bolts(scene, 420), fx = new BB.Fx(scene);

  const ctx = {
    scene, world, crowds, texts, topTexts, bars, bolts, fx, toon: BB.toonMat(),
    sfx: k => BB.audio.play(k),
    shake: a => { if (!calm) shakeA = Math.min(1, shakeA + a); },
    slow: (s, d) => { if (!calm) { slowS = s; slowT = d; } },
    toast: s => { if (BB.headless) return; const t = $('toast'); t.textContent = s; t.classList.remove('go'); void t.offsetWidth; t.classList.add('go'); },
    archer: t => { if (!crowds['archer' + t]) mk('archer' + t, M.archer(t), 160); },
    full: on => { $('full').hidden = !on; if (on) { hintOn = false; $('hint').hidden = true; } },
  };
  ctx.archer(0);
  let shakeA = 0, slowS = 1, slowT = 0;

  // ------------------------------------------------------------ 場面
  let mode, group, phase = 'home', input = { x: 0 }, view = null, paused = false, hintOn = false;
  const ups = m => ({ a: save.up[m][0], b: save.up[m][1], c: save.up[m][2] });
  const load = snap => {
    if (group) { scene.remove(group); group.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); }
    fx.clear(); group = new T.Group(); scene.add(group);
    const m = save.mode, lv = save.lv[m]; world.theme(BB.themeFor(m, lv));
    BB.U.uFogR.value.set(...(m === 'cannon' ? [52, 110] : m === 'shoot' ? [44, 92] : [42, 88]));
    mode = new BB.modes[m](ctx, lv, ups(m)); mode.build(group); input.x = 0; ctx.full(false); if (snap) view = null;
  };

  const look = new T.Vector3();
  const camera = dt => {
    const c = mode.camera(), t = { x: c.x, y: c.y, z: -c.d, lx: c.lx, ly: c.ly, lz: -c.ld, h: c.h, off: c.off || 0, ox: 0 };
    if (phase === 'home' && innerWidth >= 900 && cam.aspect > 1.2) { t.off = .06; t.ox = -.17; } // 横長の画面では、左にメニュー・右に戦場
    if (!view) view = t; else { const k = 1 - Math.exp(-(phase === 'play' ? 5.5 : 3) * dt); for (const q in t) view[q] += (t[q] - view[q]) * k; if (mode.id === 'run' && phase === 'play' && mode.t > 1.2) { const e = t.z - view.z; if (Math.abs(e) < 6) { view.z += e * .5; view.lz += (t.lz - view.lz) * .5; } } }
    shakeA = Math.max(0, shakeA - dt * 2.2); const s = shakeA * shakeA * .9, q = performance.now() * .05;
    cam.position.set(view.x + Math.sin(q * 1.7) * s, view.y + Math.sin(q * 2.3) * s, view.z);
    look.set(view.lx + Math.sin(q * 1.3) * s * .5, view.ly, view.lz); cam.lookAt(look);
    const v = 2 * Math.atan(Math.tan(view.h * Math.PI / 360) / cam.aspect) * 180 / Math.PI; cam.fov = BB.clamp(v, 62, 76); cam.setViewOffset(innerWidth, innerHeight, innerWidth * view.ox, innerHeight * view.off, innerWidth, innerHeight); cam.updateMatrixWorld();
  };

  const draw = dt => {
    for (const k in crowds) crowds[k].begin(); texts.begin(); topTexts.begin(); bars.begin(); bolts.begin(); fx.glows.begin();
    fx.draw(topTexts); mode.draw(dt); world.draw(cam, fx.glows, -view.z, dt, BB.U.uTime.value);
    for (const k in crowds) crowds[k].end(); texts.end(); topTexts.end(); bars.end(); bolts.end(); fx.glows.end();
    renderer.render(scene, cam);
  };

  // ------------------------------------------------------------ 画面表示
  const esc = n => String(n), coinSVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#e08a10"/><circle cx="12" cy="11.2" r="9.6" fill="#ffc93c"/><circle cx="12" cy="11.2" r="6.6" fill="#ffe48a"/><path d="M12 7l1.5 2.9 3.2.4-2.3 2.2.6 3.1-3-1.5-3 1.5.6-3.1-2.3-2.2 3.2-.4z" fill="#f0a01c"/></svg>';
  const show = (id, on) => { $(id).hidden = !on; };
  const cache = {}; const put = (id, v) => { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } };

  const home = () => {
    const m = save.mode, D = MODES[m], lv = save.lv[m];
    put('purse', BB.fmt(save.coins)); put('level', 'レベル ' + lv); put('place', world.th.name); put('modeTip', D.line ? D.line(lv) : D.tip);
    $('prev').disabled = lv <= 1; $('next').disabled = lv >= save.best[m];
    for (const b of document.querySelectorAll('#tabs button')) b.setAttribute('aria-selected', String(b.dataset.m === m));
    $('ups').innerHTML = D.up.map(([n, f], i) => { const l = save.up[m][i], c = cost(l); return `<button type="button" id="up${i}" data-i="${i}" class="${save.coins >= c ? 'can' : ''}" aria-label="${n}を強化 ${f(l)}から${f(l + 1)}へ ${c}枚"><b>${n}</b><span class="val">${f(l)}<i>▸</i><em>${f(l + 1)}</em></span><span class="cost">${coinSVG}${BB.fmt(c)}</span></button>`; }).join('');
  };
  const toHome = snap => { phase = 'home'; paused = false; show('hud', false); show('result', false); show('pause', false); show('hint', false); show('home', true); $('toast').classList.remove('go'); BB.audio.mood('home'); load(snap); home(); };

  const begin = () => {
    BB.audio.unlock(); BB.audio.play('horn'); BB.audio.mood('war'); phase = 'play'; paused = false; doneT = 0;
    show('home', false); show('result', false); show('pause', false); show('hud', true); input.x = 0; mode.start();
    const m = save.mode; put('hLevel', `${MODES[m].name} ${save.lv[m]}`); $('hearts').hidden = m !== 'cannon'; hintOn = true; put('hintText', MODES[m].hint); put('hintSub', MODES[m].tip); show('hint', true); hintT = 0;
  };
  let hintT = 0, doneT = 0;

  const finish = () => {
    phase = 'result'; const o = mode.over, m = mode.id, gain = mode.reward(); save.coins += gain;
    const was = mode.lv; if (o.win) { save.best[m] = Math.max(save.best[m], was + 1); if (save.lv[m] === was) save.lv[m] = was + 1; } store();
    show('hud', false); show('hint', false); show('result', true); $('result').className = 'sheet ' + (o.win ? 'win' : 'lose');
    put('rTitle', o.win ? '勝利' : '敗北'); put('rNote', o.note); put('rGo', o.win ? '次のレベルへ' : 'もう一度');
    $('stars').innerHTML = [1, 2, 3].map(i => `<svg viewBox="0 0 48 48" class="${i <= o.stars ? 'on' : ''}" style="animation-delay:${.25 + i * .22}s" aria-hidden="true"><path d="M24 3l6.4 13.4 14.6 1.9-10.7 10.2 2.7 14.6L24 36l-13 7.1 2.7-14.6L3 18.3l14.6-1.9z"/></svg>`).join(''); $('stars').setAttribute('aria-label', `星 ${o.stars} つ`); $('stars').hidden = !o.win;
    BB.audio.mood('home'); BB.audio.play(o.win ? 'win' : 'lose'); if (o.win) for (let i = 0; i < o.stars; i++) setTimeout(() => BB.audio.play('star'), 500 + i * 220);
    const t0 = performance.now(), tick = () => { const k = BB.clamp((performance.now() - t0 - 300) / 700, 0, 1); put('rCoins', '+' + BB.fmt(Math.round(gain * k))); if (k < 1 && phase === 'result') { if (k > 0) BB.audio.play('coin'); requestAnimationFrame(tick); } }; tick();
    // 次に買える強化があれば知らせる
    const c = Math.min(...save.up[m].map(cost)); put('rUp', save.coins >= c ? '強化できます' : `強化まであと ${BB.fmt(c - save.coins)} 枚`); $('rHome').classList.toggle('can', save.coins >= c);
    $('rGo').focus({ preventScroll: true });
  };
  // 途中でやめても、拾った金貨は持ち帰る
  const bank = () => { if (phase === 'play' && !mode.over && mode.coins > 0) { save.coins += Math.round(mode.coins); mode.coins = 0; store(); } };
  const pause = on => { if (phase !== 'play' || mode.over) return; paused = on; show('pause', on); BB.audio.sleep(on); if (on) $('resume').focus({ preventScroll: true }); };

  // ------------------------------------------------------------ 入力
  let pid = null, px = 0, keys = {};
  const reach = () => mode.rangeX * 2 / Math.min(innerWidth, 560) * 1.35;
  cv.addEventListener('pointerdown', e => { BB.audio.unlock(); if (phase !== 'play') return; pid = e.pointerId; px = e.clientX; try { cv.setPointerCapture(pid); } catch (_) { /* 合成イベント */ } });
  cv.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; input.x += (e.clientX - px) * reach(); px = e.clientX; if (hintOn && hintT > .3) { hintOn = false; show('hint', false); } });
  const up = e => { BB.audio.unlock(); if (e.pointerId !== pid) return; pid = null; if (mode.release && phase === 'play' && !paused) mode.release(); };
  // iPhone:画面の端からなぞっても「前のページへ戻る」やルーペが出ないようにする
  cv.addEventListener('touchstart', e => { if (phase === 'play' && e.cancelable) e.preventDefault(); }, { passive: false });
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  addEventListener('keydown', e => {
    keys[e.code] = true;
    if (phase === 'play') { if (e.code === 'Space' && !paused) { mode.release && mode.release(); e.preventDefault(); } if (e.code === 'Escape' || e.code === 'KeyP') pause(!paused); if (/Arrow/.test(e.code)) e.preventDefault(); }
  });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { keys = {}; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (phase === 'play' && !mode.over) pause(true); else BB.audio.sleep(true); } else if (!paused) BB.audio.sleep(false); });

  const click = (id, f, s = 'tap') => $(id).addEventListener('click', e => { BB.audio.unlock(); BB.audio.play(s); f(e); });
  click('go', begin); click('pauseBtn', () => pause(true)); click('resume', () => pause(false)); click('quit', () => { bank(); BB.audio.sleep(false); toHome(true); }); click('retry', () => { bank(); BB.audio.sleep(false); load(true); begin(); });
  click('rGo', () => { load(true); begin(); }); click('rHome', () => toHome(true));
  const setMute = () => { BB.audio.set(!save.mute); for (const b of document.querySelectorAll('.mute')) { b.setAttribute('aria-pressed', String(save.mute)); b.setAttribute('aria-label', save.mute ? '音を出す' : '音を消す'); } };
  for (const b of document.querySelectorAll('.mute')) b.addEventListener('click', () => { BB.audio.unlock(); save.mute = !save.mute; setMute(); store(); BB.audio.play('tap'); }); setMute();
  $('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; BB.audio.unlock(); BB.audio.play('tap'); if (b.dataset.m === save.mode) return; save.mode = b.dataset.m; store(); load(true); home(); });
  const stepLv = k => { const m = save.mode; save.lv[m] = BB.clamp(save.lv[m] + k, 1, save.best[m]); store(); load(true); home(); };
  click('prev', () => stepLv(-1)); click('next', () => stepLv(1));
  $('ups').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; BB.audio.unlock(); const i = +b.dataset.i, a = save.up[save.mode], c = cost(a[i]);
    if (save.coins < c) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); BB.audio.play('hurt'); return; }
    save.coins -= c; a[i]++; store(); BB.audio.play('buy'); load(false); home(); const n = $('up' + i); n.classList.add('got'); n.focus({ preventScroll: true }); fx.sparkle(0, 1, 0, 14, 1, .85, .4, 2);
  });

  // ------------------------------------------------------------ 毎フレーム
  let lastT = 0, slowAvg = 16, frames = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    const real = Math.min(.05, (now - lastT) / 1000 || .016); lastT = now;
    // 端末が重そうなら解像度→影の順に落とす
    if (phase === 'play' && !paused) { slowAvg = slowAvg * .97 + real * 1000 * .03; if (++frames > 90) { if (slowAvg > 26 && dpr > 1.3) { dpr = Math.max(1.25, dpr - .4); size(); frames = 0; slowAvg = 18; } else if (slowAvg > 38 && BB.quality > 0) { BB.quality--; frames = 0; slowAvg = 18; } } }
    if (paused) return;
    let dt = real; if (slowT > 0) { slowT -= real; dt *= slowS; }
    if (phase === 'play') { const v = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0); if (v) { input.x += v * mode.rangeX * 2.3 * real; if (hintOn) { hintOn = false; show('hint', false); } } hintT += real; if (hintOn && hintT > 5) { hintOn = false; show('hint', false); } }
    BB.U.uTime.value += dt;
    const n = dt > .024 ? 2 : 1; for (let i = 0; i < n; i++) mode.update(dt / n, input); fx.update(dt);
    camera(real); draw(dt);
    if (phase === 'play') {
      const h = mode.hud(); put('hGoal', h.label); put('hValue', h.value); put('hCoins', BB.fmt(h.coins)); $('bar').style.transform = `scaleX(${h.prog.toFixed(3)})`;
      if (h.wall !== undefined) { put('wall', String(h.wall)); $('hearts').classList.toggle('low', h.wall <= h.wallMax * .4); $('hearts').classList.toggle('hit', h.flash > .5); }
      if (mode.over) { doneT += real; if (doneT > mode.over.wait) finish(); }
    }
  };

  BB.game = { renderer, get mode() { return mode; }, save, ctx, load, begin, input, store, toHome, home, get phase() { return phase; } };
  // 保存の状態と、アカウント側から届いた記録の反映
  const NOTE = { load: '記録を読み込み中…', busy: '保存中…', ok: '保存ずみ', wait: '通信待ち・あとで保存', local: 'このブラウザに保存', guest: '', deny: 'アカウントに保存できません', none: '記録を保存できません' };
  const note = BB.save.onState = s => { put('sync', NOTE[s]); $('sync').dataset.s = s; };
  BB.save.onData = () => { setMute(); if (phase === 'home') { load(false); home(); } else if (save.mode !== mode.id) { save.mode = mode.id; store(); } };
  note(BB.save.state);
  // Claudeの外で開いたとき:Googleログインの表示
  const cloud = BB.cloud, acct = () => {
    const u = cloud.user; show('gLogin', cloud.on && !u && BB.save.state !== 'load'); show('acct', cloud.on && !!u); show('aLogin', !u); show('aOut', !!u);
    put('aNote', u ? `${u.mail || 'Googleアカウント'} に保存しています。同じアカウントでログインすれば、別の端末でも続きから遊べます。` : 'ログインすると、金貨・強化・レベルがGoogleアカウントに保存され、別の端末でも続きから遊べます。今の記録もそのまま引き継ぎます。');
    put('aErr', cloud.error); show('aErr', !!cloud.error); if (cloud.error && phase === 'home') show('account', true);
  };
  if (cloud.on) {
    let was = null; cloud.onChange = () => { if (cloud.user && !was) show('account', false); was = cloud.user; acct(); }; BB.save.onState = s => { note(s); acct(); };
    const login = () => { cloud.login(); };
    $('gLogin').addEventListener('click', login); $('aLogin').addEventListener('click', login);
    const close = () => { show('account', false); cloud.error = ''; acct(); };
    click('acct', () => { show('account', true); $('aClose').focus({ preventScroll: true }); }); click('aClose', close);
    click('aOut', async () => { $('aOut').disabled = true; try { await cloud.logout(); close(); } finally { $('aOut').disabled = false; } });
  }
  // Claudeの中で開いたとき:ブラウザ版への引っ越しリンク(今の記録を持っていく)
  if (window.claude?.use && BB.site) { const a = $('toSite'), set = () => { a.href = BB.site + '#from=' + BB.save.code(); }; set(); show('toSite', true); for (const e of ['pointerdown', 'focus', 'click']) a.addEventListener(e, set); }
  // 引っ越しリンク(#from=…)で開いたら記録を受け取り、アドレス欄からは消す
  const from = /^#from=([0-9a-z-]+)$/.exec(location.hash); if (from) { const ok = BB.save.accept(from[1]); history.replaceState(null, '', location.pathname + location.search); if (ok) setTimeout(() => ctx.toast('記録を引き継ぎました'), 700); }
  $('purseIcon').innerHTML = coinSVG; $('hudCoin').innerHTML = coinSVG; $('rIcon').innerHTML = coinSVG;
  toHome(true); requestAnimationFrame(frame); BB.save.start();
  if (document.fonts && document.fonts.load) document.fonts.load('92px "Dela Gothic One"', '0123456789+-×÷万億').then(() => BB.rebuildAtlas()).catch(() => {});
})();
