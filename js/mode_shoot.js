/* 防衛:樽を壊して強くなるか、迫る敵を撃つか */
(() => {
  const BB = window.BB, T = THREE;
  const HF = 6.5, RAIL = 2.9, LANE = 4.7, SLOT = 10.4, TW = 15.5, TR = 2.9, RISE = 3.25, GAP = 1.8, GA = 2.39996, RB = .74;
  const TURN = 6.2832 * TR;
  //              威力  連射  貫通 爆風
  const GUNS = [[1, 2.0, 0, 0], [1.7, 2.3, 0, 0], [1.8, 3.5, 0, 0], [3.3, 3.7, 1, 0], [5.6, 3.9, 0, 1.0], [9.5, 4.3, 2, 1.2]];
  const TROOPS = [2, 2, 3, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30];

  const path = (side, s) => {
    const dir = -side;
    if (s < TW - SLOT) return { x: side * LANE, y: 0, d: SLOT + s, yaw: 0 };
    const a = (s - (TW - SLOT)) / TR;
    return { x: side * (LANE + TR) + dir * Math.cos(a) * TR, y: a / 6.2832 * RISE, d: TW + Math.sin(a) * TR, yaw: dir * a };
  };

  // 敵の硬さ。ふつうの腕前の自動プレイが、その時期の強化(BB.par、端数は丸めない)で4割弱勝てる硬さを測り、なめらかにしたもの(1面は9割、そこから6面まで少しずつ難しく)
  const FORCE = [4, 2.83, 2.32, 2.85, 2.21, 1.96, 1.66, 1.55, 1.53, 1.52, 1.52, 1.51, 1.56, 1.61, 1.68, 1.75, 1.8, 1.83, 1.88, 1.95, 2, 2.03, 2.07, 2.11];
  const LATE = 2;
  const plan = lv => {
    const l = lv - 1, U = BB.par(lv), P = (1 + U / 6) * (1 + U * .1) * (1 + U * .06), k = P * (FORCE[l] || Math.min(2.28, 2 + l * .0085)), G = 1.43, waves = [], n = 7 + Math.min(4, lv >> 1);
    const late = i => 1 + LATE * BB.smooth(n - 6, n - 3, i); // 切り札が来るころから、敵も一段と硬くなる
    for (let i = 0; i < n; i++) {
      const w = { t: 2.5 + i * 6.8, n: Math.round(14 + i * 5.5 + Math.min(14, lv * 1.2)), hp: .85 * Math.pow(G, i) * k * late(i), v: 2.7 + Math.min(.8, lv * .05) };
      if (i % 3 === 2) w.elite = 3 + i + Math.min(6, lv >> 1);
      if (i > 1 && i % 3 === 0 && i < n - 1) w.brute = { hp: 30 * Math.pow(G * 1.03, i) * k * late(i), s: 1.45 };
      if (i === n - 1) w.boss = { hp: 34 * Math.pow(G * 1.03, i) * k * late(i), s: 2.15 };
      waves.push(w);
    }
    const right = [], left = [], e = 1.3 * Math.pow(P, .62);
    for (let i = 0; i < 32; i++) {
      
      right.push(i < TROOPS.length ? { hp: Math.round(20 * Math.pow(1.52, i) * e), add: TROOPS[i] } : { hp: Math.round(20 * Math.pow(1.52, 13) * Math.pow(1.7, i - 13) * e), add: 99 });
    }
    // 左の樽:武器と動物。動物は 先鋒(すぐ) → 中堅(中盤) → 切り札(終盤) の順に会う
    const items = [['pet', 0, 60], ['gun', 1, 110], ['gun', 2, 240], ['pet', 0, 330], ['coin', 0, 60], ['pet', 0, 820], ['gun', 3, 900], ['coin', 0, 300], ['gun', 4, 5200], ['coin', 0, 1150], ['pet', 0, 9500], ['coin', 0, 2100], ['gun', 5, 17000]], early = Math.min(1, .42 + l * .09); // 短い面ほど早く会える
    for (const [type, tier, hp] of items) left.push({ hp: Math.round(hp * e * early), type, tier });
    while (left.length < 32) left.push({ hp: 9000 * (left.length - 9), type: left.length % 5 ? 'coin' : 'pet' });
    return { waves, right, left };
  };

  BB.modes.shoot = class {
    constructor(ctx, lv, up) {
      this.ctx = ctx; this.lv = lv; this.id = 'shoot'; this.plan = plan(lv);
      this.N = 6 + up.a; this.dmg = 1 + up.b * .1; this.rate = 1 + up.c * .06; this.tier = 0;
      this.x = 0; this.t = 0; this.time = 0; this.rangeX = 5.2; this.coins = 0; this.state = 'idle'; this.over = null; this.pop = 0;
      this.u = []; this.foes = []; this.brutes = []; this.bolts = []; this.pool = []; this.wi = 0; this.rolls = [0, 0]; this.recoil = 0;
      this.q = [this.plan.left, this.plan.right].map(a => a.map(b => ({ ...b, max: b.hp, f: 0 })));
      this.off = [0, 0]; this.grid = new BB.Grid(16, 70, .8, -8, -4); this.kills = 0; this.lost = 0;
      this.total = this.plan.waves.reduce((s, w) => s + w.n + (w.elite || 0) + (w.brute ? 12 : 0) + (w.boss ? 30 : 0), 0);
      const { kinds } = BB.lineup(lv); let pn = 0; for (const b of this.q[0]) if (b.type === 'pet') b.pet = kinds[Math.min(pn++, 2)];
      this.pets = []; this.orbs = [];
      this.sync(true);
      // 待機画面でも橋の奥に敵が見えるようにしておく
      if (!BB.headless) for (let i = 0; i < 40; i++) this.foes.push(this.mk(BB.rand(-2.2, 2.2), 27 + BB.rand(9), 1, 0, true));
      if (!BB.headless) this.brutes.push({ x: 0, d: 37, hp: 1, max: 1, s: 1.5, v: 0, show: true, f: 0, p: 0, a: 0 });
    }
    mk(x, d, hp, v, show) { return { x, d, hp, max: hp, v, p: BB.rand(6.3), f: 0, show, e: 0 }; }
    get progress() { return BB.clamp(this.kills / this.total, 0, 1); }

    build(group) {
      const { world, toon } = this.ctx, d0 = -1.72 * 6, dm = 1.72 * 8, rail0 = 8.6;
      world.build(group, {
        halfW: HF,
        decks: [{ x0: -HF, x1: HF, d0, d1: TW }, { x0: -RAIL - .1, x1: RAIL + .1, d0: TW, d1: 110 }],
        merlons: [{ x: -HF - .2, d0, d1: dm }, { x: HF + .2, d0, d1: dm }],
        walls: [{ x: -HF - .1, d0, d1: dm, h: .66 }, { x: -RAIL - .05, d0: rail0, d1: 110, h: .9 }, { x: RAIL - .05, d0: rail0, d1: TW, h: .9 }],
      });
      const rg = world.stone(BB.M.rail(100)), pg = world.stone(BB.M.railPost());
      for (const k of [-1, 1]) {
        const r = new T.Mesh(rg, toon); r.position.set(k * RAIL, 0, -(rail0 + 50)); group.add(r);
        for (let i = 0; i < 14; i++) { const p = new T.Mesh(pg, toon); p.position.set(k * RAIL, 0, -(rail0 + i * 7)); group.add(p); }
        const col = new T.Mesh(world.stone(BB.M.column(1.75, 24)), toon); col.position.set(k * (LANE + TR), -9, -TW); group.add(col);
        const sp = new T.Mesh(world.stone(BB.M.spiral(TR, 3.6, RISE, -k)), toon); sp.position.set(k * (LANE + TR), -.02, -TW); group.add(sp);
      }
      this.group = group;
    }
    start() { this.state = 'run'; this.foes = this.foes.filter(f => !f.show); this.brutes = this.brutes.filter(b => !b.show); }

    sync(first) {
      const want = Math.min(60, Math.ceil(this.N)), u = this.u;
      while (u.length < want) { const s = u.length ? BB.pick(u) : { x: 0, d: 0 }; u.push({ x: s.x + BB.rand(-.2, .2), d: s.d - .1, p: BB.rand(6.3), s: first ? 1 : 0, cd: BB.rand(.5), k: 0 }); }
      while (u.length > want) {
        const o = u.splice((Math.random() * u.length) | 0, 1)[0];
        this.ctx.fx.ghost(this.ctx.crowds['archer' + this.tier], this.x + o.x, .1, -o.d, 1.05, 0); this.ctx.fx.puff(this.x + o.x, .6, -o.d, 2, .8, .88, 1);
      }
    }
    hurt(n) {
      this.lost += Math.min(n, this.N); this.N = Math.max(0, this.N - n); this.sync(); this.hit = 1;
      if (this.N <= 0 && !this.over) {
        const left = this.total - this.kills;
        this.over = { win: false, wait: 1.4, stars: 0, at: this.progress, note: this.progress > .75 ? 'あと一歩だった。守りきるまでもう少し' : `第 ${this.wi} 波で突破された` };
      }
    }

    grant(side) {
      const b = this.q[side].shift(), { fx, sfx, shake, toast } = this.ctx, x = (side ? 1 : -1) * LANE, z = -SLOT;
      this.off[side] = GAP;
      fx.burst(x, .9, z, 22, '#d98a3e', { speed: 6, up: 7, size: .3, long: 2.2, life: .9 }); fx.puff(x, .8, z, 6, 1, .95, .85, 1); fx.flash(x, 1.2, z, 5, 1, .85, .4, .3);
      sfx('break'); shake(.18);
      if (b.add) { this.N += b.add; this.pop = 1; this.sync(); fx.float('+' + b.add, this.x, 2.6, -1, 1.5, b.add > 50 ? '#ffd84f' : '#8fe0ff', 1.1); fx.ring(this.x, 0, 6, .4, .8, 1); sfx('gate'); }
      else if (b.type === 'coin') { const c = 4 + this.lv; this.coins += c; fx.sparkle(x, 1.4, z, 8, 1, .85, .3); sfx('coin'); }
      else if (b.type === 'pet') { this.join(b.pet, x); fx.sparkle(x, 1.4, z, 14, .5, .8, 1); }
      else { this.tier = Math.max(this.tier, b.tier); this.pop = 1; this.ctx.archer(this.tier); toast(BB.M.TIERS[this.tier].name + 'を手に入れた'); fx.ring(this.x, 0, 8, 1, .8, .3); fx.sparkle(this.x, 1, 0, 16, 1, .85, .4, 2); sfx('multi'); }
    }

    join(k, x) {
      const had = this.pets.find(p => p.k0 === k), { toast, sfx } = this.ctx, name = BB.PETS[k].name; sfx('multi');
      if (had) { had.n++; had.pop = 1; return toast(name + 'が強くなった'); }
      this.pets.push({ k0: k, n: 1, x, ax: x, d: SLOT, ad: SLOT, y: 1.5, yaw: 3.14, pitch: 0, go: 0, k: 0, on: 0, join: 0, pop: 1, t: 1, ph: BB.rand(6.3) }); toast(BB.PETS[k].ace ? '切り札 ' + name + '!' : name + 'が仲間になった');
      if (BB.PETS[k].ace) { const { fx, slow, shake } = this.ctx; slow(.35, .7); shake(.35); sfx('cry'); fx.flash(x, 2.4, -SLOT, 16, 1, .85, .4, .6); fx.ring(x, -SLOT, 14, 1, .8, .3, .7); fx.sparkle(x, 2.4, -SLOT, 30, 1, .85, .4, 3); }
    }
    get volley() { return this.N * GUNS[this.tier][0] * this.dmg; }

    spawn(w) {
      const { toast, sfx } = this.ctx, D = 50, place = i => [BB.rand(-2.3, 2.3), D + ((i / 6) | 0) * .62 + BB.rand(-.2, .2)];
      for (let i = 0; i < w.n; i++) { const [x, d] = place(i); this.foes.push(this.mk(x, d, w.hp, w.v * BB.rand(.95, 1.06))); }
      if (w.elite) for (let i = 0; i < w.elite; i++) { const f = this.mk(BB.rand(-2, 2), D - 1.5 - BB.rand(1.5), w.hp * 4, w.v * 1.05); f.e = 1; this.foes.push(f); }
      const b = w.boss || w.brute;
      if (b) { this.brutes.push({ x: BB.rand(-.6, .6), d: D + 5, hp: b.hp, max: b.hp, s: b.s, v: w.boss ? 2.0 : 2.1, f: 0, p: BB.rand(6), a: 0, boss: !!w.boss, cd: 0 }); if (w.boss) { toast('大鬼の頭領が来る!'); sfx('horn'); } }
      else if (this.wi === 1) sfx('horn');
    }

    killFoe(i, pow = 1) {
      const f = this.foes[i], { fx, crowds, sfx } = this.ctx;
      this.kills += 1; this.foes[i] = this.foes[this.foes.length - 1]; this.foes.pop();
      fx.ghost(f.e ? crowds.elite : crowds.foe, f.x, .1, -f.d, f.e ? 1.35 : 1, Math.PI, pow); fx.burst(f.x, .7, -f.d, 3, f.e ? '#c23a86' : '#ff4a4a', { speed: 4, size: .15 }); sfx('pop');
    }
    killBrute(b) {
      const { fx, sfx, shake, slow } = this.ctx;
      this.brutes.splice(this.brutes.indexOf(b), 1); this.kills += b.boss ? 30 : 12; this.coins += b.boss ? 20 : 6;
      fx.burst(b.x, 2, -b.d, 40, '#ff4a4a', { speed: 9, up: 10, size: .34, life: 1.1 }); fx.puff(b.x, 1.5, -b.d, 12, 1, .8, .75, 1.6, 4); fx.flash(b.x, 2, -b.d, 11, 1, .7, .4, .4); fx.ring(b.x, -b.d, 13, 1, .7, .4, .6);
      sfx('boom'); shake(b.boss ? .8 : .45); slow(.3, b.boss ? .8 : .25);
    }
    blast(x, d, r, dmg, push = 0) {
      const f = this.foes;
      for (let i = f.length - 1; i >= 0; i--) { const e = f[i], dx = e.x - x, dd = e.d - d; if (dx * dx + dd * dd < r * r) { e.hp -= dmg; e.f = 1; e.d += push; if (e.hp <= 0) this.killFoe(i, 1.5); } }
      for (const b of [...this.brutes]) { const dx = b.x - x, dd = b.d - d; if (dx * dx + dd * dd < (r + b.s * .6) ** 2) { b.hp -= dmg; b.f = 1; b.d += push * .3; if (b.hp <= 0) this.killBrute(b); } }
    }

    update(dt, input) {
      const { fx, sfx, shake } = this.ctx; this.t += dt; this.pop = Math.max(0, this.pop - dt * 4); this.hit = Math.max(0, (this.hit || 0) - dt * 4);
      const u = this.u, n = u.length, sp = Math.min(.62, 2.7 / Math.sqrt(n + 3)); this.R = sp * Math.sqrt(n) + .25;
      const kf = 1 - Math.exp(-8 * dt);
      for (let i = 0; i < n; i++) { const o = u[i], q = sp * Math.sqrt(i + .4), a = i * GA; o.x += (Math.cos(a) * q - o.x) * kf; o.d += (Math.sin(a) * q * .95 - o.d) * kf; o.s = Math.min(1, o.s + dt * 5); o.k = Math.max(0, o.k - dt * 9); }
      for (const s of [0, 1]) { if (this.off[s] > 0) { const p = this.off[s]; this.off[s] = Math.max(0, p - dt * 5.5); this.rolls[s] += (p - this.off[s]) / RB; } for (let i = 0; i < 2; i++) if (this.q[s][i]) this.q[s][i].f = Math.max(0, this.q[s][i].f - dt * 9); }
      if (this.state === 'idle') { for (const f of this.foes) f.d = 27 + ((f.d - 27) % 9); return; }

      const lim = HF - .4 - Math.min(this.R, 2.0), px = this.x; input.x = BB.clamp(input.x, -lim, lim);
      this.x = BB.damp(this.x, input.x, 15, dt); this.vx = (this.x - px) / dt;
      if (this.over) { this.after(dt); this.moveBolts(dt); return; }
      this.time += dt;
      const W = this.plan.waves;
      // 倒しきったら次の波を前倒しで出す
      if (this.wi < W.length && (this.time >= W[this.wi].t || (this.foes.length + this.brutes.length === 0 && this.wi > 0))) { const w = W[this.wi++]; if (this.time < w.t) { const sh = w.t - this.time; for (let i = this.wi; i < W.length; i++) W[i].t -= sh; } this.spawn(w); }

      this.shoot(dt); this.moveBolts(dt); this.moveFoes(dt); this.pets.forEach((p, j) => BB.petStep(this, p, j, dt)); BB.orbStep(this, dt);
      if (!this.over && this.wi >= W.length && !this.foes.length && !this.brutes.length) {
        const s = this.lost / (this.N + this.lost), next = BB.lineup(this.lv + 1).fresh;
        this.over = { win: true, wait: 2.2, at: 1, stars: s < .02 ? 3 : s < .12 ? 2 : 1, note: `${BB.fmt(this.N)} 人の弩兵で守りきった${next ? `。次の戦場から${BB.PETS[next].name}が加わる` : ''}` }; sfx('win0');
      }
    }
    after(dt) {
      const { fx, sfx } = this.ctx; this.pets.forEach((p, j) => { if (p.on) { p.on = 0; p.pitch = 0; } BB.petStep(this, p, j, dt, this.over.win); if (!this.over.win) p.t = 9; }); BB.orbStep(this, dt);
      if (this.over.win && Math.random() < dt * 7) { const a = BB.rand(-6, 6), h = BB.rand(5, 10), c = BB.pick([[1, .8, .3], [.4, .8, 1], [1, .45, .5], [.6, 1, .6]]); fx.flash(a, h, -12, 4, ...c, .5); fx.sparkle(a, h, -12, 10, ...c, 1.8); sfx('pop'); }
      if (!this.over.win) for (const f of this.foes) f.d -= dt * 4;
    }

    shoot(dt) {
      const g = GUNS[this.tier], iv = 1 / (g[1] * this.rate), V = this.u.length, dm = g[0] * this.dmg * this.N / V, side = this.x < -2.45 ? 0 : this.x > 2.45 ? 1 : -1, C = BB.M.TIERS[this.tier].bolt;
      this.side = side;
      // 近い敵から順に狙う候補をつくる
      let near = null;
      if (side < 0) {
        near = []; let far = 1e9;
        for (const b of this.brutes) if (b.d < 34) near.push(b);
        for (const f of this.foes) far = Math.min(far, f.d);
        if (far < 34) for (const f of this.foes) { if (f.d < far + 3.5) near.push(f); if (near.length > 26) break; }
      }
      for (const o of this.u) {
        o.cd -= dt; if (o.cd > 0) continue; o.cd += iv * BB.rand(.92, 1.08); o.k = 1;
        const x = this.x + o.x, d = o.d + .5; let tx, td;
        if (side >= 0 && this.q[side].length) { tx = (side ? 1 : -1) * LANE + BB.rand(-.55, .55); td = SLOT; }
        else if (near && near.length) { const f = near[(Math.random() * near.length) | 0], fl = (f.d - d) / 40; tx = f.x + BB.rand(-.15, .15); td = f.d - (f.v || 0) * fl; }
        else { tx = BB.clamp(x, -2.4, 2.4); td = 30; }
        const dx = tx - x, dd = Math.max(td - d, .6), l = Math.hypot(dx, dd), b = this.pool.pop() || {};
        b.x = x; b.d = d; b.vx = dx / l * 40; b.vd = dd / l * 40; b.dm = dm; b.p = g[2]; b.b = g[3]; b.l = .95; b.last = null; b.dx = dx / l; b.dd = dd / l; this.bolts.push(b);
      }
      this.ctx.sfx('shot'); this.boltCol = C;
    }

    moveBolts(dt) {
      const B = this.bolts, G = this.grid, { fx } = this.ctx, foes = this.foes; G.clear();
      for (let i = 0; i < foes.length; i++) { const f = foes[i], c = G.at(f.x, f.d); f.nx = G.head[c]; G.head[c] = i; G.b[c]++; }
      const dead = [], C = this.boltCol || [1, 1, 1];
      for (let i = B.length - 1; i >= 0; i--) {
        const b = B[i]; b.l -= dt; let gone = b.l <= 0;
        for (let st = 0; st < 2 && !gone; st++) {
          b.x += b.vx * dt / 2; b.d += b.vd * dt / 2;
          // 樽
          if (b.d > SLOT - .75 && b.d < SLOT + 1.2 && Math.abs(b.x) > 3.3) {
            const s = b.x > 0 ? 1 : 0, q = this.q[s][0];
            if (q && this.off[s] < .5) { q.hp -= b.dm; q.f = 1; gone = true; if (Math.random() < .5) fx.burst(b.x, .9, -SLOT + .8, 1, '#e69c4e', { speed: 3, size: .13 }); fx.flash(b.x, .9, -SLOT + .85, 1.0, ...C, .1); this.ctx.sfx('wood'); if (q.hp <= 0) this.grant(s); break; }
          }
          for (const r of this.brutes) { const dx = r.x - b.x, dd = r.d - b.d, R = r.s * .62; if (b.last !== r && dx * dx + dd * dd < R * R) { r.hp -= b.dm; r.f = 1; b.last = r; fx.flash(b.x, 1.4, -b.d, 1.1, ...C, .1); this.ctx.sfx('hit'); if (b.b) this.boom(b); if (r.hp <= 0) this.killBrute(r); if (b.p-- <= 0) gone = true; break; } }
          if (gone) break;
          const cx = G.ix(b.x), cy = G.iy(b.d);
          for (let yy = Math.max(0, cy - 1); yy <= Math.min(G.h - 1, cy + 1) && !gone; yy++) for (let xx = Math.max(0, cx - 1); xx <= Math.min(G.w - 1, cx + 1) && !gone; xx++) {
            for (let k = G.head[yy * G.w + xx]; k >= 0; k = foes[k].nx) {
              const f = foes[k]; if (f.hp <= 0 || b.last === f) continue; const dx = f.x - b.x, dd = f.d - b.d, R = f.e ? .5 : .4;
              if (dx * dx + dd * dd < R * R) { f.hp -= b.dm; f.f = 1; f.d += .05; b.last = f; if (b.b) this.boom(b, dead); if (f.hp <= 0) dead.push(f); if (b.p-- <= 0) gone = true; break; }
            }
          }
        }
        if (gone) { this.pool.push(b); B[i] = B[B.length - 1]; B.pop(); }
      }
      if (dead.length) for (let i = foes.length - 1; i >= 0; i--) if (foes[i].hp <= 0) this.killFoe(i);
    }
    boom(b, dead) {
      const { fx } = this.ctx, C = this.boltCol; fx.flash(b.x, .8, -b.d, b.b * 3.4, ...C, .16);
      if (Math.random() < .3) fx.puff(b.x, .6, -b.d, 1, 1, .9, .8, .7);
      const G = this.grid, cx = G.ix(b.x), cy = G.iy(b.d);
      for (let yy = Math.max(0, cy - 1); yy <= Math.min(G.h - 1, cy + 1); yy++) for (let xx = Math.max(0, cx - 1); xx <= Math.min(G.w - 1, cx + 1); xx++)
        for (let k = G.head[yy * G.w + xx]; k >= 0; k = this.foes[k].nx) { const f = this.foes[k]; if (f.hp > 0 && f !== b.last && (f.x - b.x) ** 2 + (f.d - b.d) ** 2 < b.b * b.b) { f.hp -= b.dm * .5; f.f = 1; if (f.hp <= 0 && dead) dead.push(f); } }
    }

    moveFoes(dt) {
      const G = this.grid, F = this.foes, { fx, sfx, shake } = this.ctx, R = this.R; let lost = 0;
      for (let i = F.length - 1; i >= 0; i--) {
        const f = F[i]; f.f = Math.max(0, f.f - dt * 7);
        const cx = G.ix(f.x), cy = G.iy(f.d), c = cy * G.w + cx;
        let vx = 0, vd = -f.v;
        if (cx > 0 && cx < G.w - 1) vx += (G.b[c - 1] - G.b[c + 1]) * .5;
        if (cy > 0 && cy < G.h - 1) vd += BB.clamp((G.b[c - G.w] - G.b[c + G.w]) * .22, -.8, 1.2);
        if (f.d < 9.2) { const dx = this.x - f.x, dd = -f.d, l = Math.hypot(dx, dd) || 1; vx += dx / l * f.v * 1.25; if (f.d > 0) vd = dd / l * f.v * 1.15 - .6; else vd = dd / l * f.v; }
        f.x += vx * dt; f.d += vd * dt;
        const L = f.d > 8.4 ? RAIL - .4 : HF - .35; f.x = BB.clamp(f.x, -L, L);
        const dx = f.x - this.x, dd = f.d; if (dx * dx + dd * dd < (R + .25) ** 2) { lost += f.e ? 3 : 1; fx.flash(f.x, .8, -f.d, 1.4, 1, .6, .4, .15); this.killFoe(i); }
      }
      for (const b of this.brutes) {
        b.f = Math.max(0, b.f - dt * 6); b.a = Math.max(0, b.a - dt * 1.6);
        const dx = this.x - b.x, dd = -b.d, l = Math.hypot(dx, dd), stop = R + b.s * .55 + .35;
        if (l > stop) { const s = b.v * dt; if (b.d < 10) { b.x += dx / l * s; b.d += dd / l * s; } else b.d -= s; }
        else { b.cd -= dt; if (b.cd <= 0) { b.cd = 1.15; b.a = 1; const k = Math.ceil((b.boss ? 5 : 3) + this.N * (b.boss ? .16 : .1)); lost += k; shake(.4); sfx('boom'); fx.ring(b.x + dx * .5, -(b.d + dd * .5), 5, 1, .5, .3); fx.puff(b.x + dx * .5, .3, -(b.d + dd * .5), 8, 1, .9, .8, .9, 4); } }
      }
      if (lost) { fx.float('-' + lost, this.x, 2.6, -.5, 1.2, '#ff7a6a'); sfx('hurt'); shake(.12); this.hurt(lost); }
    }

    draw() {
      const { crowds: C, texts, topTexts, bars, bolts, fx } = this.ctx, A = C['archer' + this.tier], idle = this.state === 'idle', go = Math.min(1, Math.abs(this.vx || 0) / 4);
      A.stride(.06 + go * .6, 4 + go * 9);
      const cheer = this.over && this.over.win, lean = BB.clamp((this.vx || 0) * -.04, -.4, .4);
      const face = this.side === 0 ? .3 : this.side === 1 ? -.3 : 0; this.fc = (this.fc || 0) * .85 + face * .15;
      for (const o of this.u) A.add(BB.clamp(this.x + o.x, -HF + .3, HF - .3), cheer ? Math.abs(Math.sin(this.t * 7 + o.p)) * .7 : 0, -o.d, 1.05 * (o.s < 1 ? o.s * (1 + Math.sin(o.s * 3.14) * .5) : 1), lean + this.fc, idle ? o.p : o.p * .2, this.pop * .16, o.k * .13);
      C.foe.stride(idle ? .1 : .75, idle ? 3 : 10); C.elite.stride(.7, 9);
      for (const f of this.foes) f.e ? C.elite.add(f.x, 0, -f.d, 1.35, Math.PI, f.p, f.f * .7, 0) : C.foe.add(f.x, 0, -f.d, 1, Math.PI, f.p, f.f * .7, 0);
      C.brute.stride(idle ? .05 : .5, idle ? 2 : 4.5);
      for (const b of this.brutes) {
        C.brute.add(b.x, b.a > 0 ? Math.sin(b.a * 3.14) * .4 : 0, -b.d, b.s, Math.PI + BB.clamp((this.x - b.x) * (b.d < 10 ? -.12 : 0), -.6, .6), b.p, b.f * .4, b.a > 0 ? -Math.sin(b.a * 3.14) * .5 : 0);
        if (!b.show && b.d < 48) { bars.add(b.x, b.s * 2.55, -b.d, b.boss ? 4.2 : 2.8, .42, b.hp / b.max); if (b.boss) topTexts.add(BB.fmt(b.hp), b.x, b.s * 2.85, -b.d, 1, 1, .85, .8); }
      }
      for (const s of [0, 1]) {
        const sd = s ? 1 : -1, q = this.q[s];
        for (let i = 0; i < q.length; i++) {
          const p = path(sd, i * GAP + this.off[s]), b = q[i], w = i ? 0 : b.f, gold = b.type && b.type !== 'coin' || b.add >= 99;
          (gold ? C.barrelG : C.barrel).add(p.x, p.y + RB, -p.d, 1 + w * .07, p.yaw, 0, w * .35, this.rolls[s] - i * GAP / RB);
          if (b.add && (i < 4 || i % 2 === 0 || b.add >= 99)) {
            const y = p.y + 1.95 + (i ? 0 : .35 + Math.sin(this.t * 3) * .06), k = i ? .72 : 1.05; (b.add >= 99 ? C.plaqueG : C.plaqueB).add(p.x, y, -p.d, k, 0, 0, i ? 0 : b.f * .25, 0);
            if (p.d < 19) texts.add('+' + b.add, p.x, y, -p.d + .13, .88 * k, 1, 1, 1, 1, .15);
          } else if (gold) {
            const y = p.y + 2.0 + Math.sin(this.t * 2.4 + i) * .12, yaw = this.t * 1.2 + i;
            if (p.d < 19 || i > 8) fx.glows.add(p.x, y + .1, -p.d, i ? 3 : 4.2, 1, .75, .25, .5 + Math.sin(this.t * 4) * .08);
            if (b.pet) { C[b.pet].stride(0); C[b.pet].add(p.x, y - (i ? 0 : .5), -p.d, BB.PETS[b.pet].s * (i ? .66 : .8), Math.PI + Math.sin(this.t) * .6, i, 0, 0); } else if (b.type === 'gun') C['bow' + b.tier].add(p.x, y, -p.d, i ? .85 : 1.1, .5 + Math.sin(yaw) * .5, 0, 0, .55);
          }
          if (!i) topTexts.add(BB.fmt(Math.ceil(b.hp)), p.x, .82, -p.d + .95, 1.1 + b.f * .12, 1, 1, 1);
        }
      }
      for (const p of this.pets) { C[p.k0].stride(p.go * .75); C[p.k0].add(p.x, p.y, -p.d, BB.PETS[p.k0].s * (1 + (p.n - 1) * .12 + p.pop * .25), p.yaw, p.ph, p.pop * .4, p.pitch); }
      for (const o of this.orbs) if (o.y) { fx.glows.add(o.x, o.y, -o.d, 2.6, 1, .45, .1, .9); fx.glows.add(o.x, o.y, -o.d, 1.3, 1, .95, .6, 1); }
      const c = this.boltCol; if (c) for (const b of this.bolts) bolts.add(b.x, .95, -b.d, 1.7, b.dx, -b.dd, this.tier > 3 ? .5 : .36, c[0], c[1], c[2]);
      if (!idle && this.N > 0) topTexts.add(BB.fmt(this.N), this.x, 2.05, -(this.R * .2), 1.0 + this.pop * .45, ...(this.hit > 0 ? [1, .5, .45] : [1, 1, 1]));
    }
    camera() {
      if (this.state === 'idle') return { x: Math.sin(this.t * .22) * .8, y: 11.5, d: -10, lx: 0, ly: 1, ld: 9.6, h: 40, off: .19 };
      return { x: this.x * .5, y: 14.2, d: -8.2, lx: this.x * .5, ly: 0, ld: 7.3, h: 37 };
    }
    hud() { const n = this.plan.waves.length; return { label: '波', value: `${Math.min(this.wi, n)}/${n}`, prog: this.progress, coins: this.coins }; }
    reward() { const o = this.over, base = 36 + this.lv * 13; return Math.round((o.win ? base * (1 + (o.stars - 1) * .35) : base * .4 * o.at + 5) + this.coins); }
  };
  BB.shootPlan = plan;
})();
