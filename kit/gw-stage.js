/* 观物 kit · 台子（gw-stage.js）
   GW.stage(放在哪, { field, params, data, seed, face, still, sound, auto }) → 台子
     .next() 往前一拍，放动画　.prev() .go(b) 直接跳到某一拍，只画停住的样子　.at(b, t) 画出第 b 拍第 t 毫秒（导出、测试用）
     .play() .pause() .scrub(毫秒) 放、停、拖　半路按下一拍，画法接不上的，台子拿之前那张垫着 260 毫秒化开　.set({参数}) 换参数重排　.params .beats .b　.png() 存一张　.stat() 帧时　.destroy()
   画的时候只有六种笔：dot line rect box ring glyph，一个着色器全画完。字写在上面另一层。所以换画法不用再写着色器。 */
(function (root) {
  'use strict';
  const GW = root.GW, { clamp } = GW, W = GW.W, H = GW.H;

  // ---------- 六种笔 ----------
  // p：形状　k：别的数　c：红绿蓝＋第几种笔。先画的在下面
  const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 q; layout(location=1) in vec4 p; layout(location=2) in vec4 k; layout(location=3) in vec4 c;
uniform float px; uniform vec2 atlas; out vec2 v; out vec2 uv; flat out vec4 P, Q, C;
void main(){
  P=p; Q=k; C=c; uv=vec2(0.); vec2 o; int t=int(c.w+.5);
  if(t==0){ vec2 d=p.zw-p.xy; float L=length(d), m=max(k.x,k.y)+px; vec2 a=L>1e-4?d/L:vec2(1.,0.), n=vec2(-a.y,a.x); o=(q.x<0.?p.xy-a*m:p.zw+a*m)+n*q.y*m; v=o; }
  else if(t==1||t==2){ vec2 h=p.zw*.5, z=h+px; o=p.xy+h+q*z; v=q*z; }
  else if(t==3){ float m=p.z+p.w*.5+px; v=q*m; o=p.xy+v; }
  else { float s=sin(p.w), e=cos(p.w); vec2 a=q*p.z*.5; o=p.xy+vec2(a.x*e-a.y*s,a.x*s+a.y*e); vec2 g=vec2(mod(k.y,atlas.x),floor(k.y/atlas.x)); uv=(g+.5+q*.5*.94)/atlas; v=q; }
  gl_Position=vec4(o.x/960.-1.,1.-o.y/540.,0.,1.);
}`;
  const FS = `#version 300 es
precision highp float;
in vec2 v; in vec2 uv; flat in vec4 P, Q, C; uniform float px; uniform sampler2D T; out vec4 f;
float edge(float d){ return clamp(.5-d/px,0.,1.); }
void main(){
  int t=int(C.w+.5); float a;
  if(t==0){ vec2 d=P.zw-P.xy; float h=clamp(dot(v-P.xy,d)/max(dot(d,d),1e-6),0.,1.), r=mix(Q.x,Q.y,h); a=mix(Q.z,Q.w,h)*edge(length(v-P.xy-d*h)-r); if(r<px*.5) a*=r/(px*.5); }
  else if(t==1){ vec2 h=P.zw*.5, o=.5*vec2(px), w=clamp((min(v+o,h)-max(v-o,-h))/px,0.,1.); a=Q.x*w.x*w.y; }
  else if(t==2){ vec2 h=P.zw*.5, g=abs(v)-h; float d=max(g.x,g.y); a=Q.x*edge(d)*(1.-edge(d+Q.y)); if(Q.z>0.){ bool s=g.x>g.y; float u=s?v.y+h.y:v.x+h.x, l=s?P.w:P.z, n=max(1.,floor((l+Q.w)/(Q.z+Q.w)+.5)), T0=(l+Q.w)/n, m=mod(u,T0), on=T0-Q.w; a*=clamp(min(m,on-m)/px+.5,0.,1.); } }
  else if(t==3){ float d=length(v); a=Q.x*edge(abs(d-P.z)-P.w*.5); if(Q.y<Q.z){ float g=atan(v.x,-v.y)/6.2831853; if(g<0.) g+=1.; float e=px/max(d,1.)/6.2831853; a*=clamp((g-Q.y)/e+.5,0.,1.)*clamp((Q.z-g)/e+.5,0.,1.); } }
  else a=Q.x*texture(T,uv,-.35).r;
  f=vec4(C.rgb*a,a);
}`;
  const CAP = 16384, NF = 12;
  /* 一大片点（几万到几十万个）：排好以后一次交给显卡，每一帧只告诉它现在几毫秒、镜头在哪。
     每个点 12 个数：从 (x0,y0) 到 (x1,y1)　t0 动身、t1 到　浓淡 a0→a1　半径 r0→r1（和坐标同一个单位）　lift 半路抬多高　z 自己留着用（0—1，配 gate） */
  const VC = `#version 300 es
precision highp float;
layout(location=0) in vec2 q; layout(location=1) in vec4 p; layout(location=2) in vec4 k; layout(location=3) in vec4 r;
uniform mat3 H; uniform float ks, t, px, low, al; uniform vec2 gate; uniform vec2 mm; out vec2 v; flat out float A, R;
void main(){
  float u=clamp((t-k.x)/max(k.y-k.x,1e-3),0.,1.), e=u<.5?4.*u*u*u:1.-pow(-2.*u+2.,3.)*.5; vec3 h=H*vec3(mix(p.xy,p.zw,e),1.); vec2 o=h.xy/h.z; float s=ks/h.z; o.y-=r.z*4.*u*(1.-u)*s;
  R=clamp(mix(r.x,r.y,e)*s,mm.x,mm.y); A=al*mix(k.z,k.w,e)*mix(low,1.,gate.y>0.?smoothstep(gate.x-gate.y,gate.x+gate.y,r.w):1.); float m=max(R,px*.5); if(R<px*.5) A*=R*R/(px*px*.25);
  v=q*(m+px*.5); o+=v; R=m; gl_Position=vec4(o.x/960.-1.,1.-o.y/540.,0.,1.); if(h.z<=0.||A<.002) gl_Position=vec4(9.,9.,0.,1.);
}`;
  const FC = `#version 300 es
precision highp float;
in vec2 v; flat in float A, R; uniform float px; uniform vec3 col; uniform int sq; out vec4 f;
void main(){ float d=sq==1?max(abs(v.x),abs(v.y))-R:length(v)-R, a=A*clamp(.5-d/px,0.,1.); f=vec4(col*a,a); }`;
  const FLAT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  function cloudData(n, fill) { const A = new Float32Array(n * NF), p = [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0]; for (let i = 0; i < n; i++) { p[0] = p[1] = p[2] = p[3] = p[4] = p[5] = p[10] = p[11] = 0; p[6] = p[7] = p[8] = p[9] = 1; fill(i, p); A.set(p, i * NF); } return A; }
  function pens(cv) {
    const gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    return gl ? glPens(gl) : flatPens(cv.getContext('2d', { alpha: false }));
  }
  function glPens(gl) {
    const sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error('着色器：' + gl.getShaderInfoLog(h)); return h; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = n => gl.getUniformLocation(pr, n), U = { px: u('px'), atlas: u('atlas'), T: u('T') }, A = new Float32Array(CAP * NF); let n = 0, px = 1, bg = [0, 0, 0];
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, A.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, NF * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    // 字和符号：先在一张小画布上写好，存成一张图，按编号取
    const G = { cols: 16, rows: 16, cell: 96, map: new Map(), cv: null, g: null, tex: gl.createTexture(), dirty: false };
    gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
    function glyph(ch, font) {
      const key = font + '|' + ch; let i = G.map.get(key); if (i != null) return i; if (!G.cv) { G.cv = document.createElement('canvas'); G.cv.width = G.cols * G.cell; G.cv.height = G.rows * G.cell; G.g = G.cv.getContext('2d', { willReadFrequently: true }); }
      i = G.map.size; if (i >= G.cols * G.rows) { console.error('字太多，放不下：' + ch); return 0; } G.map.set(key, i); if (M.need) M.need(GW.font(font, 40), ch); const g = G.g, x = (i % G.cols + .5) * G.cell, y = (Math.floor(i / G.cols) + .5) * G.cell; g.fillStyle = '#fff'; g.font = GW.font(font, G.cell * .8); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(ch); g.fillText(ch, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); G.dirty = true; return i;
    }
    function upload() { gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, G.cv); gl.generateMipmap(gl.TEXTURE_2D); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b)); G.dirty = false; }
    function flush() {
      if (!n) return; if (G.dirty) upload(); gl.useProgram(pr); gl.uniform1f(U.px, px); gl.uniform2f(U.atlas, G.cols, G.rows); gl.uniform1i(U.T, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, A, 0, n * NF); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); M.drawn += n; n = 0;
    }
    const put = (a, b, c, d, e, f, g, h, col, t) => { if (n >= CAP) flush(); let i = n++ * NF; A[i++] = a; A[i++] = b; A[i++] = c; A[i++] = d; A[i++] = e; A[i++] = f; A[i++] = g; A[i++] = h; A[i++] = col[0]; A[i++] = col[1]; A[i++] = col[2]; A[i] = t; };
    // 一大片：自己一个着色器、一块只写一次的显存
    let pc = null, UC = null;
    function cloud(n, fill) {
      if (!pc) { pc = gl.createProgram(); gl.attachShader(pc, sh(gl.VERTEX_SHADER, VC)); gl.attachShader(pc, sh(gl.FRAGMENT_SHADER, FC)); gl.linkProgram(pc); if (!gl.getProgramParameter(pc, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pc)); UC = {}; for (const k of ['H', 'ks', 't', 'px', 'low', 'al', 'gate', 'mm', 'col', 'sq']) UC[k] = gl.getUniformLocation(pc, k); }
      const B = cloudData(n, fill), a = gl.createVertexArray(), b0 = gl.createBuffer(), b1 = gl.createBuffer(); gl.bindVertexArray(a);
      gl.bindBuffer(gl.ARRAY_BUFFER, b0); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, B, gl.STATIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i + 1, 1); } gl.bindVertexArray(null); let at = 0;
      return {
        n, draw(t, c, { H = FLAT, ks = 1, min = 0, max = 1e4, square = false, gate = null, low = 0, a: al = 1, first = 0, count = n - first } = {}) {
          flush(); const g = gate || [0, 0]; gl.useProgram(pc); gl.uniformMatrix3fv(UC.H, false, [H[0], H[3], H[6], H[1], H[4], H[7], H[2], H[5], H[8]]); gl.uniform1f(UC.ks, ks); gl.uniform1f(UC.t, t); gl.uniform1f(UC.px, px); gl.uniform1f(UC.low, low); gl.uniform1f(UC.al, al); gl.uniform2f(UC.gate, g[0], g[1]); gl.uniform2f(UC.mm, min, max); gl.uniform3f(UC.col, c[0], c[1], c[2]); gl.uniform1i(UC.sq, square ? 1 : 0);
          const f = clamp(Math.round(first), 0, n), m = clamp(Math.round(count), 0, n - f); gl.bindVertexArray(a); if (f !== at) { gl.bindBuffer(gl.ARRAY_BUFFER, b1); for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, f * 48 + i * 16); at = f; } if (m) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, m); gl.bindVertexArray(null); M.drawn += m;
        }, free() { gl.deleteBuffer(b0); gl.deleteBuffer(b1); gl.deleteVertexArray(a); },
      };
    }
    const M = {
      gl, drawn: 0, cloud, refont() { if (!G.cv) return; G.map.clear(); G.g.clearRect(0, 0, G.cv.width, G.cv.height); G.dirty = true; },
      begin(k, c) { px = 1 / k; bg = c; n = 0; M.drawn = 0; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.canvas.width, gl.canvas.height); gl.clearColor(c[0], c[1], c[2], 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); },
      dot(x, y, r, a, c) { if (a > .003) put(x, y, x, y, r, r, a, a, c, 0); },
      line(x0, y0, x1, y1, w, a, c, w1 = w, a1 = a) { if (a > .003 || a1 > .003) put(x0, y0, x1, y1, w / 2, w1 / 2, a, a1, c, 0); },
      rect(x, y, w, h, a, c) { if (a > .003) put(x, y, w, h, a, 0, 0, 0, c, 1); },
      box(x, y, w, h, lw, a, c, dash = 0, gap = 0) { if (a > .003) put(x, y, w, h, a, lw, dash, gap, c, 2); },
      ring(x, y, r, lw, a, c, u0 = 0, u1 = 0) { if (a > .003) put(x, y, r, lw, a, u0, u1, 0, c, 3); },          // u0、u1：从正上方顺时针走几圈，不给就是整圈
      glyph(ch, x, y, size, a, c, font = 'serif', rot = 0) { if (a > .003) put(x, y, size * 1.175, rot, a, glyph(ch, font), 0, 0, c, 4); },
      flush, lose() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); },
    };
    return M;
  }
  // 没有 WebGL2 的地方照样能画，只是慢
  function flatPens(g) {
    const col = c => GW.css(c), M = {
      gl: null, g, drawn: 0,
      begin(k, c) { g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.fillStyle = col(c); g.fillRect(0, 0, W, H); M.drawn = 0; },
      dot(x, y, r, a, c) { M.drawn++; g.globalAlpha = a; g.fillStyle = col(c); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); },
      line(x0, y0, x1, y1, w, a, c, w1 = w, a1 = a) { M.drawn++; g.globalAlpha = (a + a1) / 2; g.strokeStyle = col(c); g.lineWidth = (w + w1) / 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); },
      rect(x, y, w, h, a, c) { M.drawn++; g.globalAlpha = a; g.fillStyle = col(c); g.fillRect(x, y, w, h); },
      box(x, y, w, h, lw, a, c, dash = 0, gap = 0) { M.drawn++; g.globalAlpha = a; g.strokeStyle = col(c); g.lineWidth = lw; g.setLineDash(dash ? [dash, gap] : []); g.strokeRect(x + lw / 2, y + lw / 2, w - lw, h - lw); g.setLineDash([]); },
      ring(x, y, r, lw, a, c, u0 = 0, u1 = 0) { M.drawn++; g.globalAlpha = a; g.strokeStyle = col(c); g.lineWidth = lw; g.lineCap = 'butt'; g.beginPath(); if (u0 < u1) g.arc(x, y, r, u0 * 6.28318 - 1.5708, u1 * 6.28318 - 1.5708); else g.arc(x, y, r, 0, 7); g.stroke(); },
      glyph(ch, x, y, size, a, c, font = 'serif', rot = 0) { M.drawn++; g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a; g.fillStyle = col(c); g.font = GW.font(font, size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, 0); g.restore(); },
      flush() { g.globalAlpha = 1; }, lose() { },
      cloud(n, fill) {                                                                      // 慢，但一个不少
        const A = cloudData(n, fill); let pad = null; return { n, free() { }, draw(t, c, { H = FLAT, ks = 1, min = 0, max = 1e4, gate = null, low = 0, a: al = 1, first = 0, count = n - first } = {}) {
          const K = g.canvas.width / W, w = g.canvas.width, h = g.canvas.height; if (!pad || pad.width !== w) { pad = document.createElement('canvas'); pad.width = w; pad.height = h; } const x = pad.getContext('2d'), I = x.createImageData(w, h), D = I.data, rgb = c.map(v => Math.round(v * 255)); let q;
          for (let i = first; i < Math.min(n, first + count); i++) { const j = i * NF, u = clamp((t - A[j + 4]) / Math.max(A[j + 5] - A[j + 4], 1e-3)), e = GW.ease(u), px = A[j] + (A[j + 2] - A[j]) * e, py = A[j + 1] + (A[j + 3] - A[j + 1]) * e, z = H[6] * px + H[7] * py + H[8]; if (z <= 0) continue; const s = ks / z * K, X = (H[0] * px + H[1] * py + H[2]) / z * K, Y = (H[3] * px + H[4] * py + H[5]) / z * K - A[j + 10] * 4 * u * (1 - u) * s; let a = al * (A[j + 6] + (A[j + 7] - A[j + 6]) * e); if (gate && gate[1] > 0) a *= low + (1 - low) * GW.smooth(gate[0] - gate[1], gate[0] + gate[1], A[j + 11]);
            const r = clamp((A[j + 8] + (A[j + 9] - A[j + 8]) * e) * s, min * K, max * K), d = Math.max(1, Math.round(r * 2)); if (r < .5) a *= r * r * 4; const x0 = Math.round(X - d / 2), y0 = Math.round(Y - d / 2); for (let yy = Math.max(0, y0); yy < Math.min(h, y0 + d); yy++) for (let xx = Math.max(0, x0); xx < Math.min(w, x0 + d); xx++) { q = (yy * w + xx) * 4; D[q] = rgb[0]; D[q + 1] = rgb[1]; D[q + 2] = rgb[2]; D[q + 3] += (255 - D[q + 3]) * a; } }
          x.putImageData(I, 0, 0); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(pad, 0, 0); g.restore(); M.drawn += count;
        } };
      },
    };
    return M;
  }

  // ---------- 字 ----------
  const FAM = { serif: '"Noto Serif SC","Songti SC",serif', sans: '"Noto Sans SC","PingFang SC",sans-serif', mono: '"Geist Mono","Noto Sans SC",monospace', latin: '"Instrument Serif","Noto Serif SC",serif' };
  GW.FAM = FAM;
  GW.font = (f, size, w) => { const it = f === 'latin' ? 'italic ' : ''; return `${it}${w || (f === 'serif' ? 500 : 400)} ${size}px ${FAM[f] || FAM.sans}`; };

  // 1、2、5、10、20……里挨着 x 的那一个。up：往大里取，不写就往小里取
  GW.nice = (x, up) => { const p = 10 ** Math.floor(Math.log10(x) + 1e-9); return +((up ? [1, 2, 5, 10].find(m => m * p >= x * (1 - 1e-9)) : [5, 2, 1].find(m => m * p <= x * (1 + 1e-9))) * p).toPrecision(3); };

  // ---------- 台子 ----------
  const RM = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener() { } };
  // 数据里的哪一处，说成学生数得出来的话：['items', 1, 'v'] → items 第 2 项「今年」的 v
  const where = (D, at) => { let s = '', x = D, num = false; at.forEach((q, i) => { x = x == null ? x : x[q]; const n = typeof q === 'number', name = x && typeof x === 'object' && (x.name || x.when); s += n ? `${num ? '的' : ' '}第 ${q + 1} ${i < at.length - 1 ? '项' : '个'}${typeof name === 'string' ? `「${name}」` : ''}` : (i ? (num ? '的 ' : ' 的 ') : '') + q; num = n; }); return num ? s : s + ' '; };
  // 数组里空着一格，多半是多写了一个逗号
  const holes = (D, x = D, at = []) => { if (at.length > 5 || !x || typeof x !== 'object' || ArrayBuffer.isView(x)) return; const go = i => { const v = x[i]; if (v && typeof v === 'object') holes(D, v, [...at, i]); }; if (Array.isArray(x)) for (let i = 0; i < x.length; i++) { if (!(i in x)) throw new Error(`data 里 ${where(D, [...at, i])}是空的，多半是多写了一个逗号`); go(i); } else for (const k in x) go(k); };
  // 数加了引号的，去掉引号当数用。画法在 nums 里写哪几处是数，'items.*.v' 就是每一项的 v。带了逗号、单位的，说清是哪一处。交进来的那一份不动
  const TIMES = { 十: 10, 百: 100, 千: 1e3, 万: 1e4, 十万: 1e5, 百万: 1e6, 千万: 1e7, 亿: 1e8, 十亿: 1e9, 百亿: 1e10, 千亿: 1e11, 万亿: 1e12 };
  // 一个字里写的是多少。n：本来就是数。bad：开头是数，后面跟着别的。as：认得准该写成多少，逗号隔三位、隔四位都认
  // 3千米、5千克的千不是一千，86.2 k、10²、300多说不准是多少，不猜。日期和一个词，先听画法自己怎么说
  const read = raw => {
    const s = raw.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).trim().replace(/^−/, '-'); if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return { n: +s };
    if (!/^[-+]?\.?\d/.test(s) || /^\d{4}\s*([-\/年]\s*\d{1,2}|\.\d{1,2}\.\d)/.test(s)) return {};
    const u = /^([-+]?(?:\d{1,3}(?:[,\s]\d{3})+(?!\d)|\d{1,4}(?:,\d{4})+(?!\d)|\d*)(?:\.\d+)?)\s*([十百千万亿]*)\s*(.*)$/s.exec(s), k = u[2] ? TIMES[u[2]] : 1;
    const sure = k && !/^[a-z,.]|[\d¹²³⁰⁴-⁹¼-¾零一二三四五六七八九十百千万亿兆两半多余几来]/i.test(u[3]) && !(u[2] && /^[克米瓦卡赫帕焦伏分]/.test(u[3])); return { bad: true, as: sure ? +(u[1].replace(/[,\s]/g, '') * k).toPrecision(12) : null };
  };
  const plain = (D, path, vague) => {
    const p = path.split('.').map(k => /^\d+$/.test(k) ? +k : k), at = [];
    const one = raw => { const r = read(raw); if ('n' in r) return r.n; const say = `data 里 ${where(D, at)}写成了 '${raw}'。这里要的是数，${r.as == null ? '' : `写成 ${r.as}，`}不带引号、逗号和单位`; if (r.bad) throw new Error(say); if (raw.trim()) vague(say); return raw; };
    const walk = (x, i) => {
      if (!x || typeof x !== 'object' || ArrayBuffer.isView(x)) return x; let out = x;
      const go = q => { const v = x[q]; at[i] = q; at.length = i + 1; const w = i < p.length - 1 ? walk(v, i + 1) : typeof v === 'string' ? one(v) : v; if (w !== v && (w === w || v === v)) { if (out === x) out = Array.isArray(x) ? x.slice() : { ...x }; out[q] = w; } };
      if (p[i] !== '*') go(p[i]); else if (Array.isArray(x)) for (let q = 0; q < x.length; q++) go(q); return out;
    };
    return walk(D, 0);
  };
  // 画不出来，原因写在放画的地方。不给话，就是收掉
  const oops = GW.oops = (host, s) => { for (const e of [...host.children]) if (e.localName === 'gw-oops') e.remove(); if (!s) return; const e = document.createElement('gw-oops'), c = GW.FACE.paper; e.style.cssText = `all:initial;position:absolute;left:0;right:0;bottom:0;z-index:8;padding:12px 16px;font:400 16px/1.7 "Noto Sans SC",sans-serif;color:${c.fg};background:${c.bg}`; e.textContent = '画不出来。' + s; host.appendChild(e); };
  GW.stage = function (host, o = {}) {
    if (typeof host === 'string') { const s = host; host = document.querySelector(s); if (!host) throw new Error(`网页里没有 ${s}。放画的那个 div 要写在这一段 script 前面`); }
    host.classList.add('gw-stage'); if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.style.aspectRatio = host.style.aspectRatio || '16 / 9'; host.style.overflow = 'hidden'; oops(host);
    const F = GW.fields[o.field]; if (!F) { const L = Object.keys(GW.fields), s = `没有载进来这种画法：${o.field}。${L.length ? `载进来的是 ${L.join('、')}。field 写的，要和 script 里 kit/fields/ 后面的文件名一样` : 'script 里要有一行 kit/fields/名.js，放在这一段前面'}`; oops(host, s); throw new Error(s); }
    // 参数的名字对不上，写的不是数，都先说清楚，不往下画
    const known = p => { const has = Object.keys(F.params), no = Object.keys(p || {}).filter(k => !has.includes(k)), odd = has.find(k => p && k in p && (p[k] === '' || p[k] === null || !Number.isFinite(+p[k]))), s = no.length ? `${F.zh}（${o.field}）的 params 里没有 ${no.join('、')}，只有 ${has.join('、')}。刚换了画法的，先写成 params: {}` : odd ? `${F.zh}（${o.field}）的 params 里，${odd} 要写成数` : ''; if (s) { oops(host, s); throw new Error(s); } return Object.fromEntries(Object.entries(p || {}).map(([k, v]) => [k, +v])); }, P0 = known(o.params);
    const mk = () => { const c = document.createElement('canvas'); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; c.setAttribute('aria-hidden', 'true'); host.appendChild(c); return c; };
    let cv = mk(), M = pens(cv); const top = mk(), g = top.getContext('2d'); host.setAttribute('role', 'img');
    const watch = () => cv.addEventListener('webglcontextlost', () => { if (dead) return; const old = cv; cv = mk(); host.insertBefore(cv, old); old.remove(); cv.width = old.width; cv.height = old.height; M = flatPens(cv.getContext('2d', { alpha: false })); S.M = M; rebuild(); if (!raf) again(); });      // 浏览器最多给十六块显卡画布，再多就把最早的收走：换成普通画布接着画
    const T = { host, field: o.field, def: F, b: 0, t: 0, params: { ...GW.defaults(o.field), ...P0 }, seed: o.seed == null ? 7 : o.seed, face: o.face || F.face || 'black', still: !!o.still, playing: false, words: [], onbeat: o.onbeat || null, ondone: o.ondone || null }; T.first = { ...T.params };          // first：打开的时候是哪几个数
    const has = new Map(); let late = 0, faces0 = document.fonts ? document.fonts.size : 0;                                                      // 用到的字。网页字体是按字分块下载的，缺哪个要哪个，到齐了重画一遍
    let dear = 0; const fresh = () => { if (late) return; late = setTimeout(() => { late = 0; if (dead) return; const a = performance.now(); if (M.refont) M.refont(); rebuild(); if (!raf) again(); dear = performance.now() - a; }, Math.max(40, Math.min(1500, dear * 8))); };      // 重排一次要一两百毫秒的画法，隔开一点再排，免得第一拍一顿一顿
    // 光等 load 说「到了」会漏：iPhone 的 Safari 把字体的样式表装两遍，中间要过的字就等不来了，第一拍停在替代的字上。所以有新的字要用，就接着数，装好的字体多了一块就重排一遍，一分钟没有动静才停。等久一点，是因为网慢的时候一块字能晚十几秒，Safari 又不说「正在取」
    let eye = 0, till = 0, got = ''; const tally = () => { let n = 0; document.fonts.forEach(f => { if (f.status === 'loaded') n++; else if (f.status === 'loading') till = performance.now() + 6e4; }); return n + '/' + document.fonts.size; };
    const heed = () => { till = performance.now() + 6e4; if (eye) return; got = tally(); eye = setInterval(() => { const s = tally(); if (s !== got) { got = s; till = performance.now() + 6e4; fresh(); } if (dead || performance.now() > till) { clearInterval(eye); eye = 0; } }, 150); };
    const need = (font, s) => { const D = document.fonts; if (!D || !D.check) return; if (D.size !== faces0) { faces0 = D.size; has.clear(); } const k = font.replace(/[\d.]+px/, ''); let q = has.get(k); if (!q) has.set(k, q = new Set()); for (const ch of s) { if (q.has(ch)) continue; q.add(ch); heed(); let ok = true; try { ok = D.check(font, ch); } catch { } if (!ok) D.load(font, ch).then(fresh, () => { }); } }; M.need = need; watch();
    const clouds = []; let K = 1, wide = W, scene = null, raf = 0, t0 = 0, from = null, data = o.data || null, seen = true, dead = false, js = [], gaps = [], lastRaf = 0, odd = '', neat = null, vague = '';          // odd：屏上写出 undefined 的那一行，数据里自己写着这几个字的不算。neat：去掉了引号的那一份数据。vague：有一处该是数，写的是一个词，画法自己没有说，就由台子说

    // 画法里用得到的东西都在 S 里
    const S = T.S = {
      GW, M, g, W, H, get k() { return K; }, get face() { return T.face; }, get c() { return S._c; }, rng: GW.rng(T.seed), words: T.words, froms: [],                    // froms[b]＝第 b 拍按下去那一刻，上一拍停在第几毫秒（frame 的 from 就是 froms[b]，要更早的自己查）
      // 写一行字：f 哪种字体，w 字重，al 对齐，a 浓淡，c 颜色，halo 周围垫一圈底色
      text(s, x, y, size, { f = 'sans', w = 0, al = 'left', a = 1, c = null, halo = 0, ls = 0, max = 0 } = {}) {
        if (a <= .003 || s == null || s === '' || size * wide / W < (o.least || 0)) return 0; s = String(s); if (data && !odd && /undefined|NaN/.test(s)) odd = s; g.font = GW.font(f, size, w); need(g.font, s); if ('letterSpacing' in g) g.letterSpacing = ls ? ls + 'px' : '0px'; let m = g.measureText(s).width; if (max && m > max) { size *= max / m; g.font = GW.font(f, size, w); m = max; }
        g.globalAlpha = clamp(a); g.textAlign = al === 'mid' ? 'center' : al; g.textBaseline = 'alphabetic'; if (halo) { g.lineJoin = 'round'; g.lineWidth = halo * 2; g.strokeStyle = GW.css(S._c.bg); g.strokeText(s, x, y); } g.fillStyle = GW.css(c || S._c.fg); g.fillText(s, x, y); g.globalAlpha = 1;
        const x0 = al === 'right' ? x - m : al === 'mid' || al === 'center' ? x - m / 2 : x; T.words.push({ s, x: x0, y: y - size * .86, w: m, h: size * 1.08, size, a, at: [x, y], o: { f, w, al, c, halo, ls, max } }); return m;
      },
      width(s, size, { f = 'sans', w = 0 } = {}) { g.font = GW.font(f, size, w); return g.measureText(String(s)).width; },      // 只量多宽，不写
      // 出处：22 号，一行，左下角（黑底上想放右下就给 right）
      source(s, a = 1, right = false) { return s ? S.text(s, right ? GW.SAFE.right : GW.SAFE.left, GW.SAFE.base, GW.TYPE.source, { a, al: right ? 'right' : 'left', c: S._c.sub }) : 0; },
      // 「数＋单位」：细宋体的大数，右边（或下面）跟一个黑体小字
      num(v, unit, x, y, size, { al = 'left', a = 1, c = null, unitSize = 0, below = false, w = 300, pre = '', halo = 0 } = {}) {
        const us = unitSize || (size >= 180 ? 64 : size >= 90 ? 40 : 28), gap = size * .14; g.font = GW.font('serif', size, w); const nw = g.measureText(v).width; g.font = GW.font('sans', us); const uw = unit ? g.measureText(unit).width : 0, pw = pre ? g.measureText(pre).width + gap * .6 : 0, tot = pw + nw + (below || !unit ? 0 : gap + uw), x0 = al === 'right' ? x - tot : al === 'mid' ? x - tot / 2 : x;
        if (pre) S.text(pre, x0, y, us, { a, halo, c: S._c.sub }); S.text(v, x0 + pw, y, size, { f: 'serif', w, a, halo, c }); if (unit) below ? S.text(unit, al === 'right' ? x : al === 'mid' ? x : x0, y + us * 1.5, us, { a, halo, c: S._c.sub, al: al === 'mid' ? 'mid' : al }) : S.text(unit, x0 + pw + nw + gap, y, us, { a, halo, c: S._c.sub }); return tot;
      },
      // 一大片点：S.cloud(个数, (i, p) => { p[0…11] = … }) → { draw(毫秒, 颜色, { H, ks, min, max, square, gate, low, a 整片多浓, first 从第几个起, count 画几个 }), n }。写在 build 里，画在 frame 里
      cloud(n, fill) { const c = M.cloud(n, fill); clouds.push(c); return c; },
      col: {},
    };
    function faces() { const c = GW.FACE[T.face]; if (!c) throw new Error(`face 只有 'black' 和 'paper' 两种，这里写的是 '${T.face}'`); S._c = c; for (const k in c) S.col[k] = GW.rgb(c[k]); }
    // 画法自己报的错，话已经说清楚了。浏览器报的是一句英文，前面加一句从哪里查起
    function build() { try { make(); oops(host); } catch (e) { if (data && e.constructor !== Error) e = new Error(`${F.zh}（${o.field}）的 data 多半少了一样，或者写错了地方。对着 kit/fields/${o.field}.md 里「数据怎么给」查一遍。浏览器报的是 ${e.message}`, { cause: e }); oops(host, e.message); throw e; } }
    function rebuild() { try { build(); } catch { } }                                     // 字体到了、显卡画布被收走，自己重排的。参数正拨过了头的，话还写在画上，不往外抛
    function make() { clouds.splice(0).forEach(c => c.free()); faces(); S.seed = T.seed; S.rng = GW.rng(T.seed); if (data && !neat) { holes(data); let d = data; vague = ''; for (const p of F.nums || []) d = plain(d, p, s => { vague = vague || s; }); neat = d; } const D = data ? neat : F.sample ? F.sample(T.params, GW, GW.rng(T.seed)) : null; T.data = D; odd = ''; let now; try { now = F.build(S, T.params, D); } catch (e) { throw vague && e.constructor !== Error ? new Error(vague) : e; } if (vague) throw new Error(vague); scene = now; T.beats = scene.beats; last.b = -1; if (T.b >= T.beats.length) T.b = T.beats.length - 1; }
    function size() { const r = host.getBoundingClientRect(); wide = r.width || 960; const k = clamp((r.width || 960) / W * (root.devicePixelRatio || 1), .25, 2); if (o.k) K = o.k; else if (Math.abs(k - K) > .001 || cv.width !== Math.round(W * K)) K = k; else return false; for (const c of [cv, top]) { c.width = Math.round(W * K); c.height = Math.round(H * K); } return true; }
    // 按得早了，画法自己接不上的（第 0 毫秒和按下去之前那一张对不上），拿之前那一张垫着，260 毫秒化开
    const MELT = 260; let hold = null; const freeze = () => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.drawImage(top, 0, 0); return c; };
    const far = (a, b) => { const [p, q] = [a, b].map(c => { const s = document.createElement('canvas'); s.width = 96; s.height = 54; const x = s.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, 96, 54); return x.getImageData(0, 0, 96, 54).data; }); let s = 0, m = 0; for (let i = 0; i < p.length; i += 4) { const d = Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); s += d; if (d > m) m = d; } return s / p.length * 4 / 3 > .8 || m > 150; };
    const FADE = 340; let last = { b: -1, t: 0, w: [] };                                   // 上一拍屏上的字，这一拍不要的，用 340 毫秒淡掉（一按就没会闪）
    const paint = (b, t, fr) => { T.words.length = 0; g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, W, H); M.begin(K, S.col.bg); scene.frame(b, t, fr); };
    let lent = null; const again = () => lent ? T.borrow(...lent) : draw(T.b, T.t, from);                                    // 借出去画别的时候大小变了、字到了，重画的是借的那一张
    function draw(b, t, fr) { lent = null;
      const a = performance.now(); if (fr == null) fr = b ? T.beats[b - 1].ms : 0; let old = null; if (hold && t >= MELT) hold = null;
      if (b && t < FADE && !hold && !T.clean.has(b)) { if (last.b !== b - 1 || last.t !== fr) { paint(b - 1, fr, b > 1 ? T.beats[b - 2].ms : 0); last = { b: b - 1, t: fr, w: T.words.slice() }; } old = last.w; }
      paint(b, t, fr); if (old) { const now = T.words.slice(), u = 1 - GW.smooth(0, FADE, t); for (const w of old) if (!now.some(v => (v.s === w.s && Math.abs(v.y - w.y) < 3 && Math.abs(v.x - w.x) < 3) || (v.size === w.size && v.o.f === w.o.f && Math.abs(v.at[1] - w.at[1]) < 3 && (v.s === w.s ? Math.abs(v.at[0] - w.at[0]) < 160 : Math.abs(v.at[0] - w.at[0]) < 3)))) S.text(w.s, w.at[0], w.at[1], w.size, { ...w.o, a: w.a * u }); }
      else last = { b, t, w: T.words.slice() };
      M.flush(); if (hold) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1 - GW.smooth(0, MELT, t); g.drawImage(hold, 0, 0); g.globalAlpha = 1; } T.t = t; if (odd && odd !== '1') { let own = false; try { own = /undefined|NaN/.test(JSON.stringify(data)); } catch { } if (!own) oops(host, `有一行字写成了「${odd.slice(0, 24)}」，多半是 data 里少写了一样，或者有个数没写对。对着 kit/fields/${o.field}.md 里「数据怎么给」查一遍`); odd = '1'; } js.push(performance.now() - a); if (js.length > 900) js.shift();
    }
    const label = () => host.setAttribute('aria-label', `${F.zh}：${F.says}（第 ${T.b + 1} 拍，${T.beats[T.b].zh || ''}）`);
    const quiet = () => T.still || RM.matches;

    function rest() { stop(); draw(T.b, T.beats[T.b].ms, from); }
    let halt = 0; function stop() { cancelAnimationFrame(raf); raf = 0; T.playing = false; halt = 0; }           // halt：参数拨过了头、画停住的那一刻，是在放（2）还是在循环（1）。拨回来，从那一刻接着放
    function tick(now) {
      if (dead) return; if (lastRaf) { gaps.push(now - lastRaf); if (gaps.length > 900) gaps.shift(); } lastRaf = now; const B = T.beats[T.b], t = now - t0;
      if (t < B.ms) { draw(T.b, Math.max(0, t), from); raf = requestAnimationFrame(tick); return; }
      if (T.playing) { T.playing = false; if (T.ondone) T.ondone(T); }
      if (B.loop && seen && !quiet()) { draw(T.b, t, from); raf = requestAnimationFrame(tick); } else { draw(T.b, B.ms, from); raf = 0; }
    }
    function start(fr, at = 0) { stop(); from = fr; lastRaf = 0; t0 = performance.now() - at; T.playing = true; raf = requestAnimationFrame(tick); if (GW.snd && T.sound) { GW.sounding = true; GW.snd.wake(); GW.snd.turn(T.field, T.b, true); if (scene.cues) GW.snd.cues((scene.cues(T.b, from) || []).filter(c => c[0] >= at), t0); const d = scene.bed && scene.bed(T.b); GW.snd.bed(d && d[0], d && d[1]); } }
    const told = () => { label(); if (T.onbeat) T.onbeat(T.b, T); };

    T.sound = !!o.sound; Object.defineProperty(T, 'given', { get: () => data });
    T.next = () => { if (T.b + 1 >= T.beats.length) return false; const fr = T.t, was = quiet() || fr === T.beats[T.b].ms ? null : freeze(); hold = null; T.b++; S.froms[T.b] = fr; if (was) { draw(T.b, 0, fr); if (far(was, freeze())) hold = was; } told(); if (quiet()) { from = null; rest(); } else start(fr); return true; };
    T.prev = () => { if (!T.b) return false; T.go(T.b - 1); return true; };
    T.go = b => { if (GW.snd && T.sound) { GW.snd.turn(T.field, b, false); GW.snd.bed(null); } T.b = clamp(b, 0, T.beats.length - 1); from = null; hold = null; S.froms.length = 0; told(); rest(); if (T.beats[T.b].loop && !quiet()) { t0 = performance.now() - T.beats[T.b].ms; lastRaf = 0; raf = requestAnimationFrame(tick); } };
    T.replay = () => { if (quiet()) return rest(); start(from); };
    T.scrub = t => { stop(); draw(T.b, clamp(t, 0, T.beats[T.b].ms), from); };                    // 拖着看这一拍的任意一刻
    T.play = () => { if (quiet()) return rest(); const B = T.beats[T.b], t = T.t >= B.ms ? 0 : T.t; start(from, t); };
    T.pause = () => { stop(); if (GW.snd && T.sound) { GW.snd.turn(T.field, T.b, false); GW.snd.bed(null); } };
    T.cues = b => scene.cues ? scene.cues(b) || [] : [];
    T.clean = new Set();                                                                        // 这几拍不从自己的上一拍接过来（gw-show 跳着放、或者从半路进来），上一拍的字就不淡出了
    T.at = (b, t, fr) => { stop(); hold = null; S.froms.length = 0; if (fr != null) S.froms[b] = fr; T.b = b; from = fr == null ? null : fr; draw(b, t == null ? T.beats[b].ms : t, from); return T; };
    T.set = p => { Object.assign(T.params, known(p)); const on = halt || (T.playing ? 2 : raf ? 1 : 0), t = T.t; stop(); halt = on; build(); halt = 0; draw(T.b, Math.min(t, T.beats[T.b].ms), null); if (on) { T.playing = on > 1; t0 = performance.now() - T.t; raf = requestAnimationFrame(tick); } return T; };
    T.load = (d, p) => { Object.assign(T.params, known(p)); data = d; neat = null; vague = ''; if (p) T.first = { ...T.params }; stop(); build(); T.go(0); return T; };
    T.turnFace = f => { T.face = f; build(); draw(T.b, T.t, from); };
    T.png = (type = 'image/png', q) => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.drawImage(top, 0, 0); return c.toDataURL(type, q); };
    T.stat = () => { const f = a => a.length ? { mean: +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2), max: +Math.max(...a).toFixed(2), n: a.length } : null; const r = { js: f(js), raf: f(gaps), drawn: M.drawn }; js = []; gaps = []; return r; };
    T.redraw = () => draw(T.b, T.t, from);
    // 抄下某一刻屏上的每一笔和每一行字：接下一种画法时，从它停下的地方起步，位置不用重算。一大片点（cloud）和直接画在字那一层上的不抄，只记有没有（many）
    T.marks = (b = T.b, t = T.t, fr = b === T.b ? from : null, back = true) => { const L = [], keep = {}; let was = null, had = null; const own = c => { if (c === was && had && c[0] === had[0] && c[1] === had[1] && c[2] === had[2]) return had; was = c; return had = [c[0], c[1], c[2]]; };        // 颜色抄的是值：有的画法一个数组反复改着用
      for (const k of ['dot', 'line', 'rect', 'box', 'ring', 'glyph']) { keep[k] = M[k]; M[k] = (...a) => { for (let i = 4; i < a.length; i++) if (typeof a[i] === 'object' && a[i]) a[i] = own(a[i]); L.push([k, ...a]); }; } let many = 0; const cs = clouds.map(c => { const d = c.draw; c.draw = () => { many += c.n; }; return () => { c.draw = d; }; }); T.words.length = 0; const two = ['drawImage', 'fill', 'stroke', 'fillRect', 'putImageData', 'fillText']; let own2 = 0; const say = S.text; S.text = (...a) => { own2++; try { return say.apply(S, a); } finally { own2--; } }; for (const k of two) g[k] = (...a) => { if (!own2) many++; return CanvasRenderingContext2D.prototype[k].apply(g, a); }; try { scene.frame(b, t, fr == null ? (b ? T.beats[b - 1].ms : 0) : fr); } finally { Object.assign(M, keep); cs.forEach(f => f()); for (const k of two) delete g[k]; S.text = say; } const words = T.words.map(w => ({ ...w, o: { ...w.o } })); if (back) T.redraw(); return { pens: L, words, many }; };
    // 借这块台子画别的（接两种画法时用）：fn(S) 里照常用那几支笔和 S.text　snap：屏上现在这一张
    T.borrow = (fn, bg) => { stop(); hold = null; last.b = -1; lent = [fn, bg]; T.words.length = 0; g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, W, H); M.begin(K, bg || S.col.bg); fn(S); M.flush(); }; T.snap = freeze; Object.defineProperty(T, 'busy', { get: () => !!raf });
    T.destroy = () => { if (GW.snd && T.sound) { GW.snd.turn(T.field, T.b, false); GW.snd.bed(null); } dead = true; stop(); ro.disconnect(); if (io) io.disconnect(); M.lose(); cv.remove(); top.remove(); };

    const ro = new ResizeObserver(() => { if (size() && scene && !raf) again(); }); ro.observe(host);
    let io = null; if (root.IntersectionObserver) { io = new IntersectionObserver(L => { const v = L[L.length - 1].isIntersecting; if (v === seen) return; seen = v; if (seen && !raf && !quiet() && scene && T.beats[T.b].loop && T.t >= T.beats[T.b].ms) { t0 = performance.now() - T.t; lastRaf = 0; raf = requestAnimationFrame(tick); } }); io.observe(host); }
    RM.addEventListener('change', () => { if (quiet()) rest(); });
    size(); try { build(); } catch (e) { T.destroy(); throw e; } label(); draw(0, quiet() || !o.auto ? T.beats[0].ms : 0, null);
    if (document.fonts && document.readyState !== 'complete') addEventListener('load', () => { if (dead || document.fonts.size === faces0) return; if (M.refont) M.refont(); rebuild(); if (!raf) again(); }, { once: true });      // 字体的样式表来得比画面晚：来了再排一遍
    if (document.fonts && document.fonts.ready) Promise.all([300, 500].map(w => document.fonts.load(`${w} 40px "Noto Serif SC"`, '观物 0123')).concat(document.fonts.load('400 40px "Noto Sans SC"', '观物'), document.fonts.load('400 40px "Geist Mono"', '0123'))).catch(() => { }).then(() => { if (!dead) { if (M.refont) M.refont(); rebuild(); if (!raf) again(); } });
    if (o.auto && !quiet()) start(null); else if (T.beats[0].loop && !quiet()) { t0 = performance.now() - T.beats[0].ms; raf = requestAnimationFrame(tick); }
    return T;
  };
})(typeof window !== 'undefined' ? window : globalThis);
