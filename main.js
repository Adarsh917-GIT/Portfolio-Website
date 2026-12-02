/* ═══════════════════════════════════════════════════════════════════
   main.js — Portfolio interactions
   • Theme toggle (dark / light) synced with hero + sections
   • Scroll-reveal for .reveal elements
   • IconFolder project cards (hover / click spread animation)
   • Liquid sculpture hero (WebGL2 GPGPU particles)
═══════════════════════════════════════════════════════════════════ */

/* ─── 1. THEME ─────────────────────────────────────────────────────── */
(function () {
  const root  = document.documentElement;
  const btn   = document.getElementById("themeToggle");
  const sun   = document.getElementById("sunIcon");
  const moon  = document.getElementById("moonIcon");
  const hero  = document.getElementById("hero");
  const fallback = document.getElementById("heroFallback");

  const LIGHT_IMG = "https://cdn.21st.dev/assets/mirror/ae/ae8c3de9003460e59182e950ccd345f68f27f9d0e4808b64c92c962a4eca7120.webp";
  const DARK_IMG  = "https://cdn.21st.dev/assets/mirror/a1/a1fa387b6e417b26a25f317559c87cce4d241c1052c52a2b3bc2966b2aaf9b65.webp";

  // Persist preference
  let theme = localStorage.getItem("theme") ||
    (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  function apply(t) {
    theme = t;
    root.dataset.theme = t;
    localStorage.setItem("theme", t);
    if (sun)  sun.style.display  = t === "dark"  ? "block" : "none";
    if (moon) moon.style.display = t === "light" ? "block" : "none";
    if (fallback) {
      fallback.src = t === "dark" ? DARK_IMG : LIGHT_IMG;
    }
    // update engine bg colour if WebGL is running
    if (window.__engine) {
      const bg = t === "dark" ? [17/255, 17/255, 16/255] : [235/255, 233/255, 229/255];
      window.__engine.setOptions({ bg, isDark: t === "dark" });
    }
  }

  apply(theme);
  if (btn) btn.addEventListener("click", () => apply(theme === "dark" ? "light" : "dark"));
})();

/* ─── 2. SCROLL REVEAL ─────────────────────────────────────────────── */
(function () {
  const els = document.querySelectorAll(".reveal");
  if (!els.length) return;
  const io = new IntersectionObserver(
    (entries) => entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add("visible"); io.unobserve(e.target); } }),
    { threshold: 0.12 }
  );
  els.forEach(el => io.observe(el));
})();

/* ─── 3. ICON FOLDER PROJECT CARDS ─────────────────────────────────── */
(function () {
  const folders = document.querySelectorAll(".project-folder");
  if (!folders.length) return;

  // scroll-in reveal
  const io = new IntersectionObserver(
    (entries) => entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add("pf-visible");
        io.unobserve(e.target);
      }
    }),
    { threshold: 0.25 }
  );

  folders.forEach(folder => {
    io.observe(folder);

    // hover (desktop)
    folder.addEventListener("pointerenter", e => {
      if (e.pointerType === "mouse") {
        folder.classList.add("pf-hover", "pf-lifted");
      }
    });
    folder.addEventListener("pointerleave", () => {
      folder.classList.remove("pf-hover", "pf-lifted");
    });

    // click / tap — toggle open
    folder.addEventListener("click", (e) => {
      // don't toggle if a link was clicked
      if (e.target.closest("a")) return;
      const isOpen = folder.classList.toggle("pf-open");
      folder.setAttribute("aria-expanded", String(isOpen));
      folder.classList.toggle("pf-lifted", isOpen);
    });

    // keyboard
    folder.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        folder.click();
      }
    });
  });
})();

/* ─── 4. LIQUID SCULPTURE HERO (WebGL2) ─────────────────────────────── */
(function () {
  /* ── shaders ── */
  const NOISE = `
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); vec2 u=f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),u.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),u.x),u.y); }
vec2 ambientField(vec2 uv,float t){
  vec2 q=uv*vec2(3.2,1.7);
  vec2 a=vec2(vnoise(q+vec2(t*.11,0.))-0.5,vnoise(q+vec2(5.2,t*.08)+3.1)-0.5);
  vec2 q2=uv*vec2(7.5,4.)+vec2(-t*.19,t*.13);
  vec2 b=vec2(vnoise(q2+1.7)-0.5,vnoise(q2+9.3)-0.5);
  return a+b*.45;
}`;
  const ENERGY = `
float energyAt(vec2 rp,vec2 mouse,float radius,float presence,float wakeE){
  vec2 d=rp-mouse;
  float f=exp(-dot(d,d)/(radius*radius))*presence;
  return smoothstep(0.06,0.5,f*1.15+wakeE*1.7);
}`;

  const QUAD_VS = `#version 300 es
layout(location=0)in vec2 aPos;
out vec2 vUv;
void main(){vUv=aPos*.5+.5;gl_Position=vec4(aPos,0.,1.);}`;

  const FLOW_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uPrev; uniform vec2 uTexel,uMouse,uVel,uSize;
uniform float uRadius,uPresence,uDecay;
vec2 decV(vec4 c){return(c.rg*255.-128.)/127.;}
void main(){
  vec2 v0=decV(texture(uPrev,vUv));
  vec2 uv=vUv-v0*uTexel*2.5;
  vec4 c=texture(uPrev,uv)*.52+.12*(texture(uPrev,uv+vec2(uTexel.x,0.))+texture(uPrev,uv-vec2(uTexel.x,0.))+texture(uPrev,uv+vec2(0.,uTexel.y))+texture(uPrev,uv-vec2(0.,uTexel.y)));
  vec2 v=decV(c); float p=c.b;
  vec2 d=(vUv-uMouse)*uSize;
  float f=exp(-dot(d,d)/(uRadius*uRadius))*uPresence;
  float sp=clamp(length(uVel)*2.5,0.,1.);
  v+=uVel*f*.22; p=max(p,f*sp);
  v*=uDecay; p*=uDecay;
  v=sign(v)*max(abs(v)-1.2/127.,0.);
  p=max(p-1.2/255.,0.);
  v=clamp(v,-1.,1.);
  o=vec4((v*127.+128.)/255.,p,1.);
}`;

  const SIM_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uState,uHome,uFlow;
uniform vec2 uSize,uMouse;
uniform float uRadius,uPresence,uStrength,uSpread,uTurb,uReturn,uTime,uDt,uIntro;
${NOISE}
vec2 curl(vec2 p){const float e=.35;float a=vnoise(p+vec2(0.,e))-vnoise(p-vec2(0.,e));float b=vnoise(p+vec2(e,0.))-vnoise(p-vec2(e,0.));return vec2(a,-b)/(2.*e);}
void main(){
  ivec2 ij=ivec2(gl_FragCoord.xy);
  vec4 hm=texelFetch(uHome,ij,0);
  if(hm.w<=0.){o=vec4(0.);return;}
  vec4 st=texelFetch(uState,ij,0);
  vec2 off=st.xy,vel=st.zw;
  float sd=hm.z,light=.45+sd*1.1;
  vec2 p=hm.xy*uSize+off;
  vec4 fl=texture(uFlow,clamp(p/uSize,0.,1.));
  vec2 wake=(fl.rg*255.-128.)/127.;
  float pr=fl.b;
  vec2 toM=p-uMouse;
  float r2=dot(toM,toM),f=exp(-r2/(uRadius*uRadius))*uPresence;
  vec2 n=toM*inversesqrt(r2+1.);
  float e=clamp(pr*2.+f,0.,1.);
  vec2 acc=vec2(0.);
  acc+=n*f*1.25*uStrength*uSpread*light;
  acc+=vec2(-n.y,n.x)*f*1.45*uStrength*uSpread*(.4+sd);
  acc+=(wake*42.*uSpread*light-vel)*e*.08;
  vec2 q=p*.0095+vec2(uTime*.35,-uTime*.2);
  vec2 c=curl(q)+.5*curl(q*2.3+7.1);
  acc+=c*(e*1.2*uSpread+uIntro*1.5)*uTurb*light;
  float k=(.006+.02*uReturn)*(.65+sd*.7)*(1.-uIntro*.75);
  acc-=off*k;
  vel+=acc*uDt;
  vel*=pow(mix(.93,.955,e),uDt);
  off+=vel*uDt;
  if(dot(off,off)<.0004&&dot(vel,vel)<.0004){off=vec2(0.);vel=vec2(0.);}
  o=vec4(off,vel);
}`;

  const PART_VS = `#version 300 es
precision highp float;
layout(location=0)in vec2 aCorner;
uniform sampler2D uState,uHome,uCol,uFlow;
uniform int uTexW;
uniform vec4 uRect;
uniform vec2 uRes,uMouse;
uniform float uRadius,uPresence,uDot,uTime,uAmbient,uStreak,uIntroVis,uRest;
uniform vec3 uTint;
out vec2 vLocal; out float vHalfLen,vR; out vec3 vCol; out float vA;
${NOISE}
${ENERGY}
void main(){
  int id=gl_InstanceID;
  ivec2 ij=ivec2(id%uTexW,id/uTexW);
  vec4 hm=texelFetch(uHome,ij,0);
  vec4 st=texelFetch(uState,ij,0);
  vec4 cl=texelFetch(uCol,ij,0);
  float wakeE=texture(uFlow,hm.xy).b;
  float E=energyAt(hm.xy*uRect.zw,uMouse,uRadius,uPresence,wakeE);
  float lift=smoothstep(.35,2.5,length(st.xy));
  float a=max(max(E,lift),max(uRest,1.-uIntroVis));
  if(a<.01||hm.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec2 base=uRect.xy+hm.xy*uRect.zw+st.xy;
  base-=ambientField(hm.xy,uTime)*10.*uAmbient;
  vec2 v=st.zw; float sp=length(v);
  vec2 dir=sp>.001?v/sp:vec2(1.,0.);
  float r=uDot*hm.w*.5,len=min(sp*1.25,18.)*uStreak;
  vec2 lc=aCorner*vec2(r+len*.5+1.,r+1.);
  vec2 center=base-dir*len*.5;
  vec2 world=center+dir*lc.x+vec2(-dir.y,dir.x)*lc.y;
  vec2 clip=world/uRes*2.-1.;
  gl_Position=vec4(clip.x,-clip.y,0.,1.);
  vLocal=lc; vHalfLen=len*.5; vR=r;
  vec3 col=cl.rgb*uTint;
  float glint=smoothstep(2.,16.,sp);
  col=mix(col,min(col*1.18+vec3(.07,.075,.085),vec3(1.)),.75*glint);
  vCol=col; vA=a;
}`;

  const PART_FS = `#version 300 es
precision highp float;
in vec2 vLocal; in float vHalfLen,vR; in vec3 vCol; in float vA;
uniform float uDpr; out vec4 o;
void main(){
  vec2 q=vec2(max(abs(vLocal.x)-vHalfLen,0.),vLocal.y);
  float d=length(q)-vR;
  float a=clamp(.5-d*uDpr,0.,1.);
  float tail=vHalfLen>0.?clamp(.5-vLocal.x/(2.*(vHalfLen+vR)),0.,1.):0.;
  a*=1.-tail*.55; a*=vA;
  if(a<.004)discard;
  o=vec4(vCol*a,a);
}`;

  const IMG_FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uImg,uFlow;
uniform vec2 uRes,uMouse;
uniform float uDpr,uPresence,uRadius,uStrength,uTime,uAmbient,uIntroVis,uRest,uAlphaMode;
uniform vec4 uRect;
uniform vec3 uBg,uImgBg,uTint;
${NOISE}
${ENERGY}
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
  vec2 size=uRect.zw,uv=(px-uRect.xy)/size;
  if(uv.x<-.05||uv.x>1.05||uv.y<-.12||uv.y>1.12){o=vec4(0.);return;}
  vec4 fl=texture(uFlow,clamp(uv,0.,1.));
  vec2 vel=(fl.rg*255.-128.)/127.;
  vec2 rp=uv*size,toM=rp-uMouse;
  float fall=exp(-dot(toM,toM)/(uRadius*uRadius))*uPresence;
  vec2 disp=-toM*.22*uStrength*fall-vel*10.*uStrength;
  disp+=ambientField(uv,uTime)*10.*uAmbient;
  vec2 suv=uv+disp/size;
  vec4 tx=texture(uImg,suv);
  vec3 col=tx.rgb;
  vec2 e=smoothstep(vec2(0.),vec2(.004,.01),suv)*smoothstep(vec2(1.),vec2(.996,.99),suv);
  float key=uAlphaMode>.5?tx.a:smoothstep(.012,.05,length(col-uImgBg));
  float k=key*e.x*e.y;
  float E=energyAt(rp,uMouse,uRadius,uPresence,fl.b);
  float show=(1.-max(E,uRest))*uIntroVis;
  vec3 mat=uAlphaMode>.5?col:col*uTint;
  float A=k*show;
  o=vec4(mat*A,A);
}`;

  /* ── helpers ── */
  const TEX_W = 1024;
  const clamp = (v,a,b) => Math.min(b, Math.max(a, v));

  function compile(gl, vs, fs) {
    const sh = (t, src) => {
      const s = gl.createShader(t);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const e = gl.getShaderInfoLog(s);
        gl.deleteShader(s);
        throw new Error("Shader: " + e);
      }
      return s;
    };
    const p = gl.createProgram();
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, v); gl.attachShader(p, f);
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Link: " + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      if (info) u[info.name] = gl.getUniformLocation(p, info.name);
    }
    return { p, u };
  }

  function makeTex(gl, internal, w, h, format, type, data, filter) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /* ── engine ── */
  class Engine {
    constructor(canvas, onFail) {
      this.canvas = canvas;
      this.onFail = onFail;
      this.mouse = { x: -9999, y: -9999 };
      this.prevMouse = { x: -9999, y: -9999 };
      this.target = { x: -9999, y: -9999 };
      this.mvel = { x: 0, y: 0 };
      this.presence = 0; this.presenceTarget = 0; this.burst = 0;
      this.flowing = 0; this.settle = 1e9; this.time = 0;
      this.running = false; this.ready = false; this.lost = false;
      this.n = 0; this.texH = 1; this.stateIdx = 0; this.flowIdx = 0;
      this.stateTex = []; this.stateFb = []; this.flowTex = []; this.flowFb = [];
      this.imgTex = null; this.homeTex = null; this.colTex = null;
      const isDark = typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
      this.isDark = isDark;
      this.alphaMode = false;
      this.imgBg = isDark ? [17/255, 17/255, 16/255] : [0.918, 0.914, 0.906];
      this.bg = isDark ? [17/255, 17/255, 16/255] : [235/255, 233/255, 229/255];
      this.rect = { x: 0, y: 0, w: 1, h: 1 };
      this.cssW = 1; this.cssH = 1;
      this.aspect = 2.5;
      this.flowW = 256; this.flowH = 104;
      this.gridW = 1;
      this.radius = 220; this.strength = 1;
      this.last = 0; this.raf = 0; this.skip = 0;

      const gl = canvas.getContext("webgl2", {
        alpha: true, antialias: false, depth: false, stencil: false,
        premultipliedAlpha: true, preserveDrawingBuffer: false,
        powerPreference: "high-performance",
      });
      if (!gl) throw new Error("No WebGL2");
      this.gl = gl;
      const full = gl.getExtension("EXT_color_buffer_float");
      const half = full ? null : gl.getExtension("EXT_color_buffer_half_float");
      if (!full && !half) throw new Error("No float RT");
      this.stateInternal = gl.RGBA16F; this.stateType = gl.HALF_FLOAT;

      this.pFlow = compile(gl, QUAD_VS, FLOW_FS);
      this.pSim  = compile(gl, QUAD_VS, SIM_FS);
      this.pPart = compile(gl, PART_VS, PART_FS);
      this.pImg  = compile(gl, QUAD_VS, IMG_FS);

      this.vao = gl.createVertexArray();
      gl.bindVertexArray(this.vao);
      this.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      for (let i = 0; i < 2; i++) {
        const t = makeTex(gl, gl.RGBA8, this.flowW, this.flowH, gl.RGBA, gl.UNSIGNED_BYTE, null, gl.LINEAR);
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        this.flowTex.push(t); this.flowFb.push(fb);
      }
      this.clearFlow();
      canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); this.lost = true; this.stop(); onFail(); });
    }

    setOptions(opts) {
      if (opts.bg) this.bg = opts.bg;
      if (opts.isDark != null) this.isDark = opts.isDark;
      if (opts.radius != null) this.radius = opts.radius;
    }

    clearFlow() {
      const gl = this.gl;
      for (const fb of this.flowFb) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(0, 0, this.flowW, this.flowH);
        gl.clearColor(128/255, 128/255, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    clearState() {
      const gl = this.gl;
      for (const fb of this.stateFb) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(0, 0, TEX_W, this.texH);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    setImage(img) {
      const gl = this.gl;
      this.aspect = img.naturalWidth / img.naturalHeight || 2.5;
      this.flowH = Math.max(32, Math.round(this.flowW / this.aspect));
      for (const t of this.flowTex) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.flowW, this.flowH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      this.clearFlow();
      if (this.imgTex) gl.deleteTexture(this.imgTex);
      this.imgTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.imgTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.buildParticles(img);
      this.ready = true;
      this.wake();
    }

    buildParticles(img) {
      const gl = this.gl;
      const gw = 1000, gh = Math.max(1, Math.round(gw / this.aspect));
      this.gridW = gw;
      let data;
      try {
        const c = document.createElement("canvas");
        c.width = gw; c.height = gh;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, gw, gh);
        data = ctx.getImageData(0, 0, gw, gh).data;
      } catch { throw new Error("CORS"); }

      let transparent = 0;
      for (let i = 3; i < data.length; i += 4 * 7) if (data[i] < 250) transparent++;
      this.alphaMode = transparent > data.length / (4 * 7) / 20;

      if (!this.alphaMode) {
        let r = 0, g = 0, b = 0, n = 0;
        const pw = Math.max(2, Math.round(gw * 0.012));
        for (const [cx, cy] of [[0,0],[gw-pw,0],[0,gh-pw],[gw-pw,gh-pw]]) {
          for (let y = cy; y < cy + pw; y++)
            for (let x = cx; x < cx + pw; x++) {
              const i = (y * gw + x) * 4;
              r += data[i]; g += data[i+1]; b += data[i+2]; n++;
            }
        }
        this.imgBg = [r/n/255, g/n/255, b/n/255];
      }

      const home = [], col = [];
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const i = (y * gw + x) * 4;
          const r = data[i]/255, g = data[i+1]/255, b = data[i+2]/255;
          if (this.alphaMode) {
            const a = data[i+3]/255;
            if (a < 0.12) continue;
            if (a < 0.5 && Math.random() > a * 2) continue;
          } else {
            const dev = Math.hypot(r - this.imgBg[0], g - this.imgBg[1], b - this.imgBg[2]);
            if (dev < 0.03) continue;
            if (dev < 0.07 && Math.random() > (dev - 0.03) / 0.04) continue;
          }
          const jx = (Math.random() - .5) * .6, jy = (Math.random() - .5) * .6;
          home.push((x + .5 + jx)/gw, (y + .5 + jy)/gh, Math.random(), .85 + Math.random()*.3);
          col.push(data[i], data[i+1], data[i+2], 255);
        }
      }
      this.n = home.length / 4;
      this.texH = Math.max(1, Math.ceil(this.n / TEX_W));
      const total = TEX_W * this.texH;
      const homeArr = new Float32Array(total * 4); homeArr.set(home);
      const colArr  = new Uint8Array(total * 4);   colArr.set(col);

      for (const t of [this.homeTex, this.colTex, ...this.stateTex]) if (t) gl.deleteTexture(t);
      for (const f of this.stateFb) gl.deleteFramebuffer(f);
      this.stateTex = []; this.stateFb = [];
      this.homeTex = makeTex(gl, gl.RGBA32F, TEX_W, this.texH, gl.RGBA, gl.FLOAT, homeArr, gl.NEAREST);
      this.colTex  = makeTex(gl, gl.RGBA8,   TEX_W, this.texH, gl.RGBA, gl.UNSIGNED_BYTE, colArr, gl.NEAREST);
      for (let i = 0; i < 2; i++) {
        const t = makeTex(gl, this.stateInternal, TEX_W, this.texH, gl.RGBA, this.stateType, null, gl.NEAREST);
        const fb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        this.stateTex.push(t); this.stateFb.push(fb);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.clearState();
    }

    resize(cssW, cssH, rect) {
      this.cssW = Math.max(1, cssW); this.cssH = Math.max(1, cssH);
      this.rect = rect;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = cssW * cssH * dpr * dpr;
      if (px > 4.5e6) dpr = Math.max(1, Math.sqrt(4.5e6 / (cssW * cssH)));
      const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w; this.canvas.height = h;
      }
      this.draw();
    }

    pointer(type, x, y) {
      if (type === "leave") { this.presenceTarget = 0; this.wake(); return; }
      if (this.mouse.x < -9000 || type === "down") {
        this.mouse.x = this.prevMouse.x = x; this.mouse.y = this.prevMouse.y = y;
      }
      this.target.x = x; this.target.y = y;
      this.presenceTarget = 1; this.settle = 0;
      if (type === "down") this.burst = 1;
      this.wake();
    }

    wake() {
      if (!this.ready || this.running || this.lost) { if (this.ready) this.draw(); return; }
      this.running = true; this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame.bind(this));
    }

    stop() { this.running = false; cancelAnimationFrame(this.raf); }

    frame(now) {
      if (!this.running) return;
      const rawMs = now - this.last;
      const dt = clamp(rawMs / 16.667, 0.25, 3);
      this.last = now;
      const ease = 1 - Math.pow(1 - .22, dt);
      this.mouse.x += (this.target.x - this.mouse.x) * ease;
      this.mouse.y += (this.target.y - this.mouse.y) * ease;
      const vx = (this.mouse.x - this.prevMouse.x) / dt;
      const vy = (this.mouse.y - this.prevMouse.y) / dt;
      this.prevMouse.x = this.mouse.x; this.prevMouse.y = this.mouse.y;
      this.mvel.x += (clamp(vx, -60, 60) - this.mvel.x) * .5;
      this.mvel.y += (clamp(vy, -60, 60) - this.mvel.y) * .5;
      const pk = this.presenceTarget > this.presence ? .1 : .035;
      this.presence += (this.presenceTarget - this.presence) * (1 - Math.pow(1 - pk, dt));
      if (this.presence < .001 && this.presenceTarget === 0) this.presence = 0;
      const fk = this.presenceTarget > this.flowing ? .05 : .018;
      this.flowing += (this.presenceTarget - this.flowing) * (1 - Math.pow(1 - fk, dt));
      if (this.flowing < .002 && this.presenceTarget === 0) this.flowing = 0;
      const interacting = this.presence > .001 || this.burst > 0;
      this.settle = interacting ? 0 : this.settle + dt;
      const active = interacting || this.settle < 270;
      if (!active) {
        this.draw();
        this.raf = requestAnimationFrame(this.frame.bind(this));
        if (this.skip++ % 2) return;
        this.time += (dt * 2) / 60;
        return;
      }
      this.raf = requestAnimationFrame(this.frame.bind(this));
      this.time += (dt * (1 + this.flowing * 1.6)) / 60;
      this.stepFlow(dt); this.stepSim(dt);
      this.burst = Math.max(0, this.burst - .1 * dt);
      this.draw();
    }

    stepFlow(dt) {
      const gl = this.gl, P = this.pFlow, dst = 1 - this.flowIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.flowFb[dst]);
      gl.viewport(0, 0, this.flowW, this.flowH);
      gl.disable(gl.BLEND); gl.useProgram(P.p); gl.bindVertexArray(this.vao);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.flowTex[this.flowIdx]);
      gl.uniform1i(P.u.uPrev, 0);
      gl.uniform2f(P.u.uTexel, 1/this.flowW, 1/this.flowH);
      const r = this.rect;
      gl.uniform2f(P.u.uMouse, (this.mouse.x-r.x)/r.w, (this.mouse.y-r.y)/r.h);
      gl.uniform2f(P.u.uVel, clamp(this.mvel.x/40,-1,1), clamp(this.mvel.y/40,-1,1));
      gl.uniform2f(P.u.uSize, r.w, r.h);
      gl.uniform1f(P.u.uRadius, this.radius * clamp(r.w/1400, .6, 1.25));
      gl.uniform1f(P.u.uPresence, Math.max(this.presence, this.burst));
      gl.uniform1f(P.u.uDecay, Math.pow(.968, dt));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.flowIdx = dst;
    }

    stepSim(dt) {
      if (!this.n) return;
      const gl = this.gl, P = this.pSim, r = this.rect, dst = 1 - this.stateIdx;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.stateFb[dst]);
      gl.viewport(0, 0, TEX_W, this.texH);
      gl.disable(gl.BLEND); gl.useProgram(P.p); gl.bindVertexArray(this.vao);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.stateTex[this.stateIdx]); gl.uniform1i(P.u.uState, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.homeTex); gl.uniform1i(P.u.uHome, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.flowTex[this.flowIdx]); gl.uniform1i(P.u.uFlow, 2);
      gl.uniform2f(P.u.uSize, r.w, r.h);
      gl.uniform2f(P.u.uMouse, this.mouse.x-r.x, this.mouse.y-r.y);
      const rad = this.radius * clamp(r.w/1400, .6, 1.25);
      gl.uniform1f(P.u.uRadius, rad);
      gl.uniform1f(P.u.uPresence, Math.max(this.presence, this.burst));
      gl.uniform1f(P.u.uStrength, this.strength * (1 + this.burst * 1.5));
      gl.uniform1f(P.u.uSpread, 1);
      gl.uniform1f(P.u.uTurb, 1);
      gl.uniform1f(P.u.uReturn, 1);
      gl.uniform1f(P.u.uTime, this.time);
      gl.uniform1f(P.u.uDt, dt);
      gl.uniform1f(P.u.uIntro, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.stateIdx = dst;
    }

    draw() {
      if (!this.ready || this.lost) return;
      const gl = this.gl, r = this.rect;
      const dpr = this.canvas.width / this.cssW;
      const pres = Math.max(this.presence, this.burst);
      const mx = this.mouse.x - r.x, my = this.mouse.y - r.y;
      const [br, bg, bb] = this.bg;
      const [ir, ig, ib] = this.imgBg;
      const isDark = this.isDark ?? (document.documentElement.dataset.theme === "dark");
      let tint = [1, 1, 1];
      if (!this.alphaMode && !isDark) {
        tint = [
          clamp(br / Math.max(ir, 0.01), 0.85, 1.15),
          clamp(bg / Math.max(ig, 0.01), 0.85, 1.15),
          clamp(bb / Math.max(ib, 0.01), 0.85, 1.15),
        ];
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.bindVertexArray(this.vao);
      gl.disable(gl.BLEND);

      const I = this.pImg;
      gl.useProgram(I.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.imgTex); gl.uniform1i(I.u.uImg, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.flowTex[this.flowIdx]); gl.uniform1i(I.u.uFlow, 1);
      gl.uniform2f(I.u.uRes, this.cssW, this.cssH);
      gl.uniform1f(I.u.uDpr, dpr);
      gl.uniform4f(I.u.uRect, r.x, r.y, r.w, r.h);
      gl.uniform3f(I.u.uBg, br, bg, bb);
      gl.uniform3f(I.u.uImgBg, ir, ig, ib);
      if (I.u.uTint) gl.uniform3f(I.u.uTint, tint[0], tint[1], tint[2]);
      gl.uniform2f(I.u.uMouse, mx, my);
      gl.uniform1f(I.u.uPresence, pres);
      gl.uniform1f(I.u.uRadius, this.radius * clamp(r.w/1400, .6, 1.25));
      gl.uniform1f(I.u.uStrength, this.strength);
      gl.uniform1f(I.u.uTime, this.time);
      gl.uniform1f(I.u.uAmbient, 0);
      gl.uniform1f(I.u.uIntroVis, 1);
      gl.uniform1f(I.u.uRest, 0);
      gl.uniform1f(I.u.uAlphaMode, this.alphaMode ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!this.n) return;
      const P = this.pPart;
      gl.useProgram(P.p);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.stateTex[this.stateIdx]); gl.uniform1i(P.u.uState, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.homeTex); gl.uniform1i(P.u.uHome, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.colTex); gl.uniform1i(P.u.uCol, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.flowTex[this.flowIdx]); gl.uniform1i(P.u.uFlow, 3);
      gl.uniform1i(P.u.uTexW, TEX_W);
      gl.uniform4f(P.u.uRect, r.x, r.y, r.w, r.h);
      gl.uniform2f(P.u.uRes, this.cssW, this.cssH);
      gl.uniform2f(P.u.uMouse, mx, my);
      gl.uniform1f(P.u.uRadius, this.radius * clamp(r.w/1400, .6, 1.25));
      gl.uniform1f(P.u.uPresence, pres);
      gl.uniform1f(P.u.uDot, (r.w / this.gridW) * 1.45);
      gl.uniform1f(P.u.uTime, this.time);
      gl.uniform1f(P.u.uAmbient, 0);
      gl.uniform1f(P.u.uStreak, 1);
      gl.uniform1f(P.u.uIntroVis, 1);
      gl.uniform1f(P.u.uRest, 0);
      gl.uniform1f(P.u.uDpr, dpr);
      gl.uniform3f(P.u.uTint, tint[0], tint[1], tint[2]);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n);
      gl.disable(gl.BLEND);
    }

    destroy() {
      this.stop();
      const gl = this.gl;
      if (!this.lost) {
        gl.deleteBuffer(this.quad); gl.deleteVertexArray(this.vao);
        for (const t of [...this.flowTex, ...this.stateTex, this.imgTex, this.homeTex, this.colTex]) if (t) gl.deleteTexture(t);
        for (const f of [...this.flowFb, ...this.stateFb]) gl.deleteFramebuffer(f);
        for (const p of [this.pFlow, this.pSim, this.pPart, this.pImg]) if (p) gl.deleteProgram(p.p);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    }
  }

  /* ── init hero ── */
  const heroEl   = document.getElementById("hero");
  const canvas   = document.getElementById("heroCanvas");
  const fallback = document.getElementById("heroFallback");
  const hint     = document.getElementById("heroHint");
  if (!heroEl || !canvas) return;

  let engine = null;
  const isDark = () => document.documentElement.dataset.theme === "dark";

  const IMGS = {
    light: "https://cdn.21st.dev/assets/mirror/ae/ae8c3de9003460e59182e950ccd345f68f27f9d0e4808b64c92c962a4eca7120.webp",
    dark:  "https://cdn.21st.dev/assets/mirror/a1/a1fa387b6e417b26a25f317559c87cce4d241c1052c52a2b3bc2966b2aaf9b65.webp",
  };

  function heroRect() {
    const w = heroEl.clientWidth, h = heroEl.clientHeight;
    const aspect = engine ? engine.aspect : 1983/793;
    // place sculpture: right half, vertically centered in the band above copy
    const bandTop  = 80;
    const bandBot  = h * .72;
    const bandH    = bandBot - bandTop;
    let rw = w * 1.02, maxH = bandH * 1.1;
    if (rw / aspect > maxH) rw = maxH * aspect;
    const rh = rw / aspect;
    const cx = w * .62, cy = (bandTop + bandBot) / 2;
    return { x: cx - rw/2, y: cy - rh/2, w: rw, h: rh };
  }

  function relayout() {
    const w = heroEl.clientWidth, h = heroEl.clientHeight;
    const rect = heroRect();
    if (fallback) {
      fallback.style.left   = rect.x + "px";
      fallback.style.top    = rect.y + "px";
      fallback.style.width  = rect.w + "px";
      fallback.style.height = rect.h + "px";
      fallback.style.position = "absolute";
      fallback.style.transform = "";
      fallback.style.right  = "";
    }
    if (engine) engine.resize(w, h, rect);
  }

  try {
    const dark = isDark();
    engine = new Engine(canvas, () => { canvas.style.opacity = "0"; });
    engine.setOptions({
      bg: dark ? [17/255, 17/255, 16/255] : [235/255, 233/255, 229/255],
      isDark: dark,
    });
    window.__engine = engine;
  } catch(e) {
    console.warn("WebGL2 unavailable:", e.message);
  }

  function loadImg(url) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload  = () => res(img);
      img.onerror = () => rej(new Error("Load failed: " + url));
      img.src = url;
    });
  }

  (async () => {
    try {
      const img = await loadImg(IMGS[isDark() ? "dark" : "light"]);
      if (engine) {
        engine.setImage(img);
        relayout();
        canvas.style.opacity = "1";
        if (fallback) fallback.style.opacity = "0";
      }
    } catch(e) {
      console.warn("Hero image failed:", e.message);
    }
  })();

  const ro = new ResizeObserver(relayout);
  ro.observe(heroEl);

  // pointer events
  let touched = false;
  const pos = (e) => {
    const b = heroEl.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  const markTouched = () => {
    if (!touched) { touched = true; if (hint) hint.style.opacity = "0"; }
  };
  heroEl.addEventListener("pointermove", e => {
    if (!engine) return;
    const [x, y] = pos(e);
    if (e.pointerType === "touch" && e.buttons === 0) return;
    engine.pointer("move", x, y);
    markTouched();
  }, { passive: true });
  heroEl.addEventListener("pointerdown", e => {
    if (!engine) return;
    const [x, y] = pos(e);
    engine.pointer("down", x, y);
    markTouched();
  }, { passive: true });
  heroEl.addEventListener("pointerup", e => {
    if (!engine) return;
    const [x, y] = pos(e);
    engine.pointer("up", x, y);
  }, { passive: true });
  heroEl.addEventListener("pointerleave", () => {
    if (engine) engine.pointer("leave", 0, 0);
  }, { passive: true });

  // theme swap → reload image
  const themeBtn = document.getElementById("themeToggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", async () => {
      await new Promise(r => setTimeout(r, 50)); // let theme switch first
      try {
        const dark = isDark();
        if (engine) engine.setOptions({
          bg: dark ? [17/255, 17/255, 16/255] : [235/255, 233/255, 229/255],
          isDark: dark,
        });
        const img = await loadImg(IMGS[dark ? "dark" : "light"]);
        if (engine) { engine.setImage(img); relayout(); }
      } catch {}
    });
  }

  // visibility
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) engine?.stop();
    else engine?.wake();
  });

})(); // end hero
