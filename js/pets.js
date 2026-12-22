/* 倍々兵団 — 防衛で仲間になる動物たち。1匹ずつ技がちがう
   act は技の1コマ分。終わったら true を返す。威力 pow は「兵団の一斉射1回分」の何倍か。
   (威力や間隔を変えたら、mode_shoot.js の FORCE を測り直すこと) */
(() => {
  const BB = window.BB;
  let serial = 0;
  const turn = (p, want, dt, k = 12) => { let a = want - p.yaw; a -= Math.round(a / 6.2832) * 6.2832; p.yaw += a * (1 - Math.exp(-k * dt)); };
  // 広場から細い橋へ、欄干をよけて入る道すじ
  const lane = (p, d) => BB.lerp(p.sx, p.tx, BB.smooth(p.sd, Math.max(p.sd + 1, 7.4), d));
  const run = (p, dt, v) => { const x = p.x; p.d += v * dt; p.x = lane(p, p.d); p.go = 1; turn(p, Math.atan2(x - p.x, v * dt), dt); };
  // 持ち場へ走ってもどる
  const back = (p, dt, v) => {
    const far = p.d > 8, tx = far ? BB.clamp(p.hx, -2.2, 2.2) : p.hx, td = far ? 7.4 : p.hd, dx = tx - p.x, dd = td - p.d, l = Math.hypot(dx, dd), s = Math.min(l, v * dt);
    p.y = Math.max(0, p.y - 9 * dt); p.go = 1; if (l < .25 && !far) { p.y = 0; return true; }
    p.x += dx / l * s; p.d += dd / l * s; if (l > .8) turn(p, Math.atan2(-dx, dd), dt); return false;
  };
  // 通り道の敵を、1回の技につき1度だけはね飛ばす
  const sweep = (m, p, hw, hd, dm, push, side, big = 1) => { // big は大鬼への倍率
    let n = 0;
    for (let i = m.foes.length - 1; i >= 0; i--) {
      const f = m.foes[i], dx = f.x - p.x; if (f.tg === p.tag || Math.abs(dx) > hw || Math.abs(f.d - p.d) > hd) continue;
      f.tg = p.tag; f.hp -= dm; f.f = 1; f.d += push; f.x += Math.sign(dx || 1) * side; n++; if (f.hp <= 0) m.killFoe(i, 1.6);
    }
    for (const b of [...m.brutes]) if (b.tg !== p.tag && Math.abs(b.x - p.x) < hw + b.s * .6 && Math.abs(b.d - p.d) < hd + b.s * .4) { b.tg = p.tag; b.hp -= dm * big; b.f = 1; b.d += push * .3; n++; if (b.hp <= 0) m.killBrute(b); }
    return n;
  };
  // 固まっている所を探す。大鬼がいれば優先。skip は、もう狙った所
  const aim = (m, far, near = 0, skip = []) => {
    let best = 0, r = null; const free = o => skip.every(q => Math.hypot(q.x - o.x, q.d - o.d) > 2.4);
    for (const b of m.brutes) if (b.d < far && b.d > near && free(b)) { best = 9; r = { x: b.x, d: b.d }; }
    for (let k = 0; k < 14 && m.foes.length; k++) { const f = BB.pick(m.foes); if (f.d > far || f.d < near || !free(f)) continue; const s = m.grid.b[m.grid.at(f.x, f.d)] + (36 - f.d) * .12; if (s > best) { best = s; r = { x: f.x, d: f.d }; } }
    return r;
  };
  const to = (p, t) => { p.sx = p.x; p.sd = p.d; p.tx = BB.clamp(t.x, -2.3, 2.3); p.td = t.d; p.tag = ++serial; p.k = 0; p.step = 0; };

  BB.PETS = {
    // 急降下して爆風
    griffon: {
      name: '鷲獅子', s: 1.5, cd: 4, pow: 11, sky: 1, ace: 1, pace: 0,
      start(m, p) { const t = aim(m, 36, 3); if (!t) return false; to(p, t); p.tx = t.x; p.td = t.d - .8; p.hit = 0; return true; },
      act(m, p, dt, dm) {
        const { fx, sfx, shake } = m.ctx; p.k += dt * 1.5; const k = p.k;
        p.y = k < .5 ? BB.lerp(3.6, .9, BB.smooth(0, .5, k)) : BB.lerp(.9, 5, BB.smooth(.5, 1, k)); p.x = BB.lerp(p.sx, p.tx, Math.min(1, k * 2)); p.d = BB.lerp(p.sd, p.td, Math.min(1, k * 2)) + Math.max(0, k - .5) * 9;
        p.yaw = k < .5 ? Math.atan2(p.sx - p.tx, p.td - p.sd) : p.yaw * Math.exp(-6 * dt); p.pitch = k < .5 ? -.5 : 0;
        if (!p.hit && k > .5) { p.hit = 1; m.blast(p.tx, p.td, 3.6, dm, .8); fx.flash(p.tx, 1, -p.td, 12, .4, .75, 1, .4); fx.ring(p.tx, -p.td, 12, .5, .8, 1, .5); fx.ring(p.tx, -p.td, 7, 1, .85, .4, .35); fx.puff(p.tx, .5, -p.td, 14, .85, .93, 1, 1.3, 6); fx.sparkle(p.tx, 1, -p.td, 12, 1, .85, .4, 2.2); sfx('boom'); shake(.42); }
        return k >= 1;
      },
    },
    // 一直線に駆け抜けて、列ごと切り裂く
    wolf: {
      name: '白狼', s: 1.3, cd: 2.8, pow: 6, pace: 17,
      start(m, p) { const t = aim(m, 26); if (!t) return false; to(p, t); p.end = Math.min(32, Math.max(t.d + 7, p.d + 9)); m.ctx.sfx('slice'); return true; },
      act(m, p, dt, dm) {
        const { fx, sfx } = m.ctx; p.k += dt;
        if (p.step) return back(p, dt, 24);
        if (p.k < .16) { p.pitch = .16; return false; }
        p.pitch = 0; run(p, dt, 30); p.y = Math.abs(Math.sin(p.k * 9)) * .35;
        fx.flash(p.x, .8, -p.d + .8, 2.4, .55, .8, 1, .2); if (Math.random() < .5) fx.puff(p.x, .2, -p.d + .6, 1, .92, .96, 1, .5, 1);
        if (sweep(m, p, 1.6, 1.2, dm, .5, .3)) { sfx('slice'); fx.flash(p.x, .9, -p.d - .3, 3.4, .8, .93, 1, .14); }
        if (p.d >= p.end) { p.step = 1; fx.ring(p.x, -p.d, 4, .7, .9, 1, .35); }
        return false;
      },
    },
    // 近くまで来た敵へ跳びかかり、地面を叩いて押し返す
    bear: {
      name: '大熊', s: 1.6, cd: 2.4, pow: 9, pace: 12,
      start(m, p) { const t = aim(m, 24); if (!t) return false; to(p, t); return true; },
      act(m, p, dt, dm) {
        const { fx, sfx, shake } = m.ctx; p.k += dt;
        if (p.step === 0) { if (p.d < p.td - 3.4 && p.k < 1.1) { run(p, dt, 16); p.td -= 2.8 * dt; return false; } p.step = 1; p.k = 0; p.ax = p.x; p.ad = p.d; const t = aim(m, p.d + 6, p.d - 2); if (t) { p.tx = BB.clamp(t.x, -2.3, 2.3); p.td = t.d - 1.2; } } // 走る間に敵も動くので、跳ぶ前に狙い直す
        if (p.step === 1) {
          const k = Math.min(1, p.k / .42); p.x = BB.lerp(p.ax, p.tx, k); p.d = BB.lerp(p.ad, p.td, k); p.y = 4 * k * (1 - k) * 2.6; p.pitch = k < .6 ? .7 * Math.sin(k / .6 * 1.57) : BB.lerp(.7, -.35, (k - .6) / .4); p.go = 0;
          if (k >= 1) { p.step = 2; p.k = 0; p.y = 0; m.blast(p.x, p.d, 3.3, dm, 2.4); fx.ring(p.x, -p.d, 11, 1, .8, .45, .5); fx.flash(p.x, .8, -p.d, 7, 1, .75, .4, .28); fx.puff(p.x, .3, -p.d, 12, .95, .88, .78, 1.2, 6); fx.burst(p.x, .3, -p.d, 14, '#b08a62', { speed: 7, up: 7, size: .24 }); sfx('boom'); shake(.38); }
          return false;
        }
        if (p.k < .28) { p.pitch = -.35 * (1 - p.k / .28); p.go = 0; return false; }
        p.pitch = 0; return back(p, dt, 15);
      },
    },
    // その場から狐火を3つ、別々の所へ飛ばす
    fox: {
      name: '火狐', s: 1.25, cd: 3.4, pow: 2.6, pace: 13,
      start(m, p) { const a = []; for (let i = 0; i < 3; i++) { const t = aim(m, 34, 2, a) || (a.length && a[a.length - 1]); if (t) a.push(t); } if (!a.length) return false; p.at = a; p.k = 0; p.step = 0; return true; },
      act(m, p, dt, dm) {
        const { fx, sfx } = m.ctx; p.k += dt; p.pitch = .3 * Math.sin(Math.min(1, p.k / .7) * 3.14); turn(p, 0, dt);
        if (p.step < p.at.length && p.k > .12 + p.step * .16) { const t = p.at[p.step], i = p.step++; m.orbs.push({ sx: p.x, sd: p.d - .4, sy: 2.1, tx: t.x, td: t.d - .6, bend: (i - 1) * 2.2, k: 0, dm }); fx.flash(p.x, 2.1, -p.d + .4, 3, 1, .6, .2, .2); sfx('thump'); }
        return p.k > .75;
      },
    },
    // 橋いっぱいの突進。遅いが、止まらない
    elephant: {
      name: '戦象', s: 1.8, cd: 4.9, pow: 7.8, pace: 9,
      start(m, p) { const t = aim(m, 24); if (!t) return false; to(p, { x: t.x * .4, d: t.d }); p.end = Math.min(30, t.d + 7); p.st = 0; m.ctx.sfx('horn'); return true; },
      act(m, p, dt, dm) {
        const { fx, sfx, shake } = m.ctx; p.k += dt;
        if (p.step) return back(p, dt, 15);
        if (p.k < .35) { p.pitch = .28 * Math.sin(p.k / .35 * 3.14); return false; }
        p.pitch = 0; run(p, dt, 14); p.st -= dt;
        if (p.st <= 0) { p.st = .19; shake(.13); fx.puff(p.x + BB.rand(-.8, .8), .2, -p.d + .8, 3, .95, .9, .82, .9, 2.4); fx.ring(p.x, -p.d, 4.5, 1, .9, .7, .3); }
        if (sweep(m, p, 2.6, 1.5, dm, 1.6, .5, 2.2)) { sfx('hit'); fx.flash(p.x, 1, -p.d - 1, 4.5, 1, .85, .55, .16); }
        if (p.d >= p.end) { p.step = 1; fx.puff(p.x, .4, -p.d, 6, .95, .9, .82, 1.1, 3); }
        return false;
      },
    },
    // 敵の頭上を3回跳ね、着地のたびに杵の一撃
    rabbit: {
      name: '月兎', s: 1.3, cd: 3.8, pow: 2, pace: 14,
      start(m, p) { const a = []; for (let i = 0; i < 3; i++) { const t = aim(m, 27, 0, a); if (t) a.push(t); } if (!a.length) return false; a.sort((q, r) => q.d - r.d); p.at = a; p.k = 0; p.step = 0; p.ax = p.x; p.ad = p.d; return true; },
      act(m, p, dt, dm) {
        const { fx, sfx, shake } = m.ctx, home = p.step >= p.at.length, t = home ? { x: p.hx, d: p.hd } : p.at[p.step], far = Math.hypot(t.x - p.ax, t.d - p.ad); p.k += dt / BB.clamp(far * .032, .34, .75);
        const k = Math.min(1, p.k); p.x = BB.lerp(p.ax, t.x, k); p.d = BB.lerp(p.ad, t.d, k); p.y = 4 * k * (1 - k) * (1.6 + far * .1); p.pitch = home ? 0 : k < .5 ? .3 : -.45; p.go = 0; if (far > .6) turn(p, Math.atan2(p.ax - t.x, t.d - p.ad), dt, 16);
        if (k < 1) return false;
        p.y = 0; p.ax = p.x; p.ad = p.d; p.k = 0; if (home) { p.pitch = 0; return true; } p.step++;
        m.blast(p.x, p.d, 2.1, dm, .7); fx.ring(p.x, -p.d, 6, 1, .92, .6, .4); fx.flash(p.x, .9, -p.d, 5, 1, .9, .55, .22); fx.sparkle(p.x, .8, -p.d, 7, 1, .95, .6, 1.4); fx.puff(p.x, .3, -p.d, 5, 1, .98, .92, .8, 3); sfx('thump'); shake(.14);
        return false;
      },
    },
  };

  // 格の順。左の2匹は面が進むと格上に入れ替わり、最後の切り札はいつも鷲獅子
  //           何面から  先鋒     中堅
  const LINE = [[1, 'rabbit', 'fox'], [4, 'fox', 'wolf'], [8, 'wolf', 'bear'], [14, 'bear', 'elephant']];
  BB.lineup = lv => { const q = LINE.filter(l => l[0] <= lv).pop(); return { kinds: [q[1], q[2], 'griffon'], fresh: q[0] === lv && lv > 1 ? q[2] : null }; };

  // 仲間の動き(持ち場につく → 間があいたら技を出す)
  BB.petStep = (m, p, j, dt, calm) => {
    const K = BB.PETS[p.k0], side = j & 1 ? -1 : 1, row = j >> 1, R = m.R || 1;
    // 持ち場は兵団の左右。はみ出すときは前へ回る
    let hx = m.x + side * (R + (row > 1 ? .4 : .9)), hd = row === 0 ? 1.4 : row === 1 ? -1.7 : R + 2;
    if (K.sky) { hx = m.x + side * 1.8; hd = R + .4; }
    if (Math.abs(hx) > 5.7) { hx = Math.sign(hx) * 5.3; hd = R + 1.1 + row * .7; }
    p.hx = hx; p.hd = hd; p.pop = Math.max(0, p.pop - dt * 3); p.go = 0;
    if (p.join < 1) { // 樽から持ち場へ跳んでくる
      p.join = Math.min(1, p.join + dt / .7); const k = p.join; p.x = BB.lerp(p.ax, hx, k); p.d = BB.lerp(p.ad, hd, k); p.y = BB.lerp(1.5, K.sky ? 3.6 : 0, k) + 4 * k * (1 - k) * 2.4; turn(p, k > .7 ? 0 : 3.14, dt);
      if (k >= 1 && !K.sky) { m.ctx.fx.puff(p.x, .2, -p.d, 5, 1, .95, .88, .7, 2.5); m.ctx.fx.ring(p.x, -p.d, 4, .5, .85, 1, .35); } return;
    }
    if (p.on) { if (K.act(m, p, dt, m.volley * K.pow * p.n)) { p.on = 0; p.t = K.cd; p.pitch = 0; if (!K.sky) p.y = 0; } return; }
    const x = p.x, d = p.d, f = K.sky ? 2.5 : 7; p.x = BB.damp(x, hx, f, dt); p.d = BB.damp(d, hd, f, dt);
    p.y = K.sky ? BB.damp(p.y, 3.6 + Math.sin(m.t * 2) * .25, 2.5, dt) : calm ? Math.abs(Math.sin(m.t * 7 + j)) * .6 : 0;
    p.go = Math.min(1, Math.hypot(p.x - x, p.d - d) / dt / 5); p.pitch = 0; turn(p, 0, dt, 9);
    if (!calm && (p.t -= dt) <= 0) { if (K.start(m, p)) p.on = 1; else p.t = .4; }
  };
  // 狐火
  BB.orbStep = (m, dt) => {
    const O = m.orbs, { fx, sfx, shake } = m.ctx;
    for (let i = O.length - 1; i >= 0; i--) {
      const o = O[i]; o.k += dt / .55; const k = Math.min(1, o.k); o.x = BB.lerp(o.sx, o.tx, k) + Math.sin(k * 3.14) * o.bend; o.d = BB.lerp(o.sd, o.td, k); o.y = BB.lerp(o.sy, .6, k) + Math.sin(k * 3.14) * 1.6;
      fx.flash(o.x, o.y, -o.d, 1.3, 1, .5, .12, .22);
      if (k >= 1) { O.splice(i, 1); m.blast(o.tx, o.td, 1.6, o.dm); fx.flash(o.tx, .8, -o.td, 6, 1, .5, .15, .3); fx.ring(o.tx, -o.td, 5, 1, .6, .2, .35); fx.puff(o.tx, .4, -o.td, 4, 1, .78, .5, .8, 3); fx.burst(o.tx, .5, -o.td, 6, '#ffb03a', { speed: 5, size: .14 }); sfx('boom'); shake(.1); }
    }
  };
})();
