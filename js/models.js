/* 倍々兵団 — モデル(すべてコードで組み立てる。前方は -z) */
(() => {
  const BB = window.BB, T = THREE;
  const rgb = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; };

  class Mesher {
    constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.i = []; }
    // col: 色 / [上の色, 下の色] / (x,y,z)=>色
    add(geo, col, o = {}) {
      const { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, part = 0 } = o;
      if (typeof col === 'function') geo = geo.index ? geo.toNonIndexed() : geo;
      const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
      const nm = new T.Matrix3().getNormalMatrix(m), P = geo.attributes.position, N = geo.attributes.normal, base = this.p.length / 3;
      let lo = 1e9, hi = -1e9;
      for (let k = 0; k < P.count; k++) { lo = Math.min(lo, P.getY(k)); hi = Math.max(hi, P.getY(k)); }
      const grad = Array.isArray(col) ? col.map(rgb) : null, flat = !grad && typeof col !== 'function' ? rgb(col) : null;
      const v = new T.Vector3();
      for (let k = 0; k < P.count; k++) {
        let c = flat;
        if (grad) { const t = (P.getY(k) - lo) / (hi - lo || 1); c = [0, 1, 2].map(q => BB.lerp(grad[1][q], grad[0][q], t)); }
        else if (!flat) { const f = k - k % 3; c = rgb(col((P.getX(f) + P.getX(f + 1) + P.getX(f + 2)) / 3, (P.getY(f) + P.getY(f + 1) + P.getY(f + 2)) / 3, (P.getZ(f) + P.getZ(f + 1) + P.getZ(f + 2)) / 3)); }
        this.c.push(...c); this.t.push(part);
        v.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      }
      if (geo.index) for (let k = 0; k < geo.index.count; k++) this.i.push(base + geo.index.getX(k));
      else for (let k = 0; k < P.count; k++) this.i.push(base + k);
      return this;
    }
    build() {
      const g = new T.BufferGeometry(), F = (a, n) => new T.Float32BufferAttribute(a, n);
      g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3));
      g.setAttribute('aCol', F(this.c, 3)); g.setAttribute('aPart', F(this.t, 1));
      g.setIndex(this.i); return g;
    }
  }

  const cyl = (a, b, h, s = 10, open = false) => new T.CylinderGeometry(a, b, h, s, 1, open);
  const sph = (r, w = 10, h = 7) => new T.SphereGeometry(r, w, h);
  const dome = (r, w = 10, h = 4) => new T.SphereGeometry(r, w, h, 0, 6.2832, 0, 1.62);
  const box = (a, b, c) => new T.BoxGeometry(a, b, c);
  const cone = (r, h, s = 8) => new T.ConeGeometry(r, h, s);
  // 角を丸めた箱
  const rbox = (w, h, d, r = .06) => {
    const g = new T.BoxGeometry(w, h, d, 3, 3, 3), P = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2];
    for (let i = 0; i < P.count; i++) {
      const p = [P.getX(i), P.getY(i), P.getZ(i)].map((c, k) => Math.abs(Math.abs(c) - H[k]) < 1e-4 ? c : Math.sign(c) * (H[k] - r));
      const q = p.map((c, k) => BB.clamp(c, -(H[k] - r), H[k] - r)), dv = new T.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize();
      P.setXYZ(i, q[0] + dv.x * r, q[1] + dv.y * r, q[2] + dv.z * r); N.setXYZ(i, dv.x, dv.y, dv.z);
    }
    return g;
  };

  const M = BB.M = { Mesher, rbox, cyl, sph, box, cone, dome };
  M.plain = (geo, col) => new Mesher().add(geo, col).build();
  const memo = {};
  const once = (k, f) => (...a) => memo[k + a.join()] || (memo[k + a.join()] = f(...a));

  // 弩の段階ごとの色 [弓, 持ち手, 飾り]
  M.TIERS = [
    { name: '木の弩', a: '#b97a3d', b: '#7a4a26', c: '#e8d2a0', bolt: [1, .86, .5] },
    { name: '鉄の弩', a: '#c3cede', b: '#6a5a55', c: '#6fd0ff', bolt: [.55, .85, 1] },
    { name: '連弩', a: '#4fd08a', b: '#6b4a2c', c: '#eaffb0', bolt: [.5, 1, .55] },
    { name: '黄金弩', a: '#ffcf3f', b: '#a35a16', c: '#3f8bff', bolt: [1, .78, .25] },
    { name: '紅蓮弩', a: '#ff6a3a', b: '#5b2020', c: '#ffe066', bolt: [1, .42, .2] },
    { name: '雷帝弩', a: '#c98bff', b: '#3b2a72', c: '#8ff5ff', bolt: [.93, .5, 1] },
  ];

  const bow = (m, t, o = {}, part = 0) => {
    const { x = 0, y = 0, z = 0, s = 1 } = o, at = (dx, dy, dz, e = {}) => Object.assign({ x: x + dx * s, y: y + dy * s, z: z + dz * s, sx: s, sy: s, sz: s, part }, e);
    m.add(rbox(.1, .11, .72, .03), [t.a, t.b], at(0, 0, 0));
    for (const k of [-1, 1]) {
      m.add(rbox(.34, .1, .1, .03), t.a, at(k * .17, .02, -.29, { ry: k * -.32 }));
      m.add(rbox(.24, .085, .085, .03), t.a, at(k * .4, .02, -.17, { ry: k * -.85 }));
      m.add(box(.45, .018, .018), '#fff4d8', at(k * .23, .04, .0, { ry: k * -.42 }));
    }
    m.add(cone(.07, .2, 6), t.c, at(0, .04, -.45, { rx: -1.571 }));
    m.add(sph(.075, 6, 5), t.c, at(0, .08, -.27));
    return m;
  };

  // 味方:弩兵
  M.archer = once('archer', tier => {
    const m = new Mesher(), t = M.TIERS[tier];
    for (const k of [-1, 1]) m.add(rbox(.16, .3, .22, .04), ['#5b3a2a', '#3a2320'], { x: k * .12, y: .15, z: -.02, part: k < 0 ? 1 : 2 });
    m.add(cyl(.19, .27, .46, 10), ['#3f7cf0', '#2450b8'], { y: .5 });
    m.add(cyl(.205, .43, .66, 12, true), ['#4fa2ff', '#1d56d6'], { y: .52, z: .07, part: 5 });
    m.add(cyl(.2, .425, .65, 12), '#173a93', { y: .52, z: .06, part: 5 });
    m.add(new T.TorusGeometry(.19, .085, 6, 12), '#fdf6ea', { y: .82, z: .02, rx: 1.571 });
    m.add(sph(.215, 10, 8), '#ffd3ae', { y: 1.0 });
    m.add(dome(.262, 12, 5), ['#63a8ff', '#1f55cf'], { y: 1.0, z: .015 });
    m.add(new T.TorusGeometry(.245, .035, 5, 14), '#ffc93c', { y: 1.0, z: .015, rx: 1.571 });
    m.add(rbox(.07, .2, .36, .03), ['#ffd95a', '#f09a1a'], { y: 1.26, z: .04 });
    for (const k of [-1, 1]) m.add(rbox(.11, .32, .13, .04), ['#3f7cf0', '#ffd3ae'], { x: k * .25, y: .74, z: -.17, rx: 1.0, rz: k * -.25, part: 4 });
    bow(m, t, { y: 1.02, z: -.46, s: 1.32 }, 4);
    return m.build();
  });

  // 味方:突撃兵(背中の盾が後ろからよく見える)
  M.knight = once('knight', () => {
    const m = new Mesher();
    for (const k of [-1, 1]) m.add(box(.17, .34, .22), ['#5b3a2a', '#33211f'], { x: k * .12, y: .17, part: k < 0 ? 1 : 2 });
    m.add(cyl(.2, .29, .5, 8), ['#4a90ff', '#1f4fc4'], { y: .54 });
    m.add(sph(.2, 8, 6), '#ffd3ae', { y: .98 });
    m.add(dome(.265, 9, 4), ['#6db0ff', '#2258d4'], { y: .96 });
    m.add(cyl(.275, .275, .06, 9, true), '#ffc93c', { y: .96 });
    m.add(box(.07, .17, .34), ['#ffd95a', '#f09a1a'], { y: 1.24, z: .03 });
    m.add(cyl(.27, .27, .07, 12), y => '#ffc93c', { y: .62, z: .27, rx: 1.571 });
    m.add(cyl(.215, .215, .1, 12), '#2f74ee', { y: .62, z: .27, rx: 1.571 });
    m.add(sph(.075, 6, 5), '#fff3cf', { y: .62, z: .33 });
    m.add(box(.12, .34, .13), '#3b7bf0', { x: -.3, y: .64, z: -.04, rx: .5, part: 3 });
    m.add(box(.12, .3, .13), '#3b7bf0', { x: .3, y: .66, z: -.08, rx: 1.0, part: 4 });
    m.add(box(.06, .62, .1), ['#ffffff', '#b9c8dd'], { x: .32, y: 1.0, z: -.3, rx: -.35, part: 4 });
    m.add(box(.2, .06, .1), '#ffc93c', { x: .32, y: .7, z: -.2, rx: -.35, part: 4 });
    return m.build();
  });

  // 味方:大群用の軽い兵
  M.mini = once('mini', () => {
    const m = new Mesher();
    for (const k of [-1, 1]) m.add(box(.17, .34, .22), '#3a2833', { x: k * .13, y: .17, part: k < 0 ? 1 : 2 });
    m.add(cyl(.17, .33, .56, 7, true), ['#5aa6ff', '#1c50cc'], { y: .56 });
    m.add(new T.IcosahedronGeometry(.225, 0), '#ffd3ae', { y: .95, z: -.03 });
    m.add(dome(.265, 7, 3), ['#7db9ff', '#2a62de'], { y: .95, z: .01 });
    m.add(box(.06, .5, .09), '#f4f8ff', { x: .3, y: .92, z: -.22, rx: -.4, part: 4 });
    return m.build();
  });

  // 敵:赤ずきん兵
  const foe = (hood, dark, elite) => {
    const m = new Mesher();
    for (const k of [-1, 1]) m.add(box(.17, .32, .22), '#3a1a1c', { x: k * .13, y: .16, part: k < 0 ? 1 : 2 });
    m.add(cyl(.18, .35, .6, 9), [hood, dark], { y: .56 });
    m.add(box(.56, .09, .5), '#f0b54a', { y: .5, sx: .92, sz: .92 });
    m.add(sph(.27, 9, 7), hood, { y: .98, z: .03 });
    m.add(cone(.2, .42, 7), hood, { y: 1.26, z: .1, rx: .35 });
    m.add(sph(.19, 8, 6), '#2a0f18', { y: .95, z: -.13 });
    for (const k of [-1, 1]) {
      m.add(box(.085, .055, .04), '#fff2a8', { x: k * .08, y: .98, z: -.31, rz: k * .3 });
      m.add(box(.12, .32, .13), hood, { x: k * .31, y: .66, z: -.08, rx: .7, part: k < 0 ? 3 : 4 });
      if (elite) m.add(cone(.07, .36, 6), '#fbeecb', { x: k * .25, y: 1.22, z: -.02, rz: k * -.7 });
    }
    m.add(box(.055, .7, .055), '#6b4128', { x: .33, y: .78, z: -.34, rx: -.35, part: 4 });
    m.add(box(.05, .24, .28), ['#f1f5fb', '#9aa9bf'], { x: .33, y: 1.05, z: -.55, rx: -.35, part: 4 });
    return m.build();
  };
  M.foe = once('foe', () => foe('#f2333c', '#a3101f', false));
  M.elite = once('elite', () => foe('#8f1d5c', '#4a0c37', true));
  M.miniFoe = once('miniFoe', () => {
    const m = new Mesher();
    for (const k of [-1, 1]) m.add(box(.17, .32, .22), '#3a1a1c', { x: k * .13, y: .16, part: k < 0 ? 1 : 2 });
    m.add(cyl(.16, .35, .6, 7, true), ['#fb4148', '#9d0f1e'], { y: .56 });
    m.add(new T.IcosahedronGeometry(.26, 0), '#f2333c', { y: .95, z: .03 });
    m.add(cone(.19, .4, 6), '#ff5a55', { y: 1.22, z: .08, rx: .3 });
    m.add(box(.26, .15, .1), '#2a0f18', { y: .95, z: -.2 });
    for (const k of [-1, 1]) m.add(box(.075, .055, .04), '#fff2a8', { x: k * .065, y: .96, z: -.26 });
    m.add(box(.06, .5, .1), '#e9eef7', { x: .32, y: .88, z: -.24, rx: -.4, part: 4 });
    return m.build();
  });

  // 敵:大鬼
  M.brute = once('brute', () => {
    const m = new Mesher(), skin = '#b5563c', red = ['#e02a35', '#8f0f1f'];
    for (const k of [-1, 1]) {
      m.add(cyl(.2, .25, .5, 9), ['#4b2a2a', '#2b1618'], { x: k * .27, y: .27, part: k < 0 ? 1 : 2 });
      m.add(rbox(.34, .16, .46, .05), '#241318', { x: k * .27, y: .08, z: -.06, part: k < 0 ? 1 : 2 });
    }
    m.add(sph(.62, 14, 10), red, { y: 1.02, sy: .92, sz: .8 });
    m.add(cyl(.56, .5, .2, 14), '#3a2026', { y: .66, sz: .86 });
    m.add(rbox(.26, .22, .08, .04), '#ffc93c', { y: .66, z: -.48 });
    m.add(sph(.55, 14, 9), red, { y: 1.42, sy: .66, sz: .82 });
    for (const k of [-1, 1]) {
      const part = k < 0 ? 3 : 4;
      m.add(sph(.33, 10, 8), ['#dfe7f3', '#7f8ca6'], { x: k * .68, y: 1.55, sy: .85, part });
      for (const [a, b] of [[0, .3], [.5, .22], [-.5, .22]]) m.add(cone(.085, b, 6), '#fff4d6', { x: k * (.72 + Math.cos(a) * .2), y: 1.76 + Math.cos(a) * .06, z: a * .4, rz: k * -.6, rx: a, part });
      m.add(cyl(.2, .17, .5, 9), skin, { x: k * .84, y: 1.16, z: -.08, rx: .25, part });
      m.add(cyl(.19, .2, .2, 9), '#4b2a2a', { x: k * .86, y: .9, z: -.14, rx: .3, part });
      m.add(sph(.2, 9, 7), skin, { x: k * .87, y: .74, z: -.2, part });
    }
    m.add(sph(.3, 11, 9), skin, { y: 1.78, z: -.24 });
    m.add(sph(.35, 11, 8), '#1f161c', { y: 1.9, z: -.12, sy: .8 });
    m.add(sph(.29, 10, 8), '#1f161c', { y: 1.58, z: -.36, sy: 1.05, sz: .6 });
    m.add(rbox(.5, .15, .16, .04), '#e8242f', { y: 1.84, z: -.45 });
    for (const k of [-1, 1]) {
      m.add(box(.1, .05, .04), '#fff6b0', { x: k * .11, y: 1.84, z: -.54, rz: k * .35 });
      m.add(cone(.1, .4, 7), ['#fff4d6', '#c9a86a'], { x: k * .34, y: 2.12, z: -.12, rz: k * -.75 });
    }
    m.add(cyl(.09, .06, 1.0, 8), '#6b4128', { x: .9, y: .95, z: -.62, rx: -1.15, part: 4 });
    m.add(cyl(.26, .15, .72, 9), ['#8a5a34', '#5e3a22'], { x: .9, y: 1.18, z: -1.12, rx: -1.15, part: 4 });
    for (let i = 0; i < 6; i++) m.add(cone(.06, .18, 5), '#dfe7f3', { x: .9 + Math.cos(i * 1.05) * .26, y: 1.2 + Math.sin(i * 1.05) * .24, z: -1.15 - Math.sin(i * 1.05) * .1, rz: i * 1.05 - 1.57, part: 4 });
    return m.build();
  });

  // 樽(横倒し。軸はx)
  M.barrel = once('barrel', gold => {
    const L = 1.62, R = .74, pts = [[.0, -.5], [.80, -.5], [.93, -.25], [1, 0], [.93, .25], [.80, .5], [0, .5]].map(([r, y]) => new T.Vector2(r * R + 1e-3, y * L));
    const wood = gold ? ['#ffd65a', '#f2b430', '#ffe07a'] : ['#d98a3e', '#c47630', '#e69c4e'];
    const m = new Mesher();
    m.add(new T.LatheGeometry(pts, 14), (x, y, z) => {
      if (Math.hypot(x, z) < .5) return (Math.round((x + 9) * 5) % 2) ? '#a8541f' : '#bb6428';
      return wood[(((Math.atan2(z, x) + 3.15) / 6.2832 * 14) | 0) % 3];
    }, { rz: 1.571 });
    for (const [y, r] of [[-.36, .9], [-.1, 1.0], [.1, 1.0], [.36, .9]]) m.add(cyl(r * R + .025, r * R + .025, .11, 14, true), gold ? '#b8741c' : '#6d7486', { x: y * L, rz: 1.571 });
    for (const k of [-1, 1]) m.add(new T.TorusGeometry(R * .8, .05, 5, 14), gold ? '#b8741c' : '#6d7486', { x: k * L * .5, ry: 1.571 });
    return m.build();
  });

  M.bowItem = once('bowItem', tier => bow(new Mesher(), M.TIERS[tier], { s: 2.1 }).build());

  // 報酬の札
  M.plaque = once('plaque', kind => {
    const c = { blue: ['#59b4ff', '#1c67e2', '#dff1ff'], gold: ['#ffd84f', '#f0a01c', '#fff6c8'] }[kind], m = new Mesher();
    m.add(rbox(1.7, .95, .14, .06), c[2]);
    m.add(rbox(1.54, .79, .18, .05), [c[0], c[1]]);
    for (const k of [-1, 1]) m.add(rbox(.2, 1.15, .24, .06), c[2], { x: k * .8 });
    return m.build();
  });

  // 鷲獅子(空からの味方)
  M.griffon = once('griffon', () => {
    const m = new Mesher();
    m.add(sph(.3, 10, 8), ['#ffe3a0', '#c98a3a'], { y: .7, sz: 1.7 });
    m.add(sph(.27, 10, 8), '#ffffff', { y: 1.02, z: -.5 });
    for (const k of [-1, 1]) m.add(cone(.07, .3, 5), ['#ffffff', '#7ccbff'], { x: k * .15, y: 1.27, z: -.4, rx: .5, rz: k * -.35 });
    m.add(rbox(.5, .16, .62, .06), ['#3f8bff', '#1c5be0'], { y: .95, z: .08 });
    m.add(rbox(.56, .08, .2, .03), '#ffc93c', { y: 1.0, z: -.2 });
    for (const k of [-1, 0, 1]) m.add(rbox(.2, .06, .6, .03), k ? '#7ccbff' : '#2f86ff', { x: k * .17, y: .78, z: .82, ry: k * -.3 });
    m.add(cone(.17, .4, 7), '#ffffff', { y: .86, z: -.36, rx: .7 });
    m.add(cone(.11, .32, 6), '#ffb21c', { y: .98, z: -.82, rx: -1.75 });
    for (const k of [-1, 1]) {
      m.add(sph(.04, 6, 5), '#1a2238', { x: k * .12, y: 1.03, z: -.66 });
      const part = k < 0 ? 7 : 6;
      for (let i = 0; i < 5; i++) m.add(rbox(.34, .07, .95 - i * .1, .03), i % 2 ? '#2f86ff' : '#7ccbff', { x: k * (.36 + i * .27), y: .8 + i * .015, z: .16 + i * .05, ry: k * (.1 + i * .13), part });
      m.add(rbox(1.4, .13, .24, .05), '#1c5be0', { x: k * .84, y: .84, z: -.26, ry: k * -.08, part });
      for (const z of [-.25, .4]) m.add(cyl(.07, .05, .35, 6), '#d99b46', { x: k * .15, y: .42, z });
    }
    return m.build();
  });

  M.cannon = once('cannon', () => {
    const m = new Mesher(), p = [[0, .86], [.36, .84], [.46, .7], [.5, .3], [.44, -.1], [.4, -.7], [.5, -.78], [.52, -.98], [.36, -1], [.34, -.72], [0, -.7]].map(([r, y]) => new T.Vector2(r + 1e-3, -y));
    m.add(new T.LatheGeometry(p, 18), ['#8fa0be', '#3e4a66'], { y: .95, z: -.15, rx: -1.2 });
    for (const q of [-.32, .38]) m.add(new T.TorusGeometry(.49, .06, 6, 18), '#ffc93c', { y: .95 + q * .36, z: -.15 - q * .93, rx: .37 });
    m.add(sph(.13, 8, 6), '#ffc93c', { y: .62, z: .74 });
    m.add(new T.TorusGeometry(.27, .05, 6, 16), '#54d3ff', { y: .7, z: .62, rx: .37 });
    for (const k of [-1, 1]) {
      m.add(rbox(.18, .42, 1.5, .05), ['#c98544', '#8a5326'], { x: k * .56, y: .55, z: .1 });
      for (const z of [-.42, .6]) {
        m.add(cyl(.36, .36, .16, 14), '#7a4a24', { x: k * .74, y: .36, z, rz: 1.571 });
        m.add(new T.TorusGeometry(.34, .06, 5, 14), '#5a6480', { x: k * .74, y: .36, z, ry: 1.571 });
        m.add(sph(.1, 6, 5), '#ffc93c', { x: k * .84, y: .36, z });
      }
    }
    return m.build();
  });

  // 敵の城
  M.castle = once('castle', () => {
    const m = new Mesher(), st = ['#b9a6a4', '#7d6a74'], dk = '#5c4a56', roof = ['#ff5a4a', '#b5182a'];
    const tower = (x, z, r, h) => {
      m.add(cyl(r, r * 1.12, h, 12), st, { x, y: h / 2, z });
      m.add(cyl(r * 1.22, r * 1.05, .7, 12), st, { x, y: h + .1, z });
      for (let i = 0; i < 8; i++) m.add(rbox(r * .42, .6, .36, .05), st, { x: x + Math.cos(i * .785) * r * 1.1, y: h + .7, z: z + Math.sin(i * .785) * r * 1.1, ry: -i * .785 + 1.571 });
      m.add(cone(r * 1.0, r * 2.1, 12), roof, { x, y: h + .5 + r * 1.05, z });
      m.add(cyl(.05, .05, 1.4, 5), '#f5e6c8', { x, y: h + r * 2.1 + 1, z });
      m.add(box(1.0, .55, .05), '#ff4040', { x: x + .5, y: h + r * 2.1 + 1.4, z });
      for (let i = 0; i < 3; i++) m.add(rbox(.3, .55, .14, .05), '#2a1626', { x: x + Math.sin((i - 1) * .7) * r, y: h * .62, z: z + Math.cos((i - 1) * .7) * r, ry: (i - 1) * .7 });
    };
    m.add(rbox(8.4, 4.2, 2.2, .1), st, { y: 2.1 });
    for (let i = 0; i < 7; i++) m.add(rbox(.75, .8, 2.3, .08), st, { x: -3.6 + i * 1.2, y: 4.5 });
    m.add(cyl(1.45, 1.45, .6, 18, false), dk, { y: 2.1, z: 1.02, rx: 1.571 });
    m.add(rbox(2.9, 2.2, .6, .05), dk, { y: 1.05, z: 1.02 });
    m.add(cyl(1.2, 1.2, .62, 18, false), '#7a3b22', { y: 2.1, z: 1.08, rx: 1.571 });
    m.add(rbox(2.4, 2.2, .62, .05), '#7a3b22', { y: 1.05, z: 1.08 });
    for (const y of [.55, 1.5, 2.4]) m.add(box(2.35, .16, .08), '#ffc93c', { y, z: 1.42 });
    m.add(box(.1, 3, .08), '#3a1a18', { y: 1.6, z: 1.42 });
    tower(-4.4, .2, 1.35, 5.6); tower(4.4, .2, 1.35, 5.6); tower(0, -2.4, 1.9, 7.4);
    return m.build();
  });

  // 生け垣の壁(大砲ステージ)
  M.hedge = once('hedge', (w, d) => {
    const m = new Mesher(), r = BB.rng(7);
    m.add(rbox(w, 1.25, d, .12), ['#4bb04a', '#1f6a34'], { y: .62 });
    const nx = Math.round(w * 2), nz = Math.max(1, Math.round(d * 1.6));
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++)
      m.add(new T.IcosahedronGeometry(.3 + r() * .14, 0), ['#6fd05a', '#2f8a3e'], { x: -w / 2 + i * w / nx, y: 1.15 + r() * .12, z: -d / 2 + k * d / nz, ry: r() * 3, rx: r() * 3 });
    for (let i = 0; i <= nx; i++) for (let k = 0; k < 2; k++)
      m.add(new T.IcosahedronGeometry(.24 + r() * .1, 0), ['#57bd4e', '#256f38'], { x: -w / 2 + i * w / nx, y: .3 + k * .45, z: d / 2 + .02, rx: r() * 3 });
    for (let i = 0; i < w * 1.6; i++) m.add(new T.IcosahedronGeometry(.08, 0), BB.pick(['#ffffff', '#ffd1e0', '#ffe681'], r), { x: (r() - .5) * w, y: 1.42 + r() * .1, z: (r() - .5) * d });
    return m.build();
  });

  // 回転のこ刃
  M.saw = once('saw', () => {
    const m = new Mesher();
    m.add(cyl(.95, .95, .1, 20), ['#e6edf7', '#9fb0c8'], { y: .42 });
    for (let i = 0; i < 12; i++) m.add(cone(.2, .42, 4), '#f4f8ff', { x: Math.cos(i * .5236) * 1.05, z: Math.sin(i * .5236) * 1.05, y: .42, rz: -1.571, ry: -i * .5236 + .3, sz: .35 });
    m.add(cyl(.42, .5, .24, 12), ['#ff5a4a', '#a3101f'], { y: .5 });
    m.add(sph(.14, 8, 6), '#ffc93c', { y: .64 });
    return m.build();
  });

  M.merlon = once('merlon', () => new Mesher().add(rbox(.66, .72, .92, .09), ['#ffffff', '#cfcfd8'], { y: .98 }).add(rbox(.5, .66, 1.72, .05), ['#e4e4ea', '#a8a8b8'], { y: .33 }).build());
  M.post = once('post', h => {
    const m = new Mesher();
    m.add(rbox(.44, .4, .44, .07), ['#c9cdd8', '#8a90a4'], { y: .2 });
    m.add(rbox(.26, h, .26, .05), ['#b97a42', '#7e4c26'], { y: h / 2 });
    m.add(rbox(.38, .26, .38, .06), ['#d5dbe8', '#8a90a4'], { y: h - .05 });
    m.add(cone(.2, .36, 6), '#dfe6f2', { y: h + .25 });
    return m.build();
  });

  // 螺旋の坂道。R=中心からの半径
  M.spiral = (R, turns, rise, dir, wHalf = 1.02) => {
    const m = new Mesher(), N = Math.round(turns * 40), add = (prof, colTop, colSide) => {
      const g = new T.BufferGeometry(), p = [], ix = [], c = [], K = prof.length;
      for (let i = 0; i <= N; i++) {
        const a = i / 40 * 6.2832, y = i / 40 * rise;
        for (const [r, h] of prof) p.push(dir * Math.cos(a) * r, y + h, -Math.sin(a) * r);
        if (i < N) for (let k = 0; k < K - 1; k++) { const q = i * K + k; dir < 0 ? ix.push(q, q + K, q + 1, q + 1, q + K, q + K + 1) : ix.push(q, q + 1, q + K, q + 1, q + K + 1, q + K); }
      }
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
      const f = g.toNonIndexed(); f.computeVertexNormals();
      m.add(f, colTop);
    };
    const a = R - wHalf, b = R + wHalf;
    add([[a, 0], [b, 0]], '#f0ece6');
    add([[b, 0], [b, .34], [b + .26, .34], [b + .26, -.5], [b - .1, -.62], [a, -.5]], '#9da3b4');
    return m.build();
  };
  M.column = once('column', (r, h) => {
    const m = new Mesher();
    m.add(cyl(r, r * 1.05, h, 18), ['#c0c5d4', '#7f86a0'], { y: h / 2 });
    const q = BB.rng(3);
    for (let i = 0; i < 26; i++) { const a = q() * 6.28; m.add(rbox(.5, .28, .1, .03), q() < .5 ? '#d6dae6' : '#8d94ac', { x: Math.sin(a) * r * 1.02, z: Math.cos(a) * r * 1.02, y: q() * h, ry: a }); }
    return m.build();
  });
  M.rail = (len, h = .8) => new Mesher().add(rbox(.34, h, len, .06), ['#d5d8e2', '#8e94a8'], { y: h / 2 }).add(rbox(.46, .16, len + .1, .05), '#eceef4', { y: h }).build();
  M.railPost = once('railPost', () => new Mesher().add(rbox(.62, 1.3, .62, .07), ['#d5d8e2', '#8e94a8'], { y: .65 }).add(cone(.46, .5, 4), '#eceef4', { y: 1.5, ry: .785 }).build());
  M.island = (seed, a, b) => {
    const m = new Mesher(), r = BB.rng(seed), rock = (x, z, q) => {
      m.add(new T.IcosahedronGeometry(q, 1), b, { x, y: -q * .05, z, sy: .75, ry: r() * 3 });
      m.add(new T.IcosahedronGeometry(q * .93, 1), a, { x, y: q * .17, z, sy: .7, ry: r() * 3 });
      for (let i = 0; i < 5; i++) { const t = r() * 6.28, u = q * (.1 + r() * .5), h = 1.6 + r() * 1.6; m.add(cone(h * .42, h * 1.5, 7), [a, b], { x: x + Math.cos(t) * u, y: q * .72 + h * .5, z: z + Math.sin(t) * u }); }
    };
    rock(0, 0, 6 + r() * 3); rock(8 + r() * 3, 2, 3.5 + r() * 2); rock(-8 - r() * 2, -2, 3 + r() * 2);
    return m.build();
  };
})();
