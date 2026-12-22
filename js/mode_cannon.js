/* 大砲:兵を撃ち出し、倍率の門に通して敵城まで押しきる */
(() => {
  const BB = window.BB, T = THREE;
  const HW = 7.6, RAIL = 2.6, R0 = 7, R1 = 21.5, CASTLE = 46, H0 = 24.5, H1 = 28.5, HX = 4.7;
  const CAPB = 1500, CAPR = 1500;

  const TABLE = [ // 中央 / 脇道 / 生け垣の奥
    [[3], [2, 2], [5, 3]], [[3], [3, 2], [5, 5]], [[4], [3, 3], [9, 5]], [[5], [4, 3], [10, 9]], [[6], [5, 4], [20, 10]],
    [[10], [6, 5], [20, 10, 5]], [[10], [9, 5], [20, 20, 5]], [[15], [10, 6], [50, 20, 5]], [[20], [10, 10], [50, 50, 5]], [[20], [20, 10], [99, 50, 9]], [[20], [20, 20], [99, 99, 20]], [[20], [20, 20], [99, 99, 99]],
  ];
  // 敵の強さ。レベルごとに門の並びが違うので、自動プレイで「ふつうの腕前だと勝ち負けが半々になる強さ」を測り、その少し手前にしてある
  const FORCE = [1.7, 2.2, 2.4, 2.6, 3.1, 2.75, 2.9, 2.75, 2.8, 3, 2.4, 2.4, 2.45];
  const prod = a => a.reduce((x, y) => x * y, 1);

  const plan = lv => {
    const r = BB.rng(lv * 17 + 3), row = TABLE[Math.min(lv - 1, TABLE.length - 1)], ls = lv === 1 ? -1 : r() < .5 ? -1 : 1, LX = (HW + RAIL) / 2;
    const [c, s, h] = row, gates = [], w3 = HW - RAIL - .3, mv = lv >= 3;
    const put = (x, w, d, m, move = 0) => gates.push({ x, x0: x, w, d, m, bit: 1 << gates.length, move, pop: 0 });
    put(0, mv ? 3.4 : RAIL * 2 - .3, 11.5, c[0], mv ? .8 : 0);
    s.forEach((m, i) => put(-ls * LX, lv >= 5 && i ? 3.2 : w3, 10.5 + i * 4.2, m, lv >= 5 && i ? .75 : 0));
    h.forEach((m, i) => put(ls * LX, w3, 14.5 + i * 2.5, m));
    const Fc = c[0], Fs = prod(s), Fh = prod(h), U = BB.par(lv), pw = (1 + U * .1) * (1 + U * .06), g = FORCE[lv - 1] || 2.55 + Math.min(1.7, (lv - 13) * .075);
    return { gates, ls, LX, hedge: Math.round((48 + Math.min(lv, 15) * 11 + Math.max(0, lv - 15) * 3) / 2) * 2, Fc, Fs, Fh, e0: Fc * 1.5 * g, e1: Fs * 6.2 * g, e2: Fh * 3.0 * g, castle: Math.round(Fh * (52 + Math.min(12, lv) * 5) * pw), horde: 300 + Math.min(260, lv * 24), wall: 20 };
  };
  BB.cannonPlan = plan;

  class Mob { // 兵の配列(構造体ではなく配列ごとに持つ)
    constructor(cap) { this.n = 0; this.cap = cap; for (const k of ['x', 'd', 's', 'p', 'f', 'c', 'a', 'big', 'z']) this[k] = new Float32Array(cap); this.m = new Int32Array(cap); this.nx = new Int32Array(cap); }
    add(x, d, s, big = 0, mask = 0) { if (this.n >= this.cap) return -1; const i = this.n++; this.x[i] = x; this.d[i] = d; this.s[i] = s; this.p[i] = Math.random() * 6.3; this.f[i] = 0; this.c[i] = 0; this.a[i] = 0; this.big[i] = big; this.m[i] = mask; this.z[i] = Math.random(); return i; }
    del(i) { const j = --this.n; if (i !== j) for (const k of ['x', 'd', 's', 'p', 'f', 'c', 'a', 'big', 'z', 'm']) this[k][i] = this[k][j]; }
  }

  BB.modes.cannon = class {
    constructor(ctx, lv, up) {
      this.ctx = ctx; this.lv = lv; this.id = 'cannon'; const P = this.plan = plan(lv);
      this.rate = 6 * (1 + up.a * .06); this.pow = 1 + up.b * .1; this.chg = (1 + up.c * .12) / 13;
      this.x = 0; this.t = 0; this.time = 0; this.rangeX = 6.2; this.coins = 0; this.state = 'idle'; this.over = null;
      this.B = new Mob(CAPB); this.R = new Mob(CAPR); this.grid = new BB.Grid(16, 56, .7, -8, -4);
      this.hp = this.max = P.castle; this.wall = P.wall; this.hedge = P.hedge; this.cd = 0; this.gauge = 0; this.kick = 0; this.hf = 0; this.cf = 0; this.sp = 0; this.nextBig = 13; this.wf = 0;
      if (!BB.headless || true) for (let i = 0; i < P.horde; i++) this.R.add(BB.rand(-6.9, 6.9), 29.5 + Math.pow(Math.random(), .8) * 14, P.e0 * 9.6 / P.horde);
    }
    get progress() { return BB.clamp(1 - this.hp / this.max, 0, 1); }

    build(group) {
      const { world, toon } = this.ctx, d0 = -1.72 * 8, d1 = 1.72 * 34, P = this.plan;
      world.build(group, {
        halfW: HW, decks: [{ x0: -HW, x1: HW, d0, d1 }], merlons: [{ x: -HW - .2, d0, d1 }, { x: HW + .2, d0, d1 }],
        walls: [{ x: -HW - .1, d0, d1, h: .66 }, { x: -RAIL - .05, d0: R0, d1: R1, h: .85 }, { x: RAIL - .05, d0: R0, d1: R1, h: .85 }],
      });
      const rg = world.stone(BB.M.rail(R1 - R0)), pg = world.stone(BB.M.railPost());
      for (const k of [-1, 1]) {
        const r = new T.Mesh(rg, toon); r.position.set(k * RAIL, 0, -(R0 + R1) / 2); group.add(r);
        for (const d of [R0, R1]) { const p = new T.Mesh(pg, toon); p.position.set(k * RAIL, 0, -d); group.add(p); }
        const hw = HW - HX, h = new T.Mesh(BB.M.hedge(hw, H1 - H0), toon); h.position.set(k * (HX + hw / 2), 0, -(H0 + H1) / 2); group.add(h);
        const sh = new T.Mesh(h.geometry, BB.shadowMat); sh.position.copy(h.position); sh.renderOrder = 2; group.add(sh);
      }
      const post = BB.M.post(1.75);
      for (const g of P.gates) {
        const o = new T.Group(), mt = BB.gateMat(), gold = g.m >= 20 || (g.x0 * P.ls > 0); mt.uniforms.uW.value = g.w;
        if (gold) { mt.uniforms.uA.value = BB.v3('#ffdc4a'); mt.uniforms.uB.value = BB.v3('#f39a12'); }
        const p = new T.Mesh(new T.PlaneGeometry(g.w - .1, 1.35), mt); p.position.y = .9; p.renderOrder = 12; o.add(p);
        for (const k of [-1, 1]) { const q = new T.Mesh(post, toon); q.position.x = k * g.w / 2; q.scale.set(.85, 1, .85); o.add(q); const s = new T.Mesh(post, BB.shadowMat); s.position.x = q.position.x; s.renderOrder = 2; o.add(s); }
        o.position.set(g.x, 0, -g.d); group.add(o); g.o = o; g.mt = mt;
      }
      this.hm = new T.Mesh(BB.M.hedge(HW - RAIL - .45, 1.7), BB.toonMat()); this.hm.position.set(P.ls * P.LX, 0, -11.2); group.add(this.hm);
      this.hs = new T.Mesh(this.hm.geometry, BB.shadowMat); this.hs.position.copy(this.hm.position); this.hs.renderOrder = 2; group.add(this.hs);
      this.castle = new T.Mesh(BB.M.castle(), BB.toonMat()); this.castle.position.set(0, 0, -CASTLE - 1.2); group.add(this.castle);
    }
    start() { this.state = 'run'; }

    fire() {
      const i = this.B.add(this.x + BB.rand(-.25, .25), 1.5, this.pow); this.kick = 1; this.gauge = Math.min(1, this.gauge + this.chg / 3); this.ctx.sfx('thump');
      if (Math.random() < .5) this.ctx.fx.puff(this.x, 1.3, -1.6, 1, 1, 1, 1, .5); if (this.gauge >= 1 && !this.full) { this.full = true; this.ctx.sfx('ready'); this.ctx.full && this.ctx.full(true); } return i;
    }
    release() {
      if (!this.full || this.state !== 'run' || this.over) return; this.full = false; this.gauge = 0; this.kick = 2; this.ctx.full && this.ctx.full(false);
      this.B.add(this.x, 1.8, this.pow * 45, 1); const { fx, sfx, shake } = this.ctx; fx.flash(this.x, 1.4, -1.8, 6, .5, .85, 1, .3); fx.puff(this.x, 1.2, -1.8, 12, 1, 1, 1, 1, 4); fx.ring(this.x, -1.5, 7, .5, .85, 1); sfx('boom'); shake(.35);
    }

    multiply(i, g) {
      const B = this.B, big = B.big[i], free = CAPB - B.n, k = big ? Math.min(g.m, 2) : Math.max(1, Math.min(g.m, 24, Math.floor(free * .02))), tot = B.s[i] * g.m, each = tot / k;
      B.s[i] = each; B.f[i] = .8; B.m[i] |= g.bit; const x = B.x[i], d = B.d[i];
      for (let q = 1; q < k; q++) { const w = Math.min(1.5, .25 + k * .07), j = B.add(BB.clamp(x + BB.rand(-w, w), g.x - g.w / 2 + .2, g.x + g.w / 2 - .2), d + BB.rand(-.5, .5), each, big, B.m[i]); if (j >= 0) { B.f[j] = .8; } }
      g.pop = 1; this.ctx.sfx('dup');
    }

    fence(M, i, ox) { // 仕切りと生け垣
      const d = M.d[i]; let x = BB.clamp(M.x[i], -HW + .35, HW - .35);
      if (d > R0 - .3 && d < R1 + .3) for (const r of [-RAIL, RAIL]) { if ((ox - r) * (x - r) <= 0 || Math.abs(x - r) < .34) x = r + (ox >= r ? .35 : -.35); }
      if (d > H0 && d < H1 && Math.abs(x) > HX - .25) x = Math.sign(x) * (HX - .25);
      M.x[i] = x;
    }

    update(dt, input) {
      const { fx, sfx, shake } = this.ctx, P = this.plan, B = this.B, R = this.R, G = this.grid; this.t += dt;
      this.kick = Math.max(0, this.kick - dt * 7); this.hf = Math.max(0, this.hf - dt * 6); this.cf = Math.max(0, this.cf - dt * 6); this.wf = Math.max(0, this.wf - dt * 3);
      for (const g of P.gates) { g.pop = Math.max(0, g.pop - dt * 5); if (g.move) { g.x = g.x0 + Math.sin(this.t * 1.1 + g.d) * g.move; if (g.o) g.o.position.x = g.x; } if (g.mt) g.mt.uniforms.uPop.value = g.pop * .3; }
      if (this.state === 'idle') { return; }
      input.x = BB.clamp(input.x, -6.3, 6.3); this.x = BB.damp(this.x, input.x, 18, dt);
      if (!this.over) {
        this.time += dt; this.cd -= dt; while (this.cd <= 0) { this.cd += 1 / this.rate; this.fire(); }
        // 敵の湧き:時間とともに強くなる
        const t = this.time; let fl = t < 24 ? BB.lerp(P.e0, P.e1, (t / 24) ** 1.5) : BB.lerp(P.e1, P.e2, Math.min(1.6, (t - 24) / 42));
        if (this.hedge <= 0) { this.opened = (this.opened || 0) + dt; fl = Math.max(fl, BB.lerp(P.e1, P.e2, Math.min(1.7, this.opened / 18))); } // 奥の道が開くと敵も本気になる
        const na = Math.min(46, 18 + t * .6), burst = (t % 11) < 2.2 ? 1.9 : .75;
        this.sp += na * burst * dt; while (this.sp >= 1) { this.sp--; R.add(BB.rand(-3.6, 3.6), CASTLE - 2 - BB.rand(1.2), fl / na); }
        this.nextBig -= dt; if (this.nextBig <= 0 && this.lv >= 2) { this.nextBig = 14; R.add(BB.rand(-2.5, 2.5), CASTLE - 2.5, fl * 2.2, 1); sfx('horn'); }
      }

      G.clear(); const A = G.a, Q = G.b, W = G.w, H = G.h;
      for (let i = 0; i < B.n; i++) A[G.at(B.x[i], B.d[i])] += B.big[i] ? 3 : 1;
      for (let i = 0; i < R.n; i++) { const c = G.at(R.x[i], R.d[i]); Q[c] += R.big[i] ? 3 : 1; R.nx[i] = G.head[c]; G.head[c] = i; }

      // 味方
      let hits = 0, clash = 0;
      for (let i = B.n - 1; i >= 0; i--) {
        const x = B.x[i], d = B.d[i], big = B.big[i]; B.a[i] = Math.min(1, B.a[i] + dt * 6); B.f[i] = Math.max(0, B.f[i] - dt * 4); B.c[i] -= dt;
        const cx = G.ix(x), cy = G.iy(d), c = cy * W + cx; let vx = 0, vd = big ? 5.4 : 7;
        if (cx > 0 && cx < W - 1) vx += BB.clamp((A[c - 1] + Q[c - 1] - A[c + 1] - Q[c + 1]) * .5, -3, 3);
        if (cy > 0 && cy < H - 1) vd += BB.clamp((A[c - W] - A[c + W]) * .28, -3, 1.5);
        if (d > R1 && cy < H - 5) { // 敵の濃い方へ寄る
          const a = cy + 4, l = Q[a * W + Math.max(0, cx - 4)] + Q[a * W + Math.max(0, cx - 3)], m = Q[a * W + cx], r = Q[a * W + Math.min(W - 1, cx + 4)] + Q[a * W + Math.min(W - 1, cx + 3)];
          if (l > r && l > m) vx -= 1.8; else if (r > l && r > m) vx += 1.8; if (l + m + r < 1 || d > 36) vx -= BB.clamp(x, -1.5, 1.5) * 1.4;
        }
        if (d < R1 && cy < H - 3 && cx > 3 && cx < W - 4 && !big) { // 道の中では隣の敵にも向かう
          const a = (cy + 1) * W + cx, l = Q[a - 1] + Q[a - 2] + Q[a - 3], r = Q[a + 1] + Q[a + 2] + Q[a + 3]; if (l + r > 0 && Q[a] < 1) vx += l > r ? -3.4 : 3.4;
        }
        if (d > H0 - 2.5 && d < H0 + .1 && Math.abs(x) > HX - .4) { vx -= Math.sign(x) * 6; if (d > H0 - .5) vd = Math.min(vd, 0); }
        if (B.c[i] > 0) vd *= .25;
        const nd = d + vd * dt; B.x[i] = x + vx * dt; B.d[i] = nd; this.fence(B, i, x);
        // 門
        if (nd < R1) for (const g of P.gates) if (d < g.d && nd >= g.d && !(B.m[i] & g.bit) && Math.abs(B.x[i] - g.x) < g.w / 2) this.multiply(i, g);
        // 生け垣
        if (this.hedge > 0 && nd > 9.9 && nd < 13 && B.x[i] * P.ls > RAIL) {
          this.hedge -= big ? 12 : .85 + this.pow * .15; this.hf = 1; fx.burst(B.x[i], .8, -10.2, 2, '#5cc850', { speed: 3, size: .16 }); sfx('leaf'); B.del(i);
          if (this.hedge <= 0) { this.hedge = 0; fx.burst(P.ls * P.LX, .8, -11, 46, '#4bb04a', { speed: 8, up: 8, size: .32, life: 1.1 }); fx.puff(P.ls * P.LX, .8, -11, 14, .85, 1, .8, 1.3, 4); sfx('break'); shake(.4); if (this.hm) this.hm.visible = this.hs.visible = false; this.ctx.toast('道が開いた!'); }
          continue;
        }
        // 敵とぶつかる
        if (B.c[i] <= 0) {
          const rad = big ? 1.25 : .55, sp = big ? 2 : 1; let n = 0;
          out: for (let yy = Math.max(0, cy - (big ? 1 : 0)); yy <= Math.min(H - 1, cy + sp); yy++) for (let xx = Math.max(0, cx - sp); xx <= Math.min(W - 1, cx + sp); xx++)
            for (let k = G.head[yy * W + xx]; k >= 0; k = R.nx[k]) {
              if (R.s[k] <= 0) continue; const dx = R.x[k] - x, dd = R.d[k] - d, q = rad + (R.big[k] ? .8 : 0); if (dx * dx + dd * dd > q * q) continue;
              const m = Math.min(B.s[i], R.s[k]); B.s[i] -= m; R.s[k] -= m; R.f[k] = 1; B.c[i] = big ? .05 : .09; clash++; n++;
              if (B.s[i] <= 1e-6 || n > (big ? 5 : 0)) break out;
            }
          if (B.s[i] <= 1e-6) { fx.ghost(this.ctx.crowds.mini, x, .1, -d, big ? 2 : .9, 0); if (Math.random() < .25) fx.puff(x, .6, -d, 1, .85, .93, 1, .5); B.del(i); continue; }
        }
        if (nd > CASTLE - 1.6) {
          this.hp -= B.s[i]; hits++; this.cf = 1; if (Math.random() < .4) fx.burst(B.x[i], 1, -CASTLE + .6, 2, '#c9b4b0', { speed: 4 }); if (Math.random() < .3) fx.flash(B.x[i], 1.2, -CASTLE + 1, 1.8, .6, .85, 1, .15); B.del(i);
          if (this.hp <= 0 && !this.over) this.win();
        }
      }
      if (clash) { sfx('clash'); if (clash > 25) shake(.05); } if (hits) sfx('wood');

      // 敵
      for (let i = R.n - 1; i >= 0; i--) {
        const x = R.x[i], d = R.d[i], big = R.big[i];
        if (R.s[i] <= 1e-6) { fx.ghost(this.ctx.crowds.miniFoe, x, .1, -d, big ? 2 : .9, Math.PI); if (big) { fx.burst(x, 2, -d, 26, '#ff4a4a', { speed: 8, up: 8, size: .3 }); fx.flash(x, 2, -d, 8, 1, .7, .4, .3); sfx('boom'); shake(.3); this.coins += 5; } else if (Math.random() < .4) fx.burst(x, .7, -d, 1, '#ff4a4a', { speed: 4 }); R.del(i); continue; }
        R.a[i] = Math.min(1, R.a[i] + dt * 4); R.f[i] = Math.max(0, R.f[i] - dt * 6);
        const cx = G.ix(x), cy = G.iy(d), c = cy * W + cx; let vx = 0, vd = (big ? -1.6 : -2.1) * Math.min(1, .35 + this.time * .12);
        if (cx > 0 && cx < W - 1) vx += BB.clamp((Q[c - 1] + A[c - 1] - Q[c + 1] - A[c + 1]) * .4, -2.5, 2.5);
        if (cy > 0 && cy < H - 1) vd += BB.clamp((Q[c - W] - Q[c + W]) * .2 + A[c - W] * .35, -.8, 2.2);
        // 大砲のいる道をめがけて下りてくる(道に入ったら変えられない)
        if (d < H1 + 5 && d > R1) { let ln = this.x < -RAIL ? -1 : this.x > RAIL ? 1 : 0; if (ln === P.ls && this.hedge > 0) ln = R.z[i] < .6 ? 0 : -P.ls; const tx = ln * P.LX; vx += BB.clamp(tx * (d < H0 - .3 ? 1 : .7) + (R.z[i] - .5) * 3 - x, -1, 1) * (d < H0 - .3 ? 4 : 1.4); }
        if (d < R0 - .5) vx += BB.clamp(this.x - x, -1, 1) * 2.4;
        if (d < H1 + 2 && d > H1 - .1 && Math.abs(x) > HX - .4) { vx -= Math.sign(x) * 3; if (d < H1 + .4) vd = Math.max(vd, 0); }
        if (this.hedge > 0 && d < 13 && d > 11 && x * P.ls > RAIL) vd = Math.max(vd, 0);
        R.d[i] = Math.min(d + vd * dt, CASTLE - 1.4); R.x[i] = x + vx * dt; this.fence(R, i, x);
        if (R.d[i] < -.6 && !this.over) {
          R.s[i] = 0; const k = big ? 5 : 1; this.wall -= k; this.wf = 1; shake(.25); sfx('hurt'); fx.float('-' + k, x, 1.6, 0, 1.2, '#ff7a6a'); fx.puff(x, .6, .6, 4, 1, .6, .5);
          if (this.wall <= 0) { this.wall = 0; this.lose(); }
        }
      }
      if (this.over) this.after(dt);
    }
    win() {
      const s = this.wall / this.plan.wall; this.hp = 0;
      this.over = { win: true, wait: 2.7, at: 1, stars: s > .95 ? 3 : s > .5 ? 2 : 1, note: `${Math.round(this.time)} 秒で敵城を落とした` };
      const { fx, sfx, shake, slow } = this.ctx; sfx('boom'); shake(.9); slow(.3, .8); for (let i = 0; i < 8; i++) fx.puff(BB.rand(-5, 5), BB.rand(.5, 6), -CASTLE + 1, 7, .95, .89, .82, 1.15, 6); fx.burst(0, 3, -CASTLE + 1.5, 50, '#b99a94', { speed: 10, up: 10, size: .4, life: 1.4 });
    }
    lose() {
      this.over = { win: false, wait: 1.4, at: this.progress, stars: 0, note: `敵城の残り ${BB.fmt(this.hp)}(${Math.round((1 - this.progress) * 100)}%)` };
      const { fx, sfx, shake } = this.ctx; sfx('boom'); shake(.7); fx.puff(this.x, 1, 0, 16, 1, .85, .8, 1.4, 5); fx.burst(this.x, 1, 0, 26, '#5a6480', { speed: 7, up: 8, size: .3 });
    }
    after(dt) {
      const o = this.over, { fx, sfx } = this.ctx; if (!o.win) return; o.fall = (o.fall || 0) + dt; const R = this.R;
      if (this.castle) { this.castle.position.y = -9 * Math.min(1, o.fall / 2) ** 2; this.castle.position.x = Math.sin(o.fall * 60) * .08; if (Math.random() < dt * 20) fx.puff(BB.rand(-6, 6), .5, -CASTLE + 1.5 + BB.rand(2), 3, .93, .88, .82, 1.3, 3.5); }
      const k = Math.min(R.n, Math.ceil(R.n * dt * 3.2)); for (let i = 0; i < k; i++) { const j = (Math.random() * R.n) | 0; R.s[j] = 0; }
      if (Math.random() < dt * 7) { const a = BB.rand(-7, 7), h = BB.rand(5, 11), d = BB.rand(18, 34), c = BB.pick([[1, .8, .3], [.4, .8, 1], [1, .45, .5], [.6, 1, .6]]); fx.flash(a, h, -d, 5, ...c, .5); fx.sparkle(a, h, -d, 10, ...c, 2.2); sfx('pop'); }
    }

    draw() {
      const { crowds: C, texts, topTexts, bars, fx } = this.ctx, B = this.B, R = this.R, P = this.plan, idle = this.state === 'idle';
      if (this.hm) this.hm.material.uniforms.uFlash.value = this.hf * .35; if (this.castle) this.castle.material.uniforms.uFlash.value = this.cf * .22;
      const k = this.kick, lean = BB.clamp((this.x - (this.lx ?? this.x)) * 2.5, -.5, .5); this.lx = this.x;
      C.cannon.add(this.x, 0, Math.min(1, k) * .35, 1.12 + Math.min(1, k) * .05, -lean, 0, this.full ? .12 + Math.sin(this.t * 12) * .12 : 0, 0);
      C.mini.stride(.9, 16); C.miniFoe.stride(idle ? .15 : .7, idle ? 4 : 11); C.brute.stride(.5, 5);
      const lp = Math.log10;
      for (let i = 0; i < B.n; i++) { const s = B.s[i] / this.pow, a = B.a[i], g = lp(Math.max(1, s)); B.big[i] ? C.knight.add(B.x[i], 0, -B.d[i], 2.3 * a, 0, B.p[i], B.f[i], 0) : C.mini.add(B.x[i], 0, -B.d[i], (.98 + Math.min(.42, g * .085)) * (.4 + .6 * a), 0, B.p[i], B.f[i] > .02 ? B.f[i] : -Math.min(.75, Math.max(0, g - 1.2) * .28), 0); }
      for (let i = 0; i < R.n; i++) R.big[i] ? C.brute.add(R.x[i], 0, -R.d[i], 1.15, Math.PI, R.p[i], R.f[i] * .5, 0) : C.miniFoe.add(R.x[i], 0, -R.d[i], 1.02 * (.4 + .6 * R.a[i]), Math.PI, R.p[i], R.f[i] * .8, 0);
      C.knight.stride(.8, 11);
      for (const g of P.gates) texts.add('×' + g.m, g.x, .98 + g.pop * .1, -g.d + .14, 1.22 * (1 + g.pop * .1), 1, 1, 1, 1, .1);
      if (this.hedge > 0) topTexts.add(BB.fmt(this.hedge), P.ls * P.LX, 1.4, -10, 1.35 + this.hf * .15, 1, 1, 1);
      if (this.hp > 0) { topTexts.add(BB.fmt(this.hp), 0, 5.6, -CASTLE + 1, 2.3 + this.cf * .2, 1, .93, .85); bars.add(0, 4.0, -CASTLE + 1, 7, .75, this.hp / this.max); }
      if (!idle && !this.over) { bars.add(this.x, .1, 1.7, 2.3, .34, this.gauge, 1); }
      // 照準線
      if (!idle && !this.over) for (let i = 0; i < 6; i++) fx.glows.add(this.x, .1, -(2.4 + i * .8 + (this.t * 2 % .8)), .34, .7, .9, 1, .5 - i * .07, 0, 0, 1);
    }
    camera() {
      if (this.state === 'idle') return { x: Math.sin(this.t * .2) * 1.5, y: 21, d: -13, lx: 0, ly: 0, ld: 16, h: 46, off: .13 };
      return { x: this.x * .22, y: 22.5, d: -9.2, lx: this.x * .16, ly: 0, ld: 14.6, h: 37 };
    }
    hud() { return { label: '敵城', value: BB.fmt(this.hp), prog: this.progress, coins: this.coins, wall: this.wall, wallMax: this.plan.wall, flash: this.wf }; }
    reward() { const o = this.over, base = 34 + this.lv * 13; return Math.round((o.win ? base * (1 + (o.stars - 1) * .35) : base * .4 * Math.max(.2, o.at) + 5) + this.coins); }
  };
})();
