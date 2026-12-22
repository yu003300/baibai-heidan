/* 倍々兵団 — 描画エンジン
   群衆は1種類につき描画1回(インスタンシング)。走る・揺れるは頂点シェーダー側で計算する。
   影は同じ形を地面に投影してもう1回描く。色はすべてsRGBのまま扱う(作画優先)。 */
(() => {
  const BB = window.BB, T = THREE;
  T.ColorManagement.enabled = false;

  const v3 = h => { const c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b); };
  BB.v3 = v3;

  // 全シェーダーで共有する値。テーマの切り替えはここを書き換えるだけ
  const U = BB.U = {
    uTime: { value: 0 },
    uLight: { value: new T.Vector3(-0.5, 0.86, 0.42).normalize() },
    uSun: { value: v3('#8c8272') },
    uAmbT: { value: v3('#a8b4cc') },
    uAmbB: { value: v3('#6c6884') },
    uFog: { value: v3('#cdefff') },
    uFogR: { value: new T.Vector2(45, 95) },
    uShadow: { value: v3('#8f96b8') },
    uClipX: { value: new T.Vector2(-6, 6) },
  };

  const COMMON = `
    uniform vec3 uLight,uSun,uAmbT,uAmbB,uFog;uniform vec2 uFogR;
    vec3 shade(vec3 base,vec3 N,vec3 V){
      float nl=dot(N,uLight);
      float k=smoothstep(-.08,.32,nl)*.72+.28*max(nl,0.);
      vec3 c=base*(mix(uAmbB,uAmbT,N.y*.5+.5)+uSun*k);
      vec3 H=normalize(uLight+V);
      c+=uSun*pow(max(dot(N,H),0.),30.)*.22;
      c+=uSun*pow(1.-max(dot(N,V),0.),3.)*.35*max(N.y+.25,0.);
      return c;
    }
    vec3 fogit(vec3 c,float d){float f=smoothstep(uFogR.x,uFogR.y,d);return mix(c,uFog,f);}`;

  // 部位(aPart): 1左脚 2右脚 3左腕 4右腕/武器 5マント 6左翼 7右翼 8,9四つ足の前脚 10,11後ろ脚(偶数と奇数は逆に振れる) 12尾 13象の鼻
  const POSE = `
    attribute vec3 aCol;attribute float aPart;
    uniform float uTime,uStride,uPace;
    void rotAt(inout vec2 p,inout vec2 n,float a,vec2 c){float s=sin(a),k=cos(a);mat2 m=mat2(k,s,-s,k);p=m*(p-c)+c;n=m*n;}
    // 位相が -100〜-99 のときは「斬る」動き(0振りかぶり→.38振り下ろし→.55もどす)
    void slash(inout vec3 p,inout vec3 n,float t){
      float a=t<.38?1.25*smoothstep(0.,.38,t):t<.55?mix(1.25,-1.55,(t-.38)/.17):-1.55*(1.-smoothstep(.55,1.,t));
      float g=smoothstep(.1,.5,t)*(1.-smoothstep(.65,1.,t));
      if(aPart>.5&&aPart<1.5)rotAt(p.yz,n.yz,.6*g,vec2(.4,0.));
      else if(aPart>1.5&&aPart<2.5)rotAt(p.yz,n.yz,-.7*g,vec2(.4,0.));
      else if(aPart>2.5&&aPart<3.5)rotAt(p.yz,n.yz,.5*g,vec2(.8,0.));
      else if(aPart>3.5&&aPart<4.5)rotAt(p.yz,n.yz,a,vec2(.8,0.));
    }
    void pose(inout vec3 p,inout vec3 n,float phase){
      if(phase<-90.){slash(p,n,phase+100.);return;}
      float ph=phase+uTime*uPace;float s=sin(ph);
      if(aPart>.5&&aPart<1.5)rotAt(p.yz,n.yz,s*uStride,vec2(.4,0.));
      else if(aPart>1.5&&aPart<2.5)rotAt(p.yz,n.yz,-s*uStride,vec2(.4,0.));
      else if(aPart>2.5&&aPart<3.5)rotAt(p.yz,n.yz,-s*uStride*.7,vec2(.8,0.));
      else if(aPart>3.5&&aPart<4.5)rotAt(p.yz,n.yz,s*uStride*.35,vec2(.8,0.));
      else if(aPart>4.5&&aPart<5.5){float w=max(.85-p.y,0.);p.z+=w*(.32*uStride+.1*sin(ph*.9+p.x*4.));p.x+=w*.08*sin(ph*.5);}
      else if(aPart>5.5&&aPart<6.5)rotAt(p.xy,n.xy,.22+.5*sin(uTime*8.+phase),vec2(.18,.75));
      else if(aPart>6.5&&aPart<7.5)rotAt(p.xy,n.xy,-.22-.5*sin(uTime*8.+phase),vec2(-.18,.75));
      else if(aPart>7.5&&aPart<11.5)rotAt(p.yz,n.yz,(mod(aPart+.5,2.)<1.?s:-s)*uStride,vec2(.62,aPart<9.5?-.42:.42));
      else if(aPart>11.5&&aPart<12.5){float w=max(p.z-.4,0.);p.x+=w*(.28*sin(uTime*5.+phase));p.y+=w*.35*uStride;}
      else if(aPart>12.5){float w=max(1.1-p.y,0.);p.x+=w*.35*sin(uTime*2.6+phase);p.z-=w*uStride*.9;}
      p.y+=abs(cos(ph))*.07*uStride;
    }`;

  const INST = `
    attribute vec4 iA;attribute vec4 iB; // iA=位置+大きさ iB=向き,位相,光り,倒れ
    vec3 place(vec3 p,inout vec3 n){
      float cp=cos(iB.w),sp=sin(iB.w);
      p.yz=mat2(cp,sp,-sp,cp)*p.yz;n.yz=mat2(cp,sp,-sp,cp)*n.yz;
      float cy=cos(iB.x),sy=sin(iB.x);
      p.xz=mat2(cy,-sy,sy,cy)*p.xz;n.xz=mat2(cy,-sy,sy,cy)*n.xz;
      return p*iA.w+iA.xyz;
    }`;

  const toonFrag = `
    ${COMMON}
    varying vec3 vC,vN,vW;varying float vF,vD,vH;uniform float uGlow;
    void main(){
      vec3 V=normalize(cameraPosition-vW);
      vec3 c=shade(vC*mix(.74,1.,vH),normalize(vN),V);
      c+=vC*uGlow;
      if(vF>=0.)c=mix(c,vec3(1.),vF);else c=mix(c,vec3(1.,.77,.16)*(.72+.75*dot(c,vec3(.34))),-vF);
      gl_FragColor=vec4(fogit(c,vD),1.);
    }`;

  const mat = (vs, fs, extra = {}, uni = {}) =>
    new T.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms: Object.assign({}, U, uni) }, extra));

  BB.crowdMat = (stride, pace) => mat(`
    ${POSE}${INST}
    varying vec3 vC,vN,vW;varying float vF,vD,vH;
    void main(){
      vec3 p=position,n=normal;vC=aCol;vH=smoothstep(0.,.55,p.y);
      pose(p,n,iB.y);
      vec3 w=place(p,n);vN=n;vW=w;vF=iB.z;
      vec4 mv=viewMatrix*vec4(w,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;
    }`, toonFrag, {}, { uStride: { value: stride }, uPace: { value: pace }, uGlow: { value: 0 } });

  // 動かない物(壁・門・城など)。InstancedMeshでも使える
  BB.toonMat = (opt = {}) => mat(`
    attribute vec3 aCol;varying vec3 vC,vN,vW;varying float vF,vD,vH;uniform float uFlash;
    float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
    void main(){
      vec4 p=vec4(position,1.);vec3 n=normal;vC=aCol;vH=1.;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;n=mat3(instanceMatrix)*n;
        vC*=.93+.12*h1(instanceMatrix[3].z*.71+instanceMatrix[3].x);
      #endif
      vec4 w=modelMatrix*p;vN=normalize(mat3(modelMatrix)*n);vW=w.xyz;vF=uFlash;
      vec4 mv=viewMatrix*w;vD=-mv.z;gl_Position=projectionMatrix*mv;
    }`, toonFrag, opt.side ? { side: opt.side } : {}, { uFlash: { value: 0 }, uGlow: { value: opt.glow || 0 } });

  const shadowFrag = `
    uniform vec3 uShadow;uniform vec2 uFogR,uClipX;varying float vD;varying vec3 vW;
    void main(){
      if(vW.x<uClipX.x||vW.x>uClipX.y)discard;
      float f=smoothstep(uFogR.x*.8,uFogR.y*.8,vD);
      gl_FragColor=vec4(mix(uShadow,vec3(1.),f),1.);
    }`;
  const FLAT = `
    uniform vec3 uLight;
    vec3 flat_(vec3 w){w.xz-=uLight.xz/uLight.y*max(w.y,0.);w.y=.02;return w;}`;
  // 影が重なっても濃くならないよう、ステンシルで1画素1回だけ塗る
  const shadowOpt = {
    blending: T.MultiplyBlending, transparent: true, depthWrite: false,
    stencilWrite: true, stencilRef: 0, stencilFunc: T.EqualStencilFunc,
    stencilZPass: T.IncrementStencilOp,
  };
  BB.crowdShadowMat = (stride, pace) => mat(`
    ${POSE}${INST}${FLAT}varying float vD;varying vec3 vW;
    void main(){vec3 p=position,n=normal;pose(p,n,iB.y);vec3 w=flat_(place(p,n));vW=w;
      vec4 mv=viewMatrix*vec4(w,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`, shadowFrag, shadowOpt,
    { uStride: { value: stride }, uPace: { value: pace } });
  BB.shadowMat = mat(`
    ${FLAT}varying float vD;varying vec3 vW;
    void main(){vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      vec3 w=flat_((modelMatrix*p).xyz);vW=w;
      vec4 mv=viewMatrix*vec4(w,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`, shadowFrag, shadowOpt);

  // ---------------------------------------------------------------- 群衆
  const SLOT = { A: 'iA', B: 'iB', C: 'iC' };
  const instGeo = (geo, names, cap) => {
    const g = new T.InstancedBufferGeometry();
    g.index = geo.index;
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    const arrs = names.map(nm => {
      const at = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      at.setUsage(T.DynamicDrawUsage);
      g.setAttribute(SLOT[nm], at);
      return at;
    });
    g.instanceCount = 0;
    return [g, arrs];
  };
  const upload = (at, n) => { at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; };

  BB.Crowd = class {
    constructor(scene, geo, cap, { stride = .7, pace = 11, shadow = true } = {}) {
      this.cap = cap; this.n = 0;
      [this.geo, [this.A, this.B]] = instGeo(geo, ['A', 'B'], cap);
      this.a = this.A.array; this.b = this.B.array;
      this.mat = BB.crowdMat(stride, pace);
      this.mesh = new T.Mesh(this.geo, this.mat);
      this.mesh.frustumCulled = false;
      scene.add(this.mesh);
      if (shadow) {
        this.smat = BB.crowdShadowMat(stride, pace);
        this.shadow = new T.Mesh(this.geo, this.smat);
        this.shadow.frustumCulled = false; this.shadow.renderOrder = 2;
        scene.add(this.shadow);
      }
    }
    stride(s, p) {
      for (const m of [this.mat, this.smat]) if (m) { m.uniforms.uStride.value = s; if (p) m.uniforms.uPace.value = p; }
    }
    begin() { this.n = 0; }
    add(x, y, z, scale, yaw = 0, phase = 0, flash = 0, pitch = 0) {
      if (this.n >= this.cap) return;
      const i = this.n++ * 4, a = this.a, b = this.b;
      a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = scale;
      b[i] = yaw; b[i + 1] = phase; b[i + 2] = flash; b[i + 3] = pitch;
    }
    end() {
      const n = this.n; this.geo.instanceCount = n;
      this.mesh.visible = n > 0; if (this.shadow) this.shadow.visible = n > 0 && BB.quality > 0;
      if (n) { upload(this.A, n); upload(this.B, n); }
    }
  };
  BB.quality = 2;

  // ---------------------------------------------------------------- 板ポリ系(光・矢・文字・体力バー)
  const quad = new T.PlaneGeometry(1, 1);
  class Quads {
    constructor(scene, cap, names, vs, fs, extra, order) {
      this.cap = cap; this.n = 0;
      const [g, at] = instGeo(quad, names, cap);
      this.geo = g; this.at = at; this.mat = mat(vs, fs, Object.assign({ transparent: true, depthWrite: false }, extra));
      this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
      scene.add(this.mesh);
    }
    begin() { this.n = 0; }
    set(k, x, y, z, w) { const a = this.at[k].array, i = this.n * 4; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = w; }
    end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) this.at.forEach(a => upload(a, this.n)); }
  }

  const ADD = { blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation };

  // 光の粒: kind 0=ふわ光 1=輪 2=十字のきらめき
  BB.Glows = class extends Quads {
    constructor(scene, cap) {
      super(scene, cap, ['A', 'B', 'C'], `
        attribute vec4 iA,iB,iC;varying vec2 vU;varying vec4 vC;varying float vK;
        void main(){vU=position.xy*2.;vC=iC;vK=iB.x;
          vec2 q=position.xy*iA.w;float c=cos(iB.y),s=sin(iB.y);q=mat2(c,s,-s,c)*q;
          vec4 mv=viewMatrix*vec4(iA.xyz,1.);
          if(iB.z>.5)mv=viewMatrix*vec4(iA.xyz+vec3(q.x,0.,q.y),1.);else mv.xy+=q;
          gl_Position=projectionMatrix*mv;}`, `
        varying vec2 vU;varying vec4 vC;varying float vK;
        void main(){float r=length(vU);float a;
          if(vK<.5)a=pow(max(1.-r,0.),2.);
          else if(vK<1.5)a=smoothstep(.62,.86,r)*smoothstep(1.,.9,r);
          else{vec2 p=abs(vU);a=max(1.-r,0.)*(.08/(p.x+.05)*step(p.x,.9)*.5+.08/(p.y+.05)*.5);}
          gl_FragColor=vec4(vC.rgb,a*vC.a);}`, ADD, 20);
    }
    add(x, y, z, size, r, g, b, a, kind = 0, rot = 0, ground = 0) {
      if (this.n >= this.cap) return;
      this.set(0, x, y, z, size); this.set(1, kind, rot, ground, 0); this.set(2, r, g, b, a); this.n++;
    }
  };

  // 飛んでいる矢。進行方向に伸びた光の線
  BB.Bolts = class extends Quads {
    constructor(scene, cap) {
      super(scene, cap, ['A', 'B', 'C'], `
        attribute vec4 iA,iB,iC;varying vec2 vU;varying vec4 vC;
        void main(){vU=position.xy;vC=iC;
          vec3 dir=vec3(iB.x,0.,iB.y);vec3 mid=iA.xyz-dir*iA.w*.5;
          vec3 side=normalize(cross(dir,cameraPosition-mid));
          vec3 w=mid+dir*position.y*iA.w+side*position.x*iB.z;
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, `
        varying vec2 vU;varying vec4 vC;
        void main(){float y=vU.y+.5,x=abs(vU.x)*2.;
          float core=smoothstep(.34,.12,x)*smoothstep(.0,.25,y)*smoothstep(1.,.93,y+x*.1);
          float halo=pow(max(1.-x,0.),2.)*y*smoothstep(1.,.9,y);
          vec3 c=mix(vC.rgb,vec3(1.),core*.85);
          gl_FragColor=vec4(c,clamp(core+halo*.75,0.,1.)*vC.a);}`, { side: T.DoubleSide }, 18);
    }
    add(x, y, z, len, dx, dz, w, r, g, b, a = 1) {
      if (this.n >= this.cap) return;
      this.set(0, x, y, z, len); this.set(1, dx, dz, w, 0); this.set(2, r, g, b, a); this.n++;
    }
  };

  // 体力バー
  BB.Bars = class extends Quads {
    constructor(scene, cap) {
      super(scene, cap, ['A', 'B'], `
        attribute vec4 iA,iB;varying vec2 vU;varying vec4 vB;
        void main(){vU=position.xy+.5;vB=iB;vec4 mv=viewMatrix*vec4(iA.xyz,1.);
          mv.xy+=position.xy*vec2(iA.w,iB.y);gl_Position=projectionMatrix*mv;}`, `
        varying vec2 vU;varying vec4 vB;
        void main(){vec2 px=vec2(vB.y/vB.z*.16,.16);
          vec3 c=vec3(.07,.05,.12);
          if(vU.x>px.x&&vU.x<1.-px.x&&vU.y>px.y&&vU.y<1.-px.y){
            float f=(vU.x-px.x)/(1.-2.*px.x);
            c=f<vB.x?mix(vec3(.86,.12,.16),vec3(1.,.42,.3),smoothstep(.35,.7,vU.y)):vec3(.2,.15,.24);
            if(vB.w>.5&&f<vB.x)c=mix(vec3(.1,.45,.95),vec3(.45,.8,1.),smoothstep(.35,.7,vU.y));}
          gl_FragColor=vec4(c,1.);}`, { depthTest: false }, 24);
    }
    add(x, y, z, w, h, frac, blue = 0) {
      if (this.n >= this.cap) return;
      this.set(0, x, y, z, w); this.set(1, BB.clamp(frac, 0, 1), h, w, blue); this.n++;
    }
  };

  // ---------------------------------------------------------------- 文字(1枚の文字表から一括描画)
  const CHARS = '0123456789+-×÷.万億兆京%HP♥!最';
  let atlas;
  const makeAtlas = () => {
    const S = 128, C = 8, R = 4, cv = document.createElement('canvas');
    cv.width = S * C; cv.height = S * R;
    const g = cv.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const adv = {}, idx = {};
    [...CHARS].forEach((ch, i) => {
      const x = (i % C) * S + S / 2, y = ((i / C) | 0) * S + S / 2;
      const big = /[0-9+\-×÷.%HP!]/.test(ch);
      g.font = `${big ? 92 : 78}px "Dela Gothic One","Hiragino Kaku Gothic StdN","Noto Sans JP",sans-serif`;
      g.fontWeight = 900;
      const w = Math.min(g.measureText(ch).width, 104);
      g.strokeStyle = '#000'; g.lineWidth = 20; g.strokeText(ch, x, y + 4, 104);
      g.fillStyle = '#fff'; g.fillText(ch, x, y + 4, 104);
      adv[ch] = (w + 3) / S; idx[ch] = i;
    });
    const tx = new T.CanvasTexture(cv);
    tx.generateMipmaps = true; tx.minFilter = T.LinearMipmapLinearFilter; tx.anisotropy = 4;
    return { tx, adv, idx };
  };
  BB.rebuildAtlas = () => { const n = makeAtlas(); if (atlas) { atlas.tx.dispose(); } atlas = n; BB._texts.forEach(t => t.mat.uniforms.uMap.value = n.tx); };
  BB._texts = [];
  BB.Texts = class extends Quads {
    constructor(scene, cap, onTop) {
      atlas = atlas || makeAtlas();
      super(scene, cap, ['A', 'B', 'C'], `
        attribute vec4 iA,iB,iC;varying vec2 vU;varying vec4 vC;
        void main(){vC=iC;vec2 cell=vec2(mod(iB.y,8.),floor(iB.y/8.));
          vU=vec2((cell.x+position.x+.5)/8.,1.-(cell.y+.5-position.y)/4.);
          vec4 mv=viewMatrix*vec4(iA.xyz,1.);mv.xy+=position.xy*iA.w+vec2(iB.x,0.);mv.z+=iB.z;
          gl_Position=projectionMatrix*mv;}`, `
        uniform sampler2D uMap;varying vec2 vU;varying vec4 vC;
        void main(){vec4 t=texture2D(uMap,vU);if(t.a<.02)discard;
          vec3 ink=vC.rgb*.16+vec3(.03,.03,.09);
          vec3 fill=vC.rgb;
          float f=clamp(t.r/max(t.a,.01),0.,1.);
          gl_FragColor=vec4(mix(ink,fill,f),t.a*vC.a);}`, { depthTest: !onTop }, onTop ? 30 : 16);
      this.mat.uniforms.uMap = { value: atlas.tx };
      BB._texts.push(this);
    }
    add(str, x, y, z, size, r = 1, g = 1, b = 1, a = 1, bias = 0) {
      const { adv, idx } = atlas;
      let w = 0; for (const c of str) w += adv[c] || .4;
      let ox = -w / 2 * size;
      for (const c of str) {
        if (this.n >= this.cap) return;
        const ad = (adv[c] || .4) * size;
        if (c in idx) { this.set(0, x, y, z, size); this.set(1, ox + ad / 2, idx[c], bias, 0); this.set(2, r, g, b, a); this.n++; }
        ox += ad;
      }
    }
  };

  // ---------------------------------------------------------------- 破片・煙・浮き文字・やられ役
  BB.Fx = class {
    constructor(scene) {
      this.sceneRef = scene;
      const cube = BB.M.plain(new T.BoxGeometry(1, 1, 1), '#ffffff');
      const lump = new BB.M.Mesher(); // もこもこした煙
      for (const [x, y, z, r] of [[0, .05, 0, .36], [.27, -.04, .08, .25], [-.26, 0, .1, .27], [.05, -.02, -.28, .25], [-.08, .24, .05, .24], [.12, .1, .27, .22]]) lump.add(new T.IcosahedronGeometry(r, 1), '#ffffff', { x, y, z });
      const ball = lump.build();
      const mk = (geo, cap) => {
        const [g, at] = instGeo(geo, ['A', 'B', 'C'], cap);
        const m = new T.Mesh(g, mat(`
          attribute vec4 iA,iB,iC;varying vec3 vC,vN,vW;varying float vD;
          void main(){vec3 p=position*iA.w,n=normal;
            float a=iB.x,b=iB.y;mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a)),q=mat2(cos(b),sin(b),-sin(b),cos(b));
            p.y*=iB.z;p.xy=r*p.xy;n.xy=r*n.xy;p.yz=q*p.yz;n.yz=q*n.yz;
            vC=iC.rgb;vN=n;vW=p+iA.xyz;vec4 mv=viewMatrix*vec4(vW,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
          `${COMMON}varying vec3 vC,vN,vW;varying float vD;
          void main(){gl_FragColor=vec4(fogit(shade(vC,normalize(vN),normalize(cameraPosition-vW)),vD),1.);}`));
        m.frustumCulled = false; scene.add(m);
        return { g, at, m, cap };
      };
      this.cubes = mk(cube, 900); this.balls = mk(ball, 400);
      this.glows = new BB.Glows(scene, 900);
      this.p = []; this.fl = []; this.gh = []; this.pool = [];
    }
    _p() { return this.pool.pop() || {}; }
    // t:0破片 1煙 2光 3輪(地面) 4きらめき
    spawn(t, x, y, z, vx, vy, vz, size, life, r, g, b, grav = 0, drag = 0, extra = 1) {
      if (this.p.length > 1500 || BB.headless) return;
      const o = this._p();
      o.t = t; o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.s = size; o.l = o.m = life;
      o.r = r; o.g = g; o.b = b; o.gr = grav; o.dr = drag; o.a = Math.random() * 6; o.e = extra;
      this.p.push(o);
    }
    burst(x, y, z, n, col, { speed = 5, size = .16, up = 4, life = .7, long = 1 } = {}) {
      const c = col.isVector3 ? col : (col = v3(col));
      if (BB.quality < 1) n = n >> 1;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, s = speed * (.3 + Math.random() * .7), k = .8 + Math.random() * .35;
        this.spawn(0, x, y, z, Math.cos(a) * s, up * (.3 + Math.random()), Math.sin(a) * s, size * (.6 + Math.random() * .8), life * (.6 + Math.random() * .6), c.x * k, c.y * k, c.z * k, 16, .5, long);
      }
    }
    puff(x, y, z, n, r = 1, g = 1, b = 1, size = .5, spread = 1.6) {
      if (BB.quality < 1) n = Math.ceil(n / 2);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, s = Math.random() * spread;
        this.spawn(1, x, y, z, Math.cos(a) * s, .6 + Math.random() * 1.4, Math.sin(a) * s, size * (.6 + Math.random() * .7), .3 + Math.random() * .3, r, g, b, 0, 2.5);
      }
    }
    flash(x, y, z, size, r, g, b, life = .22) { this.spawn(2, x, y, z, 0, 0, 0, size, life, r, g, b); }
    ring(x, z, size, r, g, b, life = .45) { this.spawn(3, x, .1, z, 0, 0, 0, size, life, r, g, b); }
    sparkle(x, y, z, n, r, g, b, spread = 1.5) {
      for (let i = 0; i < n; i++) this.spawn(4, x + BB.rand(-spread, spread), y + BB.rand(-.3, spread), z + BB.rand(-spread, spread) * .5, 0, BB.rand(.5, 2), 0, BB.rand(.5, 1.1), BB.rand(.4, .9), r, g, b);
    }
    float(str, x, y, z, size, col = '#ffffff', life = .9) {
      if (BB.headless) return;
      if (this.fl.length > 40) this.fl.shift();
      this.fl.push({ str, x, y, z, s: size, c: v3(col), l: life, m: life });
    }
    // やられた兵が白く飛んでいく
    ghost(crowd, x, y, z, scale, yaw, power = 1, back = 0, white = .85) { // back:その向き(z)へはね飛ばす
      if (this.gh.length > (BB.quality > 1 ? 260 : 120) || BB.headless) return;
      const a = Math.random() * 6.283;
      this.gh.push({ c: crowd, x, y, z, s: scale, yaw, vx: Math.cos(a) * 2.2 * power, vz: back ? back * (2.5 + Math.random() * 3) : Math.sin(a) * 2.2 * power, vy: (4 + Math.random() * 4) * power, l: .55, p: 0, vp: back ? -back * BB.rand(4, 11) * Math.cos(yaw) : BB.rand(-9, 9), w: white });
    }
    update(dt) {
      const p = this.p;
      for (let i = p.length - 1; i >= 0; i--) {
        const o = p[i]; o.l -= dt;
        if (o.l <= 0) { this.pool.push(o); p[i] = p[p.length - 1]; p.pop(); continue; }
        o.vy -= o.gr * dt; const k = Math.exp(-o.dr * dt); o.vx *= k; o.vz *= k; if (o.t === 1) o.vy *= k;
        o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += dt * 7;
        if (o.t === 0 && o.y < .08 && o.vy < 0 && o.y > -.6) { o.y = .08; o.vy *= -.35; o.vx *= .6; o.vz *= .6; }
      }
      for (let i = this.fl.length - 1; i >= 0; i--) { const f = this.fl[i]; f.l -= dt; f.y += dt * 1.6 * (f.l / f.m); if (f.l <= 0) this.fl.splice(i, 1); }
      const g = this.gh;
      for (let i = g.length - 1; i >= 0; i--) {
        const o = g[i]; o.l -= dt; if (o.l <= 0) { g[i] = g[g.length - 1]; g.pop(); continue; }
        o.vy -= 16 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.p += o.vp * dt;
      }
    }
    draw(texts) {
      let nc = 0, nb = 0;
      const put = (b, i, o, s) => {
        const a = b.at[0].array, r = b.at[1].array, c = b.at[2].array, k = i * 4;
        a[k] = o.x; a[k + 1] = o.y; a[k + 2] = o.z; a[k + 3] = s;
        r[k] = o.t ? o.a * .12 : o.a; r[k + 1] = o.a * (o.t ? .05 : .7); r[k + 2] = o.e; c[k] = o.r; c[k + 1] = o.g; c[k + 2] = o.b;
      };
      this.glows.begin();
      for (const o of this.p) {
        const t = o.l / o.m;
        if (o.t === 0) { if (nc < 900) put(this.cubes, nc++, o, o.s * Math.min(1, t * 3)); }
        else if (o.t === 1) { if (nb < 400) put(this.balls, nb++, o, o.s * Math.sin(Math.min(1, (1 - t) * 1.6 + .25) * 3.1416 * .92) * 1.5); }
        else if (o.t === 2) this.glows.add(o.x, o.y, o.z, o.s * (1.2 - t * .3), o.r, o.g, o.b, t);
        else if (o.t === 3) this.glows.add(o.x, o.y, o.z, o.s * (1 - t * t), o.r, o.g, o.b, t, 1, 0, 1);
        else this.glows.add(o.x, o.y, o.z, o.s * Math.sin(t * 3.14), o.r, o.g, o.b, 1, 2, o.a * .2);
      }
      for (const [b, n] of [[this.cubes, nc], [this.balls, nb]]) { b.g.instanceCount = n; b.m.visible = n > 0; if (n) b.at.forEach(a => upload(a, n)); }
      for (const o of this.gh) o.c.add(o.x, o.y, o.z, o.s * Math.min(1, o.l * 4), o.yaw, 0, o.w, o.p);
      for (const f of this.fl) {
        const t = 1 - f.l / f.m, pop = t < .15 ? .5 + t / .15 * .7 : 1.2 - Math.min(1, (t - .15) * 4) * .2;
        texts.add(f.str, f.x, f.y, f.z, f.s * pop, f.c.x, f.c.y, f.c.z, Math.min(1, f.l / f.m * 2.5));
      }
    }
    clear() { this.p.length = 0; this.fl.length = 0; this.gh.length = 0; }
  };

  // ---------------------------------------------------------------- ゲートの光る幕
  BB.gateMat = () => mat(`
    varying vec2 vU;varying float vD;varying vec3 vW;
    void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mv=viewMatrix*w;vD=-mv.z;gl_Position=projectionMatrix*mv;}`, `
    ${COMMON}
    uniform vec3 uA,uB;uniform float uTime,uPop,uW;varying vec2 vU;varying float vD;varying vec3 vW;
    void main(){
      vec2 e=min(vU,1.-vU)*vec2(uW,2.2);float ed=min(e.x,e.y);
      vec3 c=mix(uB,uA,smoothstep(0.,1.,vU.y));
      float sh=fract(vU.x*uW*.16+vU.y*.35-uTime*.35);
      c+=.16*smoothstep(.0,.04,sh)*smoothstep(.16,.1,sh);
      c=mix(c,vec3(1.),smoothstep(.13,.07,ed)*.75);
      c=mix(c,vec3(1.),uPop);
      gl_FragColor=vec4(fogit(c,vD),mix(.8,.93,vU.y)+uPop*.1);}`,
    { transparent: true, side: T.DoubleSide, depthWrite: false }, { uA: { value: v3('#46a8ff') }, uB: { value: v3('#1560e0') }, uPop: { value: 0 }, uW: { value: 4 } });
})();
