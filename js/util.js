/* 倍々兵団 — 共通の小道具 */
window.BB = window.BB || {};
(() => {
  const BB = window.BB;
  BB.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  BB.lerp = (a, b, t) => a + (b - a) * t;
  BB.damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  BB.smooth = (a, b, v) => { const t = BB.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  BB.rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
  BB.pick = (arr, r = Math.random) => arr[(r() * arr.length) | 0];

  // レベルごとに同じ地形が出るよう、種つき乱数を使う
  BB.rng = seed => {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // 日本語の桁で短く書く(1.2万、35億 …)
  const UNITS = [[1e16, '京'], [1e12, '兆'], [1e8, '億'], [1e4, '万']];
  BB.fmt = n => {
    n = Math.max(0, n);
    if (n < 10000) return String(Math.ceil(n - 1e-6));
    for (const [v, u] of UNITS) {
      if (n >= v) {
        const x = n / v;
        return (x < 100 ? (Math.floor(x * 10) / 10).toString() : Math.floor(x).toString()) + u;
      }
    }
  };

  // 群衆用の格子。1マスごとの人数と、赤軍の先頭インデックスを持つ
  BB.Grid = class {
    constructor(w, h, cell, ox, oy) {
      this.cell = cell; this.ox = ox; this.oy = oy;
      this.w = Math.ceil(w / cell); this.h = Math.ceil(h / cell);
      const n = this.w * this.h;
      this.a = new Float32Array(n);
      this.b = new Float32Array(n);
      this.head = new Int32Array(n);
    }
    clear() { this.a.fill(0); this.b.fill(0); this.head.fill(-1); }
    ix(x) { return BB.clamp(((x - this.ox) / this.cell) | 0, 0, this.w - 1); }
    iy(y) { return BB.clamp(((y - this.oy) / this.cell) | 0, 0, this.h - 1); }
    at(x, y) { return this.iy(y) * this.w + this.ix(x); }
  };

  // そのレベルに挑むころの強化段階の目安。敵の強さはこれを基準に決める
  BB.par = lv => 5.6 * Math.log(1 + .36 * (lv - 1));
})();
