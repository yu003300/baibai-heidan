/* 突撃:門を選んで兵を増やし、橋の先の大軍にぶつける */
(() => {
  const BB = window.BB, T = THREE;
  BB.modes = BB.modes || {};
  const HW = 4.3, SPEED = 9, GA = 2.39996;
  const nice = x => x < 12 ? Math.max(1, Math.round(x)) : x < 100 ? Math.round(x / 5) * 5 : x < 1000 ? Math.round(x / 10) * 10 : Math.round(x / 100) * 100;
  const apply = (g, c) => g.op === '+' ? c + g.v : g.op === '-' ? Math.max(0, c - g.v) : g.op === '×' ? c * g.v : Math.ceil(c / g.v);
  const good = g => g.op === '+' || g.op === '×';
  const vis = n => n <= 180 ? Math.ceil(n) : Math.min(330, Math.round(180 + (n - 180) * .2));

  // コースの設計。常に最善の門を選んだ場合の兵数を基準に、敵の数を決める
  // 候補をいくつか作り、レベル相応の規模になったものを採用する
  // レベル1〜50は、自動プレイで1本ずつ走らせて選んだコース。[候補の番号, 上手に走ったとき最後まで残る兵の割合%] の並び
  // (門や鋸の作り方を変えたら、測り直して差し替えること)
  const COURSE = [29,78,28,82,20,69,19,86,1,72,1,82,24,82,4,68,14,80,21,53,29,80,14,68,14,67,1,65,6,53,6,64,24,71,25,83,17,71,17,50,4,71,11,64,3,82,7,75,11,76,21,64,22,72,16,60,21,65,28,70,5,64,18,66,10,87,21,84,27,68,11,95,16,75,26,67,6,76,7,75,7,85,21,63,19,71,27,69,7,65,3,69,2,67,13,80,0,63,6,72];
  const plan = lv => {
    const T0 = 480 * Math.pow(1.09, lv - 1); let pick = null, gap = 1e9;
    if (lv <= 50) return draft(lv, lv * 31 + 5 + COURSE[lv * 2 - 2] * 977, T0, COURSE[lv * 2 - 1] / 100);
    for (let j = 0; j < 24; j++) { const p = draft(lv, lv * 31 + 5 + j * 977, T0, .5), g = Math.abs(Math.log(p.best / T0)); if (g < gap) { gap = g; pick = p; } }
    return pick;
  };
  const draft = (lv, seed, T0, keep) => {
    const r = BB.rng(seed), rows = [];
    const U = Math.round(BB.par(lv)), str = 1 + U * .07; let c = 5 + U, d = 34, bad = 0;
    const n = Math.min(5 + ((lv + 1) >> 1), 10);
    const R = (a, b) => a + (b - a) * r();
    let last = '';
    for (let i = 0; i < n; i++) {
      let kinds = ['clear', 'clear', 'calc'];
      if (lv >= 2) kinds.push('guard', 'calc');
      if (lv >= 3 && i > 1 && !bad) kinds.push('bad', 'calc');
      if (lv >= 4) kinds.push('move', 'guard');
      if (lv === 1) kinds = [['clear', 'clear', 'calc', 'guard', 'calc', 'clear'][i] || 'calc'];
      let k = BB.pick(kinds, r); if (k === last && k !== 'calc') k = 'calc'; last = k; if (k === 'bad') bad = 1;
      const row = { d, k };
      let a, b;
      if (lv === 1 && i === 0) { a = { op: '×', v: 5 }; b = { op: '-', v: 3 }; }
      else if (k === 'clear' || k === 'move') {
        a = r() < .5 ? { op: '×', v: c < 40 && r() < .4 ? 3 : 2 } : { op: '+', v: nice(c * R(.6, 1.2)) };
        b = r() < .5 ? { op: '-', v: nice(c * R(.35, .7)) } : { op: '÷', v: r() < .3 ? 3 : 2 };
        row.move = k === 'move';
      } else if (k === 'calc') {
        const m = r() < .3 ? 3 : 2;
        a = { op: '×', v: m }; b = { op: '+', v: nice(c * (m - 1) * R(.65, 1.4)) };
        if (c > T0 * .5) { a = { op: '+', v: nice(c * R(.2, .5)) }; b = { op: '+', v: nice(c * R(.2, .5)) }; }
      } else if (k === 'bad') { a = { op: '-', v: nice(c * R(.3, .7)) }; b = { op: '÷', v: 2 }; }
      else { // 番兵つき:倍率は高いが、手前で兵を失う
        a = { op: '×', v: r() < .5 ? 3 : 2 }; b = { op: '+', v: nice(c * R(.25, .6)) };
        row.guard = { n: nice(c * R(.2, a.v === 3 ? .75 : .45)) };
      }
      const flip = r() < .5; row.g = flip ? [b, a] : [a, b]; if (row.guard) row.guard.side = flip ? 1 : 0;
      const val = row.g.map((g, s) => apply(g, row.guard && row.guard.side === s ? Math.max(0, c - row.guard.n / str) : c));
      c = Math.max(...val);
      row.best = c;
      if (lv >= 2 && i > 0 && r() < .42 + lv * .035) { row.saw = { x: R(-2.4, 2.4), amp: lv >= 3 ? R(1, 2.6) : R(.4, 1.4), sp: R(1.1, 1.9), two: lv >= 6 && r() < .5 }; }
      row.coin = R(-2.6, 2.6);
      rows.push(row); d += row.guard ? 27 : 24;
    }
    return { rows, best: c, enemy: Math.max(12, nice(c * str * keep * ([.86, .76, .84, .89][lv - 1] || .93))), end: d + 22 };
  };
  BB.runPlan = plan; BB.runApply = apply;

  // ---- 決戦の隊列。横は最大15列、各列の [0] が最前列。dir は 1=味方(奥へ進む) -1=敵
  const COLS = 15, SPAN = 7.5, REACH = .46; // REACH:前線から最前列までの間合い
  const ranks = (list, dir) => {
    const c = Math.min(COLS, list.length), s = [...list].sort((a, b) => a.x - b.x), out = [];
    for (let i = 0; i < c; i++) out.push(s.slice(Math.round(i * s.length / c), Math.round((i + 1) * s.length / c)).sort((a, b) => dir * (b.d - a.d)));
    for (const o of s) { o.jx = BB.rand(-.09, .09); o.jd = BB.rand(-.1, .1); o.at = -1; o.cd = BB.rand(.4); o.kb = 0; o.fl = 0; }
    return out;
  };
  // 倒れて短くなった列へ、いちばん長い列の後ろから回る。だれもいなくなった列は詰める
  const tidy = cols => {
    let lo = 0, hi = 0; cols.forEach((c, i) => { if (c.length < cols[lo].length) lo = i; if (c.length > cols[hi].length) hi = i; });
    if (cols.length && cols[hi].length > cols[lo].length + 1) cols[lo].push(cols[hi].pop());
    else if (cols.length && !cols[lo].length) cols.splice(lo, 1);
  };
  const facing = (cols, x) => { let q = null; for (const c of cols) if (c.length && (!q || Math.abs(c[0].x - x) < Math.abs(q.x - x))) q = c[0]; return q; };
  const lunge = a => a < 0 ? 0 : a < .38 ? -.35 * a : a < .55 ? -.13 + (a - .38) * 2.6 : .31 * (1 - (a - .55) / .45);
  // 斬る動きを進める。振り下ろした瞬間だけ true
  const swing = (o, dt, rest) => {
    if (o.at >= 0) { const b = o.at; o.at += dt / .4; if (o.at >= 1) { o.at = -1; o.cd = BB.rand(.04, .3) + rest; } return b < .5 && (o.at >= .5 || o.at < 0); }
    if ((o.cd -= dt) <= 0) o.at = 0;
    return false;
  };
  const pose = o => o.at >= 0 ? -100 + Math.min(.99, o.at) : o.p;

  BB.modes.run = class {
    constructor(ctx, lv, up) {
      this.ctx = ctx; this.lv = lv; this.id = 'run';
      this.plan = plan(lv);
      this.N = 5 + up.a; this.str = 1 + up.b * .07; this.loot = 1 + up.c * .12;
      this.d = 0; this.x = 0; this.speed = 0; this.state = 'idle'; this.t = 0; this.rangeX = HW - .5; this.coins = 0;
      this.E = this.plan.enemy; this.E0 = this.E; this.peak = this.N;
      this.u = []; this.foes = []; this.pop = 0; this.over = null; this.battle = 0; this.duel = null; this.duelT = 0;
      this.sync(true);
      const nE = vis(this.E), cols = 15;
      for (let i = 0; i < nE; i++) this.foes.push({ x: (i % cols - (cols - 1) / 2) * .52 + BB.rand(-.12, .12), d: this.plan.end + ((i / cols) | 0) * .6 + BB.rand(-.12, .12), p: BB.rand(6.3), l: 1 });
      this.guards = []; this.coinsAt = [];
      for (const w of this.plan.rows) {
        if (w.guard) {
          const g = { row: w, n: w.guard.n, x: w.guard.side ? HW / 2 : -HW / 2, d: w.d - 6.5, u: [] };
          for (let i = 0; i < Math.min(60, g.n); i++) { const q = .38 * Math.sqrt(i); g.u.push({ x: g.x + Math.cos(i * GA) * q, d: g.d + Math.sin(i * GA) * q, p: BB.rand(6.3), at: -1, cd: BB.rand(.3) }); }
          this.guards.push(g);
        }
        for (let i = 0; i < 6; i++) this.coinsAt.push({ x: w.coin + Math.sin(i * .5) * .5, d: w.d + 6 + i * 1.25, on: true });
      }
      this.coinsAt = this.coinsAt.filter(c => c.d < this.plan.end - 14);
    }
    get progress() { return BB.clamp(this.d / (this.plan.end - 10), 0, 1); }

    build(group) {
      const { world, toon } = this.ctx, L = this.plan.end + 46;
      const d0 = -1.72 * 10;
      world.build(group, {
        halfW: HW, decks: [{ x0: -HW, x1: HW, d0, d1: L }],
        merlons: [{ x: -HW - .2, d0, d1: L }, { x: HW + .2, d0, d1: L }],
        walls: [{ x: -HW - .1, d0, d1: L, h: .66 }],
      });
      this.gates = [];
      const pg = BB.M.post(2.7);
      for (const w of this.plan.rows) {
        w.m = w.g.map((g, s) => {
          const wd = w.move ? 2.9 : HW - .25, o = new T.Group(), ok = good(g), big = g.op === '×' && g.v >= 3;
          const mt = BB.gateMat(); mt.uniforms.uW.value = wd;
          const col = !ok ? ['#ff6a5a', '#d3142c'] : big ? ['#ffdc4a', '#f39a12'] : ['#55b4ff', '#1560e0'];
          mt.uniforms.uA.value = BB.v3(col[0]); mt.uniforms.uB.value = BB.v3(col[1]);
          const p = new T.Mesh(new T.PlaneGeometry(wd - .1, 2.15), mt); p.position.y = 1.35; p.renderOrder = 12; o.add(p);
          for (const k of [-1, 1]) { const q = new T.Mesh(pg, toon); q.position.x = k * wd / 2; o.add(q); const sh = new T.Mesh(pg, BB.shadowMat); sh.renderOrder = 2; sh.position.x = q.position.x; o.add(sh); }
          o.position.set((s ? 1 : -1) * HW / 2, 0, -w.d); group.add(o);
          return { o, mt, w: wd, x: o.position.x };
        });
      }
      this.castle = new T.Mesh(BB.M.castle(), BB.toonMat()); this.castle.position.set(0, 0, -(this.plan.end + 20)); group.add(this.castle);
    }

    start() { this.state = 'run'; this.t = 0; } // ホームで待った時間で、鋸や動く門の間合いが変わらないように

    sync(first) {
      const want = this.front ? this.show(0, this.N) : vis(this.N), u = this.u;
      while (u.length < want) {
        const s = u.length ? u[(Math.random() * u.length) | 0] : { x: 0, d: 0 };
        u.push({ x: s.x + BB.rand(-.2, .2), d: s.d + BB.rand(-.2, .2), p: BB.rand(6.3), s: first ? 1 : 0, at: -1, cd: BB.rand(.3) });
      }
      while (u.length > want) this.kill(this.kc ? u.indexOf(this.fall(this.kc, this.fc)) : this.duel ? this.rim(this.duel) : (Math.random() * u.length) | 0);
    }
    kill(i) {
      const u = this.u, o = u[i], { fx, crowds } = this.ctx, x = this.bx + o.x, z = -(this.bd + o.d);
      if (this.state !== 'idle') { fx.ghost(crowds.knight, x, .1, z, .92, 0, 1, this.kc || this.duel ? 1 : 0, this.kc || this.duel ? .3 : .85); if (!this.kc && Math.random() < .4) fx.puff(x, .6, z, 1, .8, .88, 1, .45); }
      u[i] = u[u.length - 1]; u.pop();
    }
    // 兵の座標は、ふだんは隊の中心から、決戦中は橋の上の実際の位置で持つ
    get bx() { return this.kc ? 0 : this.x; }
    get bd() { return this.kc ? 0 : this.d; }
    // 番兵にいちばん近い側の兵
    rim(g) { const u = this.u; if (this.u.length < 2) return 0; let b = 0, bv = 1e9; for (let q = 0; q < 14; q++) { const i = (Math.random() * u.length) | 0, v = Math.hypot(this.x + u[i].x - g.x, this.d + u[i].d - g.d); if (v < bv) { bv = v; b = i; } } return b; }
    lose(n) { this.N = this.N - n < 1e-6 ? 0 : this.N - n; this.sync(); if (this.N <= 0 && !this.over) this.finish(false); }

    finish(win) {
      this.over = { win, wait: win ? 2.4 : 1.3, left: win ? Math.ceil(this.N) : 0, foe: win ? 0 : Math.ceil(this.E), at: this.progress };
      this.over.stars = !win ? 0 : this.N * this.str > this.E0 * .2 ? 3 : this.N * this.str > this.E0 * .08 ? 2 : 1;
      this.over.note = win ? `残り ${BB.fmt(this.N)} 体で城を落とした` : this.state === 'war' ? `敵はあと ${BB.fmt(this.E)} 体だった` : '敵の城に着く前に全滅した';
    }

    update(dt, input) {
      const { fx, sfx, shake } = this.ctx;
      this.t += dt; this.pop = Math.max(0, this.pop - dt * 4);
      if (this.state === 'idle') { this.anim(dt); return; }
      if (this.over) {
        if (this.over.win) this.triumph(dt);
        this.anim(dt); return;
      }
      const R = this.rx || 1, lim = Math.max(.6, HW - .35 - Math.min(R, 2.4));
      const px = this.x, war = this.state === 'war'; this.x = BB.damp(this.x, war ? input.x * .1 : BB.clamp(input.x, -lim, lim), war ? 4 : 16, dt);
      input.x = BB.clamp(input.x, -lim - .3, lim + .3);
      let sp = SPEED + Math.min(3.2, .5 + this.lv * .18);

      // 番兵との小競り合い。隊の手前で受け止められて斬り合う
      // 進む速さと兵の減り方を変えると、その先のノコギリとの間合いがずれて難しさが変わる。長く見せるのはスロー(slow)で行う
      if ((this.duelT -= dt) <= 0) this.duel = null;
      for (const g of this.guards) {
        if (g.n <= 0) continue;
        const dd = g.d - this.d, dx = Math.abs(g.x - this.x), gr = .38 * Math.sqrt(g.u.length), D = this.rd || 1;
        if (dd < 7 && dd > -2) for (const o of g.u) { o.x += BB.clamp(this.x - o.x, -1, 1) * dt * (dx < 2.6 ? 1.6 : .2); o.d -= dt * (dx < 2.6 ? 2 : 0); }
        if (dd < R * 1.1 + gr && dd > -1.5 && dx < R + gr * .8 + .3) {
          if (!g.met) { g.met = 1; this.ctx.slow(.5, 1); shake(.25); sfx('break'); }
          this.duel = g; this.duelT = .25; sp *= .22;
          const k = Math.min(Math.max(26, g.n * 2.2) * dt, g.n, this.N * this.str);
          g.n -= k; const want = Math.min(60, Math.ceil(g.n));
          while (g.u.length > want) { let i = 0; g.u.forEach((o, j) => { if (o.d < g.u[i].d) i = j; }); const o = g.u.splice(i, 1)[0]; fx.ghost(this.ctx.crowds.foe, o.x, .1, -o.d, .95, Math.PI, 1, -1, .3); fx.burst(o.x, .6, -o.d, 2, '#ff4a4a', { speed: 3 }); }
          for (const o of g.u) if (swing(o, dt * 1.5, 0) && Math.random() < .5) fx.flash(o.x, .8, -(o.d - .4), .9, 1, .85, .45, .14);
          for (const o of this.u) if (o.d > D * .25 || o.at >= 0) swing(o, dt * 1.5, .1);
          sfx('clash'); shake(.05); this.lose(k / this.str); if (this.over) return;
        }
        // 隊の中へは入れない
        for (const o of g.u) { const e = (o.x - this.x) / R; if (Math.abs(e) < 1 && o.d > this.d - 1) o.d = Math.max(o.d, this.d + D * Math.sqrt(1 - e * e) + .35); }
      }
      if (!this.duel) for (const o of this.u) if (o.at >= 0) swing(o, dt, 0);
      if (this.state === 'run') this.speed = BB.damp(this.speed, sp, 8, dt);
      const pd = this.d; if (!this.front) this.d += this.speed * dt;

      // 門をくぐる
      for (const w of this.plan.rows) {
        if (w.m && w.move) w.m.forEach((m, s) => { const c = (s ? 1 : -1) * HW / 2; m.x = c + Math.sin(this.t * 1.5 + w.d) * (HW / 2 - m.w / 2 + .55) * .9; m.o.position.x = m.x; });
        if (w.saw && !w.saw.off) {
          for (let q = 0; q < (w.saw.two ? 2 : 1); q++) {
            const s = w.saw, sx = BB.clamp(s.x + Math.sin(this.t * s.sp + q * 3.1) * s.amp, -HW + 1, HW - 1), sd = w.d + 13.5 + q * 3;
            if (Math.abs(sd - this.d) > 6) continue;
            if (s['cut' + q] === undefined) s['cut' + q] = 0; // 1枚の刃で失うのは多くて約3割
            for (let i = this.u.length - 1; i >= 0; i--) {
              const o = this.u[i], ax = this.x + o.x - sx, ad = this.d + o.d - sd;
              const rr = ax * ax + ad * ad;
              if (rr < 5.5 && ad < .6) o.x += (ax < 0 ? -1 : 1) * (2.4 - Math.sqrt(rr)) * 9 * dt; // 刃をよけて左右に割れる
              if (rr < 1.15 && s['cut' + q] < .35) { s['cut' + q] += 1 / (this.u.length + 1); const per = this.N / this.u.length; this.kill(i); this.N -= per; sfx('slice'); shake(.06); if (this.N < .5) { this.N = 0; this.finish(false); return; } }
            }
          }
        }
        if (!w.done && pd < w.d && this.d >= w.d) {
          w.done = true;
          let hit = -1;
          if (w.m) w.m.forEach((m, s) => { if (Math.abs(this.x - m.x) < m.w / 2 + .08) hit = hit < 0 || Math.abs(this.x - m.x) < Math.abs(this.x - w.m[hit].x) ? s : hit; });
          else hit = this.x > 0 ? 1 : 0;
          if (hit >= 0) this.pass(w, hit);
          if (this.over) return;
        }
        if (w.done && w.m) for (const m of w.m) m.mt.uniforms.uPop.value = Math.max(0, m.mt.uniforms.uPop.value - dt * 4);
      }
      for (const c of this.coinsAt) if (c.on && Math.abs(c.d - this.d) < R + .3 && Math.abs(c.x - this.x) < R + .35) { c.on = false; this.coins += 1; sfx('coin'); fx.sparkle(c.x, .8, -c.d, 2, 1, .85, .3, .3); }

      if (!war && this.plan.end - this.d < 15) this.muster();
      if (this.kc) this.melee(dt);
      this.peak = Math.max(this.peak, this.N);
      if (!this.over || !this.over.win) this.anim(dt, (this.x - px) / dt);
    }

    // 決戦の始まり:両軍が横隊を組んで走り出す
    muster() {
      this.state = 'war'; this.ctx.sfx('horn'); this.ctx.slow(.5, .5);
      for (const o of this.u) { o.x += this.x; o.d += this.d; }
      this.kc = ranks(this.u, 1); this.fc = ranks(this.foes, -1);
      this.G = Math.min(...this.foes.map(f => f.d)); this.front = 0;
    }

    // ぶつかった所が前線になり、どちらの兵もそこを越えない。最前列が斬り合い、倒れたら後ろが詰める
    melee(dt) {
      const { fx, sfx, shake } = this.ctx;
      if (!this.front) {
        this.speed = BB.damp(this.speed, 9, 6, dt); this.G -= 5.5 * dt;
        const K = this.d + 1.8;
        this.march(this.kc, K, 1, dt); this.march(this.fc, this.G, -1, dt);
        if (this.G - K < REACH * 2) this.crash((this.G + K) / 2);
        return;
      }
      this.battle += dt;
      const T1 = this.last, pow = this.N * this.str;
      this.front += BB.clamp(Math.log((pow + 1) / (this.E + 1)) * .6, -.9, .9) * dt; // 優勢なほうが押す
      this.d = BB.damp(this.d, this.front - 2.2, 5, dt);
      this.kc.forEach(c => c.slice(0, 3).forEach((o, r) => { if (swing(o, dt, r * .35) && !r) this.strike(o, this.fc); }));
      this.fc.forEach(c => c.slice(0, 3).forEach((o, r) => { if (swing(o, dt, r * .35) && !r) this.strike(o, this.kc); }));
      // 兵の減る量は合計だけで決まり、演出では変わらない
      const k = Math.min(this.force / T1 * (.5 + Math.min(1, this.battle / T1)) * dt, this.E, pow);
      this.E = this.E - k < 1e-6 ? 0 : this.E - k;
      for (const want = this.show(1, this.E); this.foes.length > want;) {
        const f = this.fall(this.fc, this.kc); this.foes.splice(this.foes.indexOf(f), 1);
        fx.ghost(this.ctx.crowds.foe, f.x, .1, -f.d, .95, Math.PI, 1.1, -1, .3); fx.burst(f.x, .7, -f.d, 2, '#ff4a4a', { speed: 4 });
      }
      this.lose(k / this.str);
      if (this.over) return;
      this.march(this.kc, this.front - REACH, 1, dt); this.march(this.fc, this.front + REACH, -1, dt);
      if (this.E <= 0) {
        fx.ring(0, -this.front, 12, 1, .9, .5, .6); sfx('boom'); shake(.5); this.ctx.slow(.25, .7);
        this.kc = this.fc = null; for (const o of this.u) { o.x -= this.x; o.d -= this.d; o.at = -1; }
        this.finish(true);
      }
    }
    // 決戦中に画面へ出す兵の数。大軍ほど実数より少なく描いているので、最後まで同じ調子で減るよう始めと終わりの間を等分する
    show(i, n) { const [n0, n1, v0, v1] = this.span[i]; return n <= 0 ? 0 : Math.max(1, Math.ceil(v1 + (v0 - v1) * BB.clamp((n - n1) / (n0 - n1), 0, 1) - 1e-6)); }
    crash(d) {
      const { fx, sfx, shake } = this.ctx;
      this.front = d; this.force = Math.min(this.E, this.N * this.str); this.speed = 0;
      this.span = [[this.N, this.N - this.force / this.str, this.u], [this.E, this.E - this.force, this.foes]].map(([a, b, l]) => [a, b, l.length, b < 1e-6 ? 0 : vis(b)]);
      this.last = BB.clamp(1.9 + Math.min(this.u.length, this.foes.length) * .012, 2.1, 3.8); // 決着までの秒数
      for (const cols of [this.kc, this.fc]) for (const c of cols) c.forEach((o, r) => { o.kb = r < 3 ? .5 - r * .13 : 0; o.fl = r ? 0 : .7; o.cd = BB.rand(.25) + r * .2; });
      for (let x = -3.6; x <= 3.6; x += 1.2) { fx.puff(x, .3, -d, 3, .97, .92, .84, .6, 2.4); fx.flash(x + BB.rand(-.3, .3), .9, -d, 2.2, 1, .85, .5, .25); }
      fx.ring(0, -d, 9, 1, .95, .7, .5); fx.burst(0, .8, -d, 16, '#ffe9a0', { speed: 8, size: .1, life: .5 });
      sfx('break'); sfx('clash'); shake(.55); this.ctx.slow(.3, .28);
    }
    strike(o, theirs) {
      const q = facing(theirs, o.x), { fx, sfx, shake } = this.ctx; if (!q || Math.abs(q.x - o.x) > 1.1) return;
      q.kb = Math.max(q.kb, .2); q.fl = .45;
      const x = (o.x + q.x) / 2; fx.flash(x, .85, -this.front, 1.1, 1, .85, .45, .14); fx.burst(x, .85, -this.front, 1, '#ffe9a0', { speed: 3.5, size: .08, life: .35 });
      sfx('clash'); shake(.045);
    }
    // 最前列のだれかが倒れる。向かいの兵が斬ったように見せる
    fall(mine, theirs) {
      let c = null; for (let q = 0; q < 4; q++) { const e = BB.pick(mine); if (e.length && (!c || e[0].fl > c[0].fl)) c = e; }
      if (!c) c = mine.reduce((a, b) => b.length > a.length ? b : a);
      const o = c.shift(), q = facing(theirs, o.x); tidy(mine);
      if (q && (q.at < 0 || q.at > .7)) q.at = .5;
      return o;
    }
    march(cols, front, dir, dt) {
      const rows = cols.reduce((m, c) => Math.max(m, c.length), 1), g = Math.min(.6, (dir > 0 ? 4.6 : 9) / rows), w = Math.min(.85, SPAN / Math.max(1, cols.length - 1));
      cols.forEach((c, i) => c.forEach((o, r) => {
        const k = 1 - Math.exp(-(r ? 8 : 12) * dt);
        o.x += ((i - (cols.length - 1) / 2) * w + o.jx + (r & 1 ? .16 : 0) - o.x) * k;
        o.d += (front - dir * (r ? .52 + (r - 1) * g : 0) + o.jd * (r ? 1 : .4) - o.d) * k;
        o.kb *= Math.exp(-7 * dt); o.fl = Math.max(0, o.fl - dt * 4);
        if (o.s < 1) o.s = Math.min(1, o.s + dt * 5);
      }));
    }

    pass(w, s) {
      const g = w.g[s], b = this.N, { fx, sfx, shake } = this.ctx, ok = good(g), z = -this.d;
      this.N = apply(g, this.N); if (this.N < 1) this.N = 0;
      const diff = this.N - b;
      if (w.m) w.m[s].mt.uniforms.uPop.value = 1;
      this.pop = 1; this.sync();
      fx.float((ok ? '+' : '-') + BB.fmt(Math.abs(diff)), this.x + (this.x > 0 ? -1.5 : 1.5), 2.6, z - 2, 1.25, ok ? '#8fe0ff' : '#ff7a6a', 1.1);
      if (ok) { fx.ring(this.x, z, 7, .4, .8, 1); fx.sparkle(this.x, 1, z, 12, .6, .9, 1, 2.2); sfx(g.op === '×' ? 'multi' : 'gate'); }
      else { fx.puff(this.x, .8, z, 8, 1, .5, .45, .8, 3); sfx('bad'); shake(.25); }
      if (this.N <= 0) this.finish(false);
    }

    triumph(dt) {
      const { fx, sfx, shake } = this.ctx, o = this.over, tg = this.plan.end + 18.2;
      this.speed = BB.damp(this.speed, this.d < tg - 5 ? 13 : 0, 5, dt); this.d = Math.min(this.d + this.speed * dt, tg - 2.6);
      this.x = BB.damp(this.x, 0, 3, dt);
      if (this.d > tg - 6) {
        if (!o.fall) { o.fall = .001; sfx('boom'); shake(.8); this.ctx.crownPop && this.ctx.crownPop(); for (let i = 0; i < 8; i++) fx.puff(BB.rand(-5, 5), BB.rand(.5, 6), -tg, 7, .95, .89, .82, 1.15, 6); fx.burst(0, 2, -tg + 1, 40, '#b0785a', { speed: 9, up: 9, size: .35, life: 1.3 }); }
      }
      if (o.fall && this.castle) { o.fall += dt; this.castle.position.y = -9 * Math.min(1, o.fall / 1.8) ** 2; this.castle.position.x = Math.sin(o.fall * 60) * .08; this.castle.rotation.z = o.fall * .03; if (Math.random() < dt * 20) fx.puff(BB.rand(-6, 6), .5, -tg + BB.rand(2), 3, .93, .88, .82, 1.3, 3.5); }
      if (Math.random() < dt * 7) { const a = BB.rand(-6, 6), h = BB.rand(5, 10), c = BB.pick([[1, .8, .3], [.4, .8, 1], [1, .45, .5], [.6, 1, .6]]); fx.flash(a, h, -tg + 4, 4, ...c, .5); fx.sparkle(a, h, -tg + 4, 10, ...c, 1.8); sfx('pop'); }
    }

    anim(dt, vx = 0) {
      if (this.kc) return; // 決戦中は隊列のほうで動かす
      const u = this.u, n = u.length, sp = Math.min(.42, 2.75 / Math.sqrt(n + 4)); this.lean = BB.damp(this.lean || 0, BB.clamp(vx * -.05, -.5, .5), 10, dt);
      this.rx = sp * Math.sqrt(n) * .86 + .3; this.rd = sp * Math.sqrt(n) * 1.3 + .3;
      const k = 1 - Math.exp(-9 * dt);
      for (let i = 0; i < n; i++) {
        const o = u[i], q = sp * Math.sqrt(i + .5), a = i * GA;
        o.x += (Math.cos(a) * q * .86 - o.x) * k; o.d += (Math.sin(a) * q * 1.3 - o.d) * k; o.s = Math.min(1, o.s + dt * 5);
      }
    }

    draw() {
      const { crowds: C, texts, topTexts, fx, bars } = this.ctx, u = this.u, n = u.length;
      const run = this.state !== 'idle' && this.speed > .5, F = this.kc && this.front, E = -HW + .25;
      C.knight.stride(F ? .3 : run ? .85 : .06, F ? 10 : run ? 15 : 3);
      const cheer = this.over && this.over.win && this.speed < 3, bx = this.bx, bd = this.bd, hop = o => Math.abs(Math.sin(this.t * 7 + o.p)) * .7;
      for (let i = 0; i < n; i++) {
        const o = u[i], s = o.s, pop = s < 1 ? s * (1 + Math.sin(s * 3.14) * .5) : 1; let d = bd + o.d + lunge(o.at); if (F) d = Math.min(d - o.kb, F - .2);
        C.knight.add(BB.clamp(bx + o.x, E, -E), cheer ? hop(o) : 0, -d, .92 * pop, F ? Math.sin(this.t * 3 + o.p) * .16 : this.lean, pose(o), this.pop * .35 * (s < 1 ? 2 : 1) + (F ? o.fl : 0), F ? o.kb * .5 : 0);
      }
      const war = this.state === 'war', won = war && this.over && !this.over.win;
      C.foe.stride(won ? .2 : F ? .3 : war ? .8 : .08, F ? 10 : war ? 13 : 3);
      for (const f of this.foes) if (f.d - this.d < 80) {
        const d = F ? Math.max(f.d - lunge(f.at) + f.kb, F + .2) : f.d;
        C.foe.add(BB.clamp(f.x, E, -E), won ? hop(f) : 0, -d, .95, Math.PI + (F ? Math.sin(this.t * 3 + f.p) * .16 : 0), won ? f.p : F ? pose(f) : f.p, F ? f.fl : 0, F ? f.kb * .5 : 0);
      }
      for (const g of this.guards) if (g.n > 0 && g.d - this.d < 80 && g.d > this.d - 8) {
        for (const o of g.u) C.foe.add(o.x, 0, -(o.d - lunge(o.at)), .95, Math.PI, pose(o), 0, 0);
        texts.add(BB.fmt(g.n), g.u.length ? g.u[0].x : g.x, 2.15, -(g.u.length ? g.u[0].d : g.d) - (g === this.duel ? 1 : 0), 1.05, 1, .5, .45);
      }
      for (const w of this.plan.rows) {
        if (w.d - this.d < 80 && w.d > this.d - 6 && w.m) w.g.forEach((g, s) => { if (!w.done) texts.add(g.op + BB.fmt(g.v), w.m[s].o.position.x, 1.42, -w.d + .15, 1.5, 1, 1, 1, 1, .1); });
        if (w.saw && w.d + 13 - this.d < 70 && w.d + 17 > this.d - 8) for (let q = 0; q < (w.saw.two ? 2 : 1); q++) {
          const s = w.saw, sx = BB.clamp(s.x + Math.sin(this.t * s.sp + q * 3.1) * s.amp, -HW + 1, HW - 1);
          C.saw.add(sx, 0, -(w.d + 13.5 + q * 3), 1, this.t * 9, 0, 0, 0);
        }
      }
      for (const c of this.coinsAt) if (c.on && c.d - this.d < 60 && c.d > this.d - 6) C.coin.add(c.x, .55 + Math.sin(this.t * 3 + c.d) * .08, -c.d, 1, this.t * 3 + c.d * .4, 0, 0, 0);
      // 兵の数。決戦中は、戦っている所に重ならないよう両軍の後ろに出す
      if (this.kc) {
        const back = (cols, dir) => { let v = -1e9; for (const c of cols) if (c.length) v = Math.max(v, -dir * c[c.length - 1].d); return -dir * v; };
        if (this.N > 0) topTexts.add(BB.fmt(this.N), 0, .5, -(back(this.kc, 1) - 1.3), 1.35, 1, 1, 1);
        topTexts.add(BB.fmt(this.E), 0, 2.2, -(Math.min(back(this.fc, -1), this.d + 11) + .4), 1.6, 1, .42, .38);
      } else {
        const L = this.low = BB.lerp(this.low || 0, this.duel && !this.over ? 1 : 0, .22);
        if (this.state !== 'idle' && this.N > 0) topTexts.add(BB.fmt(this.N), this.x, BB.lerp(2.5 + Math.min(1, n / 200), .5, L), -(this.d + BB.lerp(this.rd * .3, -this.rd - 1, L)), 1.15 + this.pop * .5, 1, 1, 1);
        if (this.E > 0 && this.plan.end - this.d < 62) topTexts.add(BB.fmt(this.E), 0, 3.1, -(this.plan.end - 2), 1.5, 1, .42, .38);
      }
    }

    camera() {
      const war = this.state === 'war' ? 1 : 0, far = BB.smooth(60, 330, this.u.length) * 1.6 + war * 1.5, idle = this.state === 'idle';
      if (idle) return { x: Math.sin(this.t * .25) * 1.2, y: 6.6, d: -9.6, lx: 0, ly: 1.6, ld: 9, h: 37, off: .19 };
      if (this.kc && this.front) return { x: this.x * .3, y: 8.8, d: this.front - 11.2, lx: 0, ly: 0, ld: this.front + .8, h: 33 }; // 斬り合いに寄る
      const end = this.over && this.over.win ? 3 : 0;
      return { x: this.x * .38, y: 10.4 + far + end * .6, d: this.d - 10.6 - far - end, lx: this.x * .3, ly: 0 + end, ld: this.d + 7.2, h: 33 };
    }
    hud() { return { label: '敵軍', value: BB.fmt(this.E), prog: this.progress, coins: this.coins }; }
    reward() { const o = this.over, base = 30 + this.lv * 12; return Math.round((o.win ? base * (1 + (o.stars - 1) * .35) : base * .35 * o.at + 5) * this.loot + this.coins); }
  };
})();
