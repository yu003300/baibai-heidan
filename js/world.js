/* 倍々兵団 — 橋・海・空とテーマ */
(() => {
  const BB = window.BB, T = THREE, U = BB.U, v3 = BB.v3;

  BB.THEMES = {
    day: { name: '青海の橋', sky: ['#2a93ee', '#bfe9fb'], sea: ['#1f86cf', '#5cc8ec', '#eafcff'], floor: '#efe3cd', wall: '#e4d8c6', sun: '#8d8068', aT: '#aab8d0', aB: '#77708a', sh: '#9b9fbe', isle: ['#7fc47a', '#5aa58a'], cloud: '#ffffff' },
    night: { name: '月夜の塔', sky: ['#0a1440', '#3f66a6'], sea: ['#0e2152', '#1d3f80', '#7fb4ea'], floor: '#dcd6d2', wall: '#a4a8bd', sun: '#6d6a80', aT: '#a2aed6', aB: '#6a628e', sh: '#7f83ab', isle: ['#2f4a80', '#23386a'], cloud: '#6b8fd0', mote: ['#ffe9a0', 1] },
    dusk: { name: '夕凪の砦', sky: ['#5a4aa8', '#ffc39a'], sea: ['#7b4f9e', '#f08c86', '#ffe6c2'], floor: '#f6dcc0', wall: '#e5bfa8', sun: '#a07858', aT: '#c0a8c4', aB: '#82628a', sh: '#a88eac', isle: ['#a0608e', '#7a4a86'], cloud: '#ffd9c2' },
    snow: { name: '白銀の橋', sky: ['#6aa5da', '#e4f1fb'], sea: ['#4f8fc0', '#93c9e4', '#ffffff'], floor: '#f0f5fb', wall: '#d9e4f2', sun: '#77737a', aT: '#b4c2d8', aB: '#8088a8', sh: '#9fb0d2', isle: ['#f4f9ff', '#a9c4de'], cloud: '#ffffff', mote: ['#ffffff', 2] },
    lava: { name: '炎獄の橋', sky: ['#2a0c1c', '#d9552c'], sea: ['#c32a10', '#ff8a1e', '#ffe980'], floor: '#cbb6ac', wall: '#8d7478', sun: '#94704e', aT: '#b49aa4', aB: '#8a4a48', sh: '#88708a', isle: ['#4a2430', '#2e1420'], cloud: '#7a2a2a', mote: ['#ffa040', 3] },
  };
  const ORDER = { run: ['day', 'dusk', 'snow', 'night', 'lava'], shoot: ['night', 'lava', 'day', 'snow', 'dusk'], cannon: ['dusk', 'day', 'night', 'lava', 'snow'] };
  BB.themeFor = (mode, lv) => ORDER[mode][(((lv - 1) / 2) | 0) % 5];

  const NOISE = `
    float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
    float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;

  // 空は画面全体に貼る板。水平線の色を霧の色とそろえる
  const skyMat = new T.ShaderMaterial({
    uniforms: { uTop: { value: v3('#2a93ee') }, uHor: U.uFog, uCl: { value: v3('#ffffff') }, uTime: U.uTime, uInv: { value: new T.Matrix4() }, uCam: { value: new T.Matrix4() } },
    vertexShader: `uniform mat4 uInv,uCam;varying vec3 vD;void main(){vec4 v=uInv*vec4(position.xy*2.,1.,1.);vD=(uCam*vec4(v.xyz/v.w,0.)).xyz;gl_Position=vec4(position.xy*2.,.99999,1.);}`,
    fragmentShader: `${NOISE}uniform vec3 uTop,uHor,uCl;uniform float uTime;varying vec3 vD;
      void main(){vec3 d=normalize(vD);float y=d.y;vec3 c=mix(uHor,uTop,smoothstep(.0,.42,y));
        if(y>.0){vec2 p=d.xz/(y+.22)*1.5+vec2(uTime*.012,0.);float n=ns(p)*.6+ns(p*2.3)*.28+ns(p*5.1)*.12;
          float k=smoothstep(.5,.62,n)*smoothstep(.02,.12,y);c=mix(c,mix(uCl*.86,uCl,smoothstep(.55,.75,n)),k*.85);}
        gl_FragColor=vec4(c,1.);}`, depthWrite: false, depthTest: false,
  });

  const seaMat = new T.ShaderMaterial({
    uniforms: Object.assign({ uC0: { value: v3('#1f86cf') }, uC1: { value: v3('#5cc8ec') }, uC2: { value: v3('#ffffff') }, uHW: { value: 6 } }, U),
    vertexShader: `varying vec3 vW;varying float vD;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mv=viewMatrix*w;vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `${NOISE}uniform vec3 uC0,uC1,uC2,uFog;uniform vec2 uFogR;uniform float uTime,uHW;varying vec3 vW;varying float vD;
      void main(){vec2 p=vW.xz*.16;float t=uTime*.25;
        vec2 q=p+vec2(ns(p*1.3+t),ns(p*1.3-t+7.))*.9;
        float a=ns(q*1.6+vec2(t,-t*.6)),b=ns(q*3.1-vec2(t*.8,t));
        float w=a*.65+b*.35;
        vec3 c=mix(uC0,uC1,smoothstep(.3,.8,w)*.75);
        float cr=smoothstep(.035,.0,abs(w-.56))*smoothstep(.35,.7,b);
        c=mix(c,uC2,cr*.55*smoothstep(80.,20.,vD));
        float e=abs(vW.x)-uHW;float fo=smoothstep(1.7+ns(vW.xz*.6+t*2.)*1.4,.2,e)*step(0.,e);
        c=mix(c,uC2,fo*.5);
        gl_FragColor=vec4(mix(c,uFog,smoothstep(uFogR.x,uFogR.y*1.25,vD)),1.);}`,
  });

  // 床:石畳と、壁が落とす影(光の方向から計算)
  const floorMat = () => new T.ShaderMaterial({
    uniforms: Object.assign({ uCol: { value: v3('#efe3cd') }, uWalls: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4(), new T.Vector4()] } }, U),
    vertexShader: `varying vec3 vW;varying float vD;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mv=viewMatrix*w;vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `${NOISE}uniform vec3 uCol,uFog,uLight,uShadow;uniform vec2 uFogR;uniform vec4 uWalls[4];varying vec3 vW;varying float vD;
      void main(){
        vec2 g=vec2(vW.x/1.9,vW.z/1.15);g.x+=.5*mod(floor(g.y),2.)+h2(vec2(floor(g.y),3.))*.3;
        vec2 id=floor(g),f=fract(g);float r=h2(id);
        float aw=fwidth(g.y)*1.2+.02;
        float ln=1.-smoothstep(.0,aw+.015,min(min(f.x,1.-f.x)*1.65,min(f.y,1.-f.y)));
        float far=smoothstep(.55,.1,fwidth(g.y));
        vec3 c=uCol*(.965+.06*r*far);
        c*=1.-ln*.11*far;
        c*=1.-.05*step(.86,r)*far;
        c*=.98+.04*ns(vW.xz*.7);
        float s=0.;
        for(int i=0;i<4;i++){vec4 w=uWalls[i];if(w.w<=0.)continue;
          float dx=vW.x-w.x;if(dx<0.)continue;
          float h=dx*uLight.y/-uLight.x,z=vW.z+dx*uLight.z/-uLight.x;
          if(z>w.y||z<w.z)continue;
          float top=w.w;if(i==0)top+=abs(fract(z/1.72)-.5)<.255?.62:0.;
          s=max(s,smoothstep(top+.05,top-.05,h));}
        c*=mix(vec3(1.),uShadow,s);
        gl_FragColor=vec4(mix(c,uFog,smoothstep(uFogR.x,uFogR.y,vD)),1.);}`,
  });

  BB.World = class {
    constructor(scene) {
      this.scene = scene;
      this.sky = new T.Mesh(new T.PlaneGeometry(1, 1), skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = -10; scene.add(this.sky);
      this.sea = new T.Mesh(new T.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), seaMat); this.sea.position.y = -7; this.sea.frustumCulled = false; scene.add(this.sea);
      this.stat = BB.toonMat(); this.motes = [];
    }
    theme(k) {
      const t = this.th = BB.THEMES[k];
      skyMat.uniforms.uTop.value = v3(t.sky[0]); skyMat.uniforms.uCl.value = v3(t.cloud); U.uFog.value.copy(v3(t.sky[1]));
      seaMat.uniforms.uC0.value = v3(t.sea[0]); seaMat.uniforms.uC1.value = v3(t.sea[1]); seaMat.uniforms.uC2.value = v3(t.sea[2]);
      U.uSun.value.copy(v3(t.sun)); U.uAmbT.value.copy(v3(t.aT)); U.uAmbB.value.copy(v3(t.aB)); U.uShadow.value.copy(v3(t.sh));
    }
    // decks: [{x0,x1,d0,d1}] 床 / walls: [{x,d0,d1,h,side}] 影を落とす壁(先頭は胸壁)
    build(group, { decks, merlons, walls, halfW, isles = true }) {
      const t = this.th;
      U.uClipX.value.set(-halfW, halfW); seaMat.uniforms.uHW.value = halfW + .4;
      const fm = floorMat(); fm.uniforms.uCol.value = v3(t.floor);
      (walls || []).slice(0, 4).forEach((w, i) => fm.uniforms.uWalls.value[i].set(w.x, -w.d0, -w.d1, w.h));
      const tint = v3(t.wall), stone = (geo) => { const g = geo.clone(), c = g.attributes.aCol; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tint.x, c.getY(i) * tint.y, c.getZ(i) * tint.z); return g; };
      this.stone = stone;
      for (const k of decks) {
        const w = k.x1 - k.x0, l = k.d1 - k.d0, f = new T.Mesh(new T.PlaneGeometry(w, l).rotateX(-Math.PI / 2), fm);
        f.position.set((k.x0 + k.x1) / 2, 0, -(k.d0 + k.d1) / 2); group.add(f);
        const body = new T.Mesh(stone(BB.M.plain(new T.BoxGeometry(w + .9, 2.2, l), ['#d8d8e0', '#8a8a9c'])), this.stat);
        body.position.set(f.position.x, -1.12, f.position.z); group.add(body);
        const pg = stone(BB.M.plain(new T.BoxGeometry(w * .8, 8, 2.4), ['#b8b8c6', '#74748c'])), n = Math.ceil(l / 16);
        const pm = new T.InstancedMesh(pg, this.stat, n); pm.frustumCulled = false;
        for (let i = 0; i < n; i++) pm.setMatrixAt(i, new T.Matrix4().setPosition(f.position.x, -5.5, -(k.d0 + 6 + i * 16)));
        group.add(pm);
      }
      const spots = [];
      for (const m of merlons) for (let d = m.d0; d < m.d1; d += 1.72) spots.push([m.x, d + .86]);
      if (spots.length) {
        const im = new T.InstancedMesh(stone(BB.M.merlon()), this.stat, spots.length); im.frustumCulled = false;
        spots.forEach(([x, d], i) => im.setMatrixAt(i, new T.Matrix4().setPosition(x, 0, -d))); group.add(im);
        // 胸壁の凹凸と床の影の周期を合わせる
      }
      if (isles) for (let i = 0; i < 5; i++) {
        const s = new T.Mesh(BB.M.island(i * 7 + 3, t.isle[0], t.isle[1]), this.stat), side = i % 2 ? 1 : -1;
        s.position.set(side * (34 + i * 9), -9, -(50 + i * 21)); s.userData.isle = s.position.z; group.add(s);
      }
      this.group = group;
      this.motes.length = 0;
      if (t.mote) for (let i = 0; i < 46; i++) this.motes.push({ x: BB.rand(-13, 13), y: BB.rand(0, 14), d: BB.rand(-8, 34), s: BB.rand(.5, 1.3), p: BB.rand(6) });
    }
    draw(cam, glows, camD, dt, time) {
      skyMat.uniforms.uInv.value.copy(cam.projectionMatrixInverse); skyMat.uniforms.uCam.value.copy(cam.matrixWorld);
      this.sea.position.z = -camD - 120;
      if (this.group) for (const o of this.group.children) if (o.userData.isle !== undefined) o.position.z = o.userData.isle - camD * .86;
      if (!this.th || !this.th.mote) return;
      const [col, k] = this.th.mote, c = this._mc || (this._mc = {}), v = c[col] || (c[col] = v3(col));
      for (const m of this.motes) {
        m.y += (k === 2 ? -1.6 : k === 3 ? 1.5 : .25) * m.s * dt; m.x += Math.sin(time + m.p) * .3 * dt;
        if (m.y < -1) m.y = 14; if (m.y > 14.5) m.y = -1;
        let d = m.d - camD * (k === 1 ? 1 : 1); d = (d % 42 + 42) % 42 + 7;
        glows.add(m.x, m.y, -(camD + d), (k === 2 ? .34 : .42) * m.s, v.x, v.y, v.z, k === 1 ? .35 + .3 * Math.sin(time * 2 + m.p) : .75);
      }
    }
  };
})();
