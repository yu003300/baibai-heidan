/* 倍々兵団 — 効果音と音楽(すべてその場で合成) */
(() => {
  const BB = window.BB; let ac, out, fxBus, muBus, noise, timer, step = 0, nextT = 0, mood = 'home';
  const last = {}; let combo = 0, comboT = 0;
  const A = BB.audio = { on: true };

  A.unlock = () => {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5;
    const m = A.master = ac.createGain(); m.gain.value = A.on ? .9 : 0; out.connect(m); m.connect(ac.destination);
    fxBus = ac.createGain(); fxBus.gain.value = .55; fxBus.connect(out); muBus = ac.createGain(); muBus.gain.value = .2; muBus.connect(out);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ac.resume && ac.resume().catch(() => {}); nextT = ac.currentTime + .1; timer = setInterval(sched, 60);
  };
  A.set = on => { A.on = on; if (ac) A.master.gain.setTargetAtTime(on ? .9 : 0, ac.currentTime, .02); };
  A.mood = m => { mood = m; };
  A.sleep = s => { if (ac) (s ? ac.suspend() : ac.resume()).catch(() => {}); };

  const tone = (f, t, dur, { type = 'sine', to = f, g = .3, a = .004, bus = fxBus } = {}) => {
    const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(v); v.connect(bus); o.start(t); o.stop(t + dur + .02);
  };
  const hiss = (t, dur, { f = 2000, to = f, q = 1, g = .3, type = 'bandpass', bus = fxBus } = {}) => {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to !== f) b.frequency.exponentialRampToValueAtTime(to, t + dur);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(b); b.connect(v); v.connect(bus); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  };
  const R = (a, b) => a + Math.random() * (b - a);
  const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];
  // [最短間隔(秒), 音]
  const S = {
    shot: [.07, t => { hiss(t, .06, { f: 3800, to: 1500, g: .1, q: .8 }); tone(R(620, 720), t, .05, { type: 'triangle', to: 260, g: .07 }); }],
    thump: [.08, t => { tone(R(190, 215), t, .1, { to: 70, g: .22 }); hiss(t, .04, { f: 1400, g: .08 }); }],
    hit: [.05, t => tone(R(260, 330), t, .05, { type: 'square', to: 130, g: .05 })],
    wood: [.06, t => { tone(R(300, 380), t, .05, { type: 'triangle', to: 150, g: .13 }); hiss(t, .03, { f: 1100, g: .1 }); }],
    leaf: [.05, t => hiss(t, .08, { f: R(2600, 3600), g: .12, q: .7 })],
    pop: [.045, t => { tone(R(420, 620), t, .07, { to: 900, g: .09 }); hiss(t, .04, { f: 1800, g: .06 }); }],
    slice: [.06, t => { hiss(t, .1, { f: 5200, to: 2400, g: .15, q: 2 }); tone(1500, t, .06, { type: 'sawtooth', to: 700, g: .03 }); }],
    clash: [.055, t => { hiss(t, .05, { f: R(3000, 5200), g: .09, q: 3 }); tone(R(150, 220), t, .06, { type: 'triangle', to: 80, g: .14 }); }],
    dup: [.05, t => { const n = SCALE[combo % SCALE.length]; combo = t - comboT > .5 ? 0 : combo + 1; comboT = t; tone(n, t, .09, { type: 'triangle', g: .07 }); }],
    coin: [.04, t => { tone(988, t, .06, { type: 'square', g: .05 }); tone(1319, t + .05, .16, { type: 'square', g: .05 }); }],
    gate: [.1, t => [523, 659, 784].forEach((f, i) => tone(f, t + i * .05, .2, { type: 'triangle', g: .2 }))],
    multi: [.1, t => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + i * .045, .28, { type: 'triangle', g: .2 })); hiss(t, .35, { f: 900, to: 6000, g: .08 }); }],
    bad: [.1, t => { tone(260, t, .3, { type: 'sawtooth', to: 90, g: .14 }); tone(196, t + .08, .3, { type: 'sawtooth', to: 70, g: .12 }); }],
    break: [.1, t => { hiss(t, .22, { f: 1500, to: 300, g: .4, q: .7 }); tone(160, t, .2, { to: 50, g: .35 }); for (let i = 0; i < 4; i++) tone(R(300, 700), t + i * .025, .05, { type: 'triangle', g: .1 }); }],
    boom: [.12, t => { tone(120, t, .5, { to: 32, g: .7 }); hiss(t, .45, { f: 900, to: 90, g: .5, q: .5, type: 'lowpass' }); }],
    hurt: [.12, t => { tone(300, t, .14, { type: 'square', to: 120, g: .09 }); }],
    horn: [.8, t => { for (const f of [147, 220, 294]) { tone(f, t, .7, { type: 'sawtooth', g: .07, a: .06 }); } }],
    cry: [.5, t => { for (const [d, g] of [[0, .13], [.26, .1]]) { tone(2300, t + d, .34, { type: 'sawtooth', to: 1350, g: g * .5, a: .02 }); tone(2320, t + d, .34, { type: 'triangle', to: 1360, g, a: .02 }); } hiss(t, .5, { f: 3200, to: 1500, g: .05 }); }],
    ready: [.3, t => [784, 1047, 1568].forEach((f, i) => tone(f, t + i * .07, .22, { type: 'square', g: .06 }))],
    tap: [.03, t => tone(660, t, .07, { type: 'triangle', to: 990, g: .16 })],
    buy: [.05, t => { tone(660, t, .08, { type: 'triangle', g: .18 }); tone(990, t + .06, .16, { type: 'triangle', g: .18 }); hiss(t, .1, { f: 6000, g: .05 }); }],
    win0: [1, t => hiss(t, .6, { f: 700, to: 7000, g: .1 })],
    win: [1, t => { [[523, 0], [523, .13], [523, .26], [698, .39], [880, .62], [784, .78], [1047, .95]].forEach(([f, d]) => { tone(f, t + d, .36, { type: 'square', g: .09 }); tone(f / 2, t + d, .36, { type: 'triangle', g: .16 }); tone(f * 1.25, t + d, .3, { type: 'triangle', g: .07 }); }); }],
    lose: [1, t => [392, 370, 349, 294].forEach((f, i) => { tone(f, t + i * .2, .4, { type: 'triangle', g: .18 }); tone(f / 2, t + i * .2, .4, { type: 'sawtooth', g: .05 }); })],
    star: [.05, t => { tone(1047, t, .25, { type: 'triangle', g: .2 }); tone(1568, t + .06, .35, { type: 'triangle', g: .16 }); }],
  };
  A.play = k => { if (!ac || !A.on || ac.state !== 'running') return; const s = S[k], t = ac.currentTime; if (!s || t - (last[k] || -9) < s[0]) return; last[k] = t; s[1](t); };

  // 音楽:8小節のくり返し。待機中は静かに、戦闘中は太鼓と旋律が入る
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const CH = [[50, 57, 62, 65], [46, 53, 58, 62], [53, 60, 65, 69], [48, 55, 60, 64], [50, 57, 62, 65], [55, 58, 62, 67], [45, 57, 61, 64], [45, 55, 61, 64]];
  const MEL = '74...72.69...... 70.69.67.65..... 72...69.72.77.... 76.74.72.67..... 74...77.81...... 79.77.74.70..... 73.76.79.76.73.. 69.............'.split(' ').map(b => { const r = []; for (let i = 0; i < b.length;) { if (b[i] === '.') { r.push(0); i++; } else { r.push(+b.slice(i, i + 2)); i += 2; } } return r; });
  const mel = []; MEL.forEach(b => { for (let i = 0; i < 16; i++) mel.push(b[i] || 0); });
  const sched = () => {
    if (ac.state !== 'running') return; if (nextT < ac.currentTime - .3) nextT = ac.currentTime + .05;
    while (nextT < ac.currentTime + .2) {
      const sp = 60 / (mood === 'home' ? 104 : 138) / 4, bar = (step >> 4) % 8, s = step % 16, c = CH[bar], t = nextT, war = mood !== 'home';
      if (s % 2 === 0) tone(hz(c[[1, 2, 3, 2][(s >> 1) % 4]] + 12), t, .16, { type: 'triangle', g: war ? .16 : .22, bus: muBus });
      if (war ? [0, 3, 6, 8, 11, 14].includes(s) : s % 8 === 0) tone(hz(c[0] - 12), t, war ? .2 : .7, { type: war ? 'sawtooth' : 'triangle', g: war ? .3 : .5, bus: muBus });
      if (war) {
        if (s % 8 === 0 || s === 10) { tone(130, t, .16, { to: 42, g: .9, bus: muBus }); }
        if (s % 8 === 4) { hiss(t, .13, { f: 1900, g: .5, q: .6, bus: muBus }); tone(210, t, .08, { to: 140, g: .3, bus: muBus }); }
        if (s % 2 === 0) hiss(t, .03, { f: 8500, g: s % 4 ? .22 : .12, q: 1, bus: muBus, type: 'highpass' });
        const m = mel[bar * 16 + s]; if (m) { tone(hz(m), t, sp * 3.2, { type: 'square', g: .17, a: .01, bus: muBus }); tone(hz(m - 12), t, sp * 3, { type: 'triangle', g: .22, bus: muBus }); }
      }
      nextT += sp; step++;
    }
  };
})();
