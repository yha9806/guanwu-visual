/* 观物 kit · 一场（gw-show.js）：一页连着放几种画法，上一种的东西变成下一种的东西
   GW.show('#s', [
     { field: 'pullback', data: 甲 },                              // 每一样写法和 GW.stage 一样：field data params face seed
     { field: 'drawer', data: 乙, face: 'paper' },                  // 底色不一样也接得上
     { field: 'pullback', data: 甲, face: 'paper', beats: [0] },     // beats：只用哪几拍，不写就是全部
   ], { sound: true })
   两种画法怎么接，看下一种的 seam。不写就自己挑：
     all　 全部搬过去：上一种的每一个，飞到下一种里自己的位置。两边个数一样（同一批东西）才会自己挑它。个数不一样你也要用，会几个并成一个、一个分成几个
     one　 只带红的那一个走：镜头推到它跟前，别的出了画，它成了下一种的第一个。多半是这一种
     melt　化开：上一种没有红的，或者点太多抄不下来
     cut　 直接换
   land:'end'　全部搬过去的时候，直接搬到下一种第一拍放完的位置，那一拍自己的动画就不放了
   换底也跟着走：新的底从红的那一个身上往外长开，长到谁，谁就换颜色。
   键：→ 空格 PageDown 下一拍　← PageUp 上一拍　1—9 跳到第几种　R 重放　F 全屏　M 静音　- = 音量。点一下也是下一拍
   地址 #b=2.1 是第 3 种的第 2 拍（都从 0 数），刷新还在原处。
   后面几种放到跟前才开。哪一种画不出来，原因写在画上。要写在别处，给 onfail：GW.show('#s', [...], { onfail: 话 => … })
   返回 { next, prev, go(第几种, 第几拍), at(第几种, 第几拍, 毫秒), length(第几种, 第几拍), i, j, stage, last }。last 是不是放到底了。at 的 0 毫秒是按下去那一刻，接缝也算在里面，录视频用它 */
(function (root) {
  'use strict';
  const GW = root.GW, { clamp, lerp, seg, smooth, ease, few, run, mix, zoom, view } = GW, W = GW.W, H = GW.H;
  const seenIn = m => m.x > -20 && m.x < W + 20 && m.y > -20 && m.y < H + 20, isHot = c => c[0] - c[1] > .28 && c[0] - c[2] > .35, solid = m => m.k === 'rect' || (m.k === 'seg' && m.x0 === m.x1 && m.y0 === m.y1);

  // 一笔 → 一样东西：什么形状、正中在哪、多大
  const MARK = {
    dot: (x, y, r, a, c) => ({ k: 'seg', x0: x, y0: y, x1: x, y1: y, lw: r * 2, lw1: r * 2, a, a1: a, c, x, y, s: r * 2 }),
    line: (x0, y0, x1, y1, w, a, c, w1 = w, a1 = a) => ({ k: 'seg', x0, y0, x1, y1, lw: w, lw1: w1, a, a1, c, x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: Math.max(w, w1, Math.hypot(x1 - x0, y1 - y0)) }),
    rect: (x, y, w, h, a, c) => ({ k: 'rect', x: x + w / 2, y: y + h / 2, w, h, a, c, s: Math.max(w, h) }),
    box: (x, y, w, h, lw, a, c, dash = 0, gap = 0) => ({ k: 'box', x: x + w / 2, y: y + h / 2, w, h, lw, dash, gap, a, c, s: Math.max(w, h) }),
    ring: (x, y, r, lw, a, c, u0 = 0, u1 = 0) => ({ k: 'ring', x, y, lw, u0, u1, a, c, s: r * 2 }),
    glyph: (ch, x, y, size, a, c, font, rot = 0) => ({ k: 'glyph', ch, font, rot, x, y, a, c, s: size }),
  };
  // 照镜头 V 画一样东西
  const SAME = { k: 1, X: x => x, Y: y => y }, around = (m, x, y, k) => ({ k, X: q => x + (q - m.x) * k, Y: q => y + (q - m.y) * k });
  function put(M, m, V, a, c) {
    if (a <= .003) return; const k = V.k;
    if (m.k === 'seg') { if (m.x0 === m.x1 && m.y0 === m.y1) M.dot(V.X(m.x0), V.Y(m.y0), m.lw / 2 * k, m.a * a, c); else M.line(V.X(m.x0), V.Y(m.y0), V.X(m.x1), V.Y(m.y1), m.lw * k, m.a * a, c, m.lw1 * k, m.a1 * a); }
    else if (m.k === 'rect') M.rect(V.X(m.x - m.w / 2), V.Y(m.y - m.h / 2), m.w * k, m.h * k, m.a * a, c);
    else if (m.k === 'box') M.box(V.X(m.x - m.w / 2), V.Y(m.y - m.h / 2), m.w * k, m.h * k, m.lw * k, m.a * a, c, m.dash * k, m.gap * k);
    else if (m.k === 'ring') M.ring(V.X(m.x), V.Y(m.y), m.s / 2 * k, m.lw * k, m.a * a, c, m.u0, m.u1);
    else M.glyph(m.ch, V.X(m.x), V.Y(m.y), m.s * k, m.a * a, c, m.font, m.rot);
  }
  // 从 p 变成 q，走到几分 u：点和线直接拉过去，方的对方的，别的边走边换
  function morph(M, p, q, u, a, c) {
    if (a <= .003) return; const L = (m, n) => m + (n - m) * u;
    if (p.k === 'seg' && q.k === 'seg') { const x0 = L(p.x0, q.x0), y0 = L(p.y0, q.y0), x1 = L(p.x1, q.x1), y1 = L(p.y1, q.y1); if (Math.abs(x1 - x0) + Math.abs(y1 - y0) < .02) M.dot(x0, y0, L(p.lw, q.lw) / 2, L(p.a, q.a) * a, c); else M.line(x0, y0, x1, y1, L(p.lw, q.lw), L(p.a, q.a) * a, c, L(p.lw1, q.lw1), L(p.a1, q.a1) * a); return; }
    if (p.k === 'rect' && q.k === 'rect') { const w = L(p.w, q.w), h = L(p.h, q.h); M.rect(L(p.x, q.x) - w / 2, L(p.y, q.y) - h / 2, w, h, L(p.a, q.a) * a, c); return; }
    const v = smooth(.3, .7, u), s = Math.exp(L(Math.log(Math.max(.1, p.s)), Math.log(Math.max(.1, q.s)))), x = L(p.x, q.x), y = L(p.y, q.y); if (v < 1) put(M, p, around(p, x, y, s / p.s), (1 - v) * a, c); if (v > 0) put(M, q, around(q, x, y, s / q.s), v * a, c);
  }

  const rule = m => m.k === 'rect' && Math.min(m.w, m.h) < 3 && Math.max(m.w, m.h) > 4 * Math.min(m.w, m.h);      // 用方块画的细线、格线：是线，不是东西
  // 一帧抄下来以后分三堆：红的那一样（可能是一条折线，挨着的都算）、一大群一样的、零碎的
  function sort(r) {
    const L = []; for (const q of r.pens) { const m = MARK[q[0]](q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], q[9]); if (m.a > .02 || m.a1 > .02) L.push(m); }
    const n = {}, hot = [], cold = []; for (const m of L) { if (isHot(m.c)) hot.push(m); else { cold.push(m); if (!rule(m)) n[m.k] = (n[m.k] || 0) + 1; } }
    const big = Math.max(6, .35 * Math.max(0, ...Object.values(n))), main = [], rest = [], mid = {}; for (const k in n) { const z = cold.filter(m => m.k === k && !rule(m)).map(m => m.s).sort((a, b) => a - b), q = z[z.length >> 1], w = z.filter(s => Math.abs(s - q) <= .3 * q).length; mid[k] = w >= .75 * z.length && w < z.length ? q : 0; }      // 八成一样大的，剩下那几个多半是框、是刻度，不算
    for (const m of cold) (n[m.k] >= big && m.s < 900 && !rule(m) && !(mid[m.k] && Math.abs(m.s - mid[m.k]) > .3 * mid[m.k]) ? main : rest).push(m);
    let red = null; const H0 = hot.filter(m => m.a > .4); if (H0.length) {
      const lead = H0.reduce((b, m) => { const w = m.a * (m.k === 'seg' && !solid(m) ? m.lw : m.s); return w > b[1] ? [m, w] : b; }, [null, -1])[0], half = m => m.k === 'rect' || m.k === 'box' ? [m.w / 2, m.h / 2] : m.k === 'seg' && !solid(m) ? [Math.abs(m.x1 - m.x0) / 2 + m.lw / 2, Math.abs(m.y1 - m.y0) / 2 + m.lw / 2] : [m.s / 2, m.s / 2];
      let [hw, hh] = half(lead), B = [lead.x - hw, lead.y - hh, lead.x + hw, lead.y + hh], set = [lead], left = H0.filter(m => m !== lead);
      for (let go = true, k = 0; go && k < 200; k++) { go = false; left = left.filter(m => { const [a, b] = half(m); if (m.x + a < B[0] - 6 || m.x - a > B[2] + 6 || m.y + b < B[1] - 6 || m.y - b > B[3] + 6) return true; B = [Math.min(B[0], m.x - a), Math.min(B[1], m.y - b), Math.max(B[2], m.x + a), Math.max(B[3], m.y + b)]; set.push(m); go = true; return false; }); }
      const S = new Set(set); red = { set: hot.filter(m => S.has(m)), x: (B[0] + B[2]) / 2, y: (B[1] + B[3]) / 2, s: Math.max(1, B[2] - B[0], B[3] - B[1]) };
      for (const m of hot) if (!S.has(m)) rest.push(m);
    } else rest.push(...hot);
    return { red, main, rest, cold, on: main.reduce((n, m) => n + seenIn(m), 0), words: r.words, many: r.many };
  }

  GW.show = function (host, list, o = {}) {
    if (typeof host === 'string') host = document.querySelector(host); if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.style.aspectRatio = host.style.aspectRatio || '16 / 9'; host.style.overflow = 'hidden';
    const RM = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }, quiet = () => !!o.still || RM.matches, L = list.map((it, q) => { if (!GW.fields[it.field]) { const s = `第 ${q + 1} 种。没有载进来这种画法：${it.field}。看看 script 里有没有 kit/fields/${it.field}.js 这一行`; GW.oops(host, s); throw new Error(s); } return { ...it, T: null, el: null, seq: null }; });
    const veil = document.createElement('canvas'); veil.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none;display:none'; veil.setAttribute('aria-hidden', 'true'); host.appendChild(veil);
    let i = 0, j = 0, raf = 0, vf = 0, cut = null, idle = 0, dead = false; const API = {};

    // 只开着前后几块台子，浏览器给的显卡画布有数
    function open(q) { const it = L[q]; if (it.T) return it; if (it.bad) throw it.bad; const el = it.el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:0;visibility:hidden'; host.insertBefore(el, veil); try { it.T = GW.stage(el, { field: it.field, data: it.data, params: it.params, face: it.face, seed: it.seed, sound: !!o.sound, still: !!o.still, k: o.k }); const n = it.T.beats.length; it.seq = it.beats || it.T.beats.map((_, b) => b); if (!Array.isArray(it.seq) || !it.seq.length || it.seq.some(b => !it.T.beats[b])) throw new Error(`${GW.fields[it.field].zh}（${it.field}）的 beats 写成了 ${JSON.stringify(it.beats)}。它有 ${n} 拍，${n > 1 ? `从 0 数到 ${n - 1}，例如 [0, 1]` : '只能写 [0]'}`); } catch (e) { if (it.T) it.T.destroy(); el.remove(); it.T = it.el = null; it.bad = o.onfail ? e : new Error(`第 ${q + 1} 种。${e.message}`, { cause: e }); if (o.onfail) o.onfail(e.message, q); else GW.oops(host, it.bad.message); throw it.bad; } it.T.pause(); it.seq.forEach((b, k) => { if (!k || it.seq[k - 1] !== b - 1) it.T.clean.add(b); }); it.T.ondone = () => { clearTimeout(idle); idle = setTimeout(() => { if (!dead && !cut && i + 1 < L.length && !L[i].T.playing) got(i + 1); }, 240); }; return it; }
    // 往下放的时候碰到画不出来的，停在原处。头一次，原因写在画上，或者交给 onfail，控制台里也留一行。往回走了那行字收掉，再按到它（asked）又写上
    const got = (q, asked) => { try { return open(q); } catch (e) { const it = L[q]; if (e !== it.bad) throw e; if (!it.told) { it.told = true; console.error(e); } else if (asked && !o.onfail) GW.oops(host, e.message); return null; } };
    const front = q => { GW.oops(host); L.forEach((it, k) => { if (!it.T) return; it.el.style.visibility = k === q ? 'visible' : 'hidden'; if (k !== q) it.T.pause(); if (Math.abs(k - q) > 1) { it.T.destroy(); it.el.remove(); it.T = it.el = null; } }); host.style.background = L[q].T.S._c.bg; };
    const tell = () => { if (o.hash !== false) try { history.replaceState(null, '', location.pathname + location.search + '#b=' + i + '.' + j); } catch { } if (o.onstep) o.onstep(i, j, API); };
    // 拿一张旧的盖着，慢慢化开
    function melt(pic, ms) { cancelAnimationFrame(vf); veil.width = pic.width; veil.height = pic.height; veil.getContext('2d').drawImage(pic, 0, 0); veil.style.display = 'block'; veil.style.opacity = 1; const t0 = performance.now(); (function f() { const u = (performance.now() - t0) / ms; veil.style.opacity = 1 - smooth(0, 1, u); if (u < 1) vf = requestAnimationFrame(f); else { veil.style.display = 'none'; veil.width = 0; } })(); }

    // 下一种的第一拍里，红的第一次露全是第几毫秒。这一拍里没有红的，就认最先露面的那一个
    function first(b, b0, big) {
      const ms = b.beats[b0].ms, need = big ? Math.min(24, big * .25) : 0, look = t => { const s = sort(b.marks(b0, t, undefined, false)); if (!s.red && !big) { const m = s.cold.filter(m => m.a > .6 && seenIn(m) && m.s < 900)[0]; if (m) { s.red = { set: [m], x: m.x, y: m.y, s: Math.max(1, m.s), own: m.c }; s.cold = s.cold.filter(q => q !== m); } } return { t, s, a: s.red ? Math.max(...s.red.set.map(m => m.a)) : 0, ok: false }; }, good = r => r.a >= .9 && r.s.red.s >= need;
      let lo = 0, best = null; for (let k = 0; k <= 14; k++) { const r = look(ms * Math.pow(k / 14, 1.6)); if (good(r)) { let hi = r; for (let n = 0; n < 5 && hi.t - lo > 12; n++) { const m = look((lo + hi.t) / 2); if (good(m)) hi = m; else lo = m.t; } return hi; } lo = r.t; if (r.a > .4 && (!best || r.a > best.a)) best = r; } return best;
    }
    // 想一条接缝：a 停在现在这一刻，b 从第 b0 拍起
    function plan(a, b, b0, want, late) {
      const ms = b.beats[b0].ms, A = sort(a.marks()), nA = A.main.length + (A.red ? 1 : 0), B0 = sort(b.marks(b0, 0, undefined, false)), B1 = sort(b.marks(b0, ms, undefined, false)), tot = B => B.main.length + (B.red ? 1 : 0), same = B => nA >= 8 && !A.many && !B.many && B.on >= B.main.length * .9 && Math.abs(nA - tot(B)) <= Math.max(2, .02 * nA); let kind = want, F = null, B = same(B0) ? B0 : B1;
      if (!kind) kind = same(B0) || same(B1) ? 'all' : 'one'; else if (kind === 'all' && B0.on >= B1.on * .5 && B0.on > 1) B = B0; if (late && kind === 'all') B = B1;
      if (kind === 'one') { F = first(b, b0, B1.red && B1.red.s); if (!A.red || !F) kind = 'melt'; } if (kind === 'all' && (A.many || B.many || Math.max(nA, tot(B)) > 70000 || nA < 2 || tot(B) < 2)) kind = 'melt';
      if (kind === 'melt' || kind === 'cut') return { kind }; const cA = a.S.col, cB = b.S.col, turn = a.face !== b.face, tB = kind === 'one' ? F.t : B === B0 ? 0 : ms, pic = A.many ? a.snap() : null; let picB = null; if (kind === 'one' && F.s.many) { b.at(b0, tB); picB = b.snap(); }
      const p = kind === 'all' ? all(A, B, tB) : one(A, F.s, tB); p.kind = kind; return p;

      // 新的底长到哪了：从红的那一格长到满屏
      function ground(S, x, y, s, g) { if (!turn) return () => true; if (g <= 0) return () => false; const x0 = lerp(x - s / 2, 0, g), y0 = lerp(y - s / 2, 0, g), x1 = lerp(x + s / 2, W, g), y1 = lerp(y + s / 2, H, g); if (g >= 1) { S.M.rect(0, 0, W, H, 1, cB.bg); return () => true; } S.M.rect(x0, y0, x1 - x0, y1 - y0, 1, cB.bg); return (x, y) => x > x0 && x < x1 && y > y0 && y < y1; }
      function words(S, ws, col, a) { if (a > .003) for (const w of ws) S.text(w.s, w.at[0], w.at[1], w.size, { ...w.o, halo: 0, c: w.o.c || col.fg, a: w.a * a }); }

      // 只带红的走：镜头推到它跟前，别的都出了画。下一种里它更小的，再从跟前退到自己的位置
      function one(A, B, tB) {
        const p = A.red, q = B.red, k = q.s / p.s, far = k >= 1.6, K = far ? k : clamp(110 / p.s, 1.8, 14), cx = far ? q.x : lerp(p.x, W / 2, .5), cy = far ? q.y : lerp(p.y, H / 2, .5), Z1 = clamp(560 * Math.log2(K), 900, 5200), ZT = far ? Z1 : Z1 + 900, Z = zoom({ x: W / 2, y: H / 2, w: W }, { x: p.x + (W / 2 - cx) / K, y: p.y + (H / 2 - cy) / K, w: W / K });
        const G0 = far ? 0 : Math.max(0, Z1 - 700), G1 = G0 + 1200, bare = p.set.length === 1 && solid(p.set[0]) && q.set.length === 1 && q.set[0].k === 'box' && q.set[0], hot = A.rest.filter(m => isHot(m.c)), others = hot.length ? A.cold.concat(hot) : A.cold, rest = B.cold.concat(B.rest.filter(m => isHot(m.c))), tail = picB || rest.length + B.words.length ? 420 : 40;
        return { B, tB, ms: Math.max(ZT, turn ? G1 : 0) + tail, cues: [[0, 'whoosh', { d: Math.min(1.8, Z1 / 1000), v: .25 }], [ZT, 'dot', { p: 5, v: .35 }]], frame(S, t) {
          const M = S.M, end = this.ms - tail, V = view(Z(run(seg(t, 0, Z1), .3))), back = far ? 0 : ease(seg(t, Z1, ZT)), z = V.k * Math.exp(Math.log(k / K) * back), x = lerp(V.X(p.x), q.x, back), y = lerp(V.Y(p.y), q.y, back), s = p.s * z, on = ground(S, x, y, s, turn ? ease(seg(t, G0, G1)) : 1), out = (1 - smooth(1.4, Math.min(14, 1.4 + (K - 1.4) * .9), V.k)) * (far ? 1 : 1 - smooth(Z1 - 200, Z1, t));
          if (out > 0) { if (pic) { S.g.globalAlpha = out; S.g.drawImage(pic, V.X(0), V.Y(0), W * V.k, H * V.k); S.g.globalAlpha = 1; } else for (const m of others) { const X = V.X(m.x), Y = V.Y(m.y), r = m.s * V.k / 2; if (X + r < 0 || X - r > W || Y + r < 0 || Y - r > H) continue; put(M, m, V, out, turn && on(X, Y) ? cB.fg : m.c); } }
          const inn = smooth(end - 160, end + tail, t), land = q.own ? smooth(.45, 1, far ? seg(t, 0, Z1) : back) : 0; let c = turn ? mix(cA.hot, cB.hot, smooth(G0, G0 + 240, t)) : cB.hot; if (land) c = mix(c, q.own, land); if (inn > 0) for (const m of rest) put(M, m, SAME, inn, m.c);
          const at = (g, k) => ({ k, X: v => x + (v - g.x) * k, Y: v => y + (v - g.y) * k });
          if (bare) { const f = p.set[0].k === 'seg', w = bare.w * z / k, h = bare.h * z / k, e = smooth(26, 300, w), iw = (w - bare.lw * 2) * e, ih = (h - bare.lw * 2) * e; if (f && w < 40) M.dot(x, y, w / 2, 1, c); if (!f || w >= 18) M.rect(x - w / 2, y - h / 2, w, h, f ? smooth(18, 40, w) : 1, c); if (iw > 0 && ih > 0) M.rect(x - iw / 2, y - ih / 2, iw, ih, 1, cB.bg); }        // 实心的一格，中间挖空，剩一圈框
          else { const v = far ? smooth(.55, .92, seg(t, 0, Z1)) : smooth(.1, .8, back); if (v < 1) for (const m of p.set) put(M, m, at(p, z), 1 - v, isHot(m.c) ? c : m.c); if (v > 0) for (const m of q.set) put(M, m, at(q, z / k), v, v >= 1 && t >= end ? m.c : c); }
          words(S, A.words, cA, 1 - smooth(0, 340, t)); if (!picB) words(S, B.words, cB, inn); else if (inn > 0) { S.g.globalAlpha = inn; S.g.drawImage(picB, 0, 0, W, H); S.g.globalAlpha = 1; }
        } };
      }
      // 一个不少，全搬过去
      function all(A, B, tB) {
        const P = A.main, Q = B.main, n = Math.max(P.length, Q.length), at = (L, k) => L[Math.floor(k * L.length / n)], dup = (L, k) => k > 0 && Math.floor(k * L.length / n) === Math.floor((k - 1) * L.length / n), G0 = 120, G1 = turn ? 1300 : 120, GO = turn ? 1450 : 140, SP = 700 + 520 * Math.log10(Math.max(10, n)), D = []; let far = 1; for (let k = 0; k < n; k++) { const d = D[k] = Math.hypot(at(P, k).x - at(Q, k).x, at(P, k).y - at(Q, k).y); if (d > far) far = d; }
        const T0 = k => GO + SP * few(k / n), T1 = k => T0(k) + 1250 * (.5 + .5 * D[k] / far), RT = GO + SP * .5, R1 = RT + 1300; let END = R1; for (let k = 0; k < n; k++) END = Math.max(END, T1(k)); const pr = A.red, qr = B.red, z = pr && qr ? qr.s / pr.s : 1;
        return { B, tB, ms: END + 420, cues: [...(turn ? [[G0, 'whoosh', { d: 1.2, v: .25 }]] : []), [GO, 'rain', { d: (END - GO) / 1000, n: Math.min(n, 400), p0: 9, p1: 12, v: .25 }], [END, 'thud', { v: .3 }]], frame(S, t) {
          const M = S.M, c0 = pr || { x: W / 2, y: H / 2, s: 0 }, on = ground(S, c0.x, c0.y, c0.s, turn ? ease(seg(t, G0, G1)) : 1), old = 1 - smooth(0, 340, t), inn = smooth(END - 260, END + 420, t);
          if (old > 0) for (const m of A.rest) put(M, m, SAME, old, m.c); if (inn > 0) for (const m of B.rest) put(M, m, SAME, inn, m.c);
          for (let k = 0; k < n; k++) { const p = at(P, k), q = at(Q, k), u = ease(seg(t, T0(k), T1(k))), a = (dup(P, k) ? smooth(0, .1, u) : 1) * (dup(Q, k) ? 1 - smooth(.9, 1, u) : 1), c = turn ? (on(lerp(p.x, q.x, u), lerp(p.y, q.y, u)) ? q.c : p.c) : p.c === q.c ? q.c : mix(p.c, q.c, u); morph(M, p, q, u, a, c); }
          const c = turn ? mix(cA.hot, cB.hot, smooth(G0, G0 + 240, t)) : cB.hot; if (pr && qr) { const u = ease(seg(t, RT, R1)), x = lerp(pr.x, qr.x, u), y = lerp(pr.y, qr.y, u), v = smooth(.3, .7, u), k = Math.exp(Math.log(z) * u), V = (g, k) => ({ k, X: w => x + (w - g.x) * k, Y: w => y + (w - g.y) * k }); if (pr.set.length === 1 && qr.set.length === 1 && pr.set[0].k === qr.set[0].k) morph(M, pr.set[0], qr.set[0], u, 1, c); else { if (v < 1) for (const m of pr.set) put(M, m, V(pr, k), 1 - v, c); if (v > 0) for (const m of qr.set) put(M, m, V(qr, k / z), v, c); } } else { if (pr) for (const m of pr.set) put(M, m, SAME, 1 - smooth(0, 500, t), c); if (qr) for (const m of qr.set) put(M, m, SAME, inn, m.c); }
          words(S, A.words, cA, old); words(S, B.words, cB, inn);
        } };
      }
    }

    // 接缝放完：换成下一种自己画，接着往下放
    function land(p, b, b0) { cut = null; b.at(b0, p.tB); if (p.tB >= b.beats[b0].ms - 1) { b.go(b0); b.ondone(); } else b.play(); }
    function cross() {
      const it = got(i + 1, true); if (!it) return false; const a = L[i].T; a.pause(); const b = it.T, b0 = it.seq[0], p = quiet() ? { kind: 'cut' } : plan(a, b, b0, it.seam, it.land === 'end'), pic = p.kind === 'melt' ? a.snap() : null; i++; j = 0; front(i);
      if (p.kind === 'cut') { if (quiet()) b.go(b0); else { b.at(b0, 0); b.replay(); } } else if (p.kind === 'melt') { b.at(b0, 0); b.replay(); melt(pic, 460); }
      else { cut = p; const t0 = performance.now(); if (o.sound && GW.snd) { GW.sounding = true; GW.snd.wake(); GW.snd.turn(it.field, b0, true); GW.snd.cues(p.cues, t0); } (function f() { if (dead || cut !== p) return; const t = performance.now() - t0; if (t < p.ms) { b.borrow(S => p.frame(S, t), cAbg(p, a)); raf = requestAnimationFrame(f); } else land(p, b, b0); })(); }
      tell(); return true;
    }
    const cAbg = (p, a) => a.S ? GW.rgb(GW.FACE[a.face].bg) : null;
    function stopCut() { if (!cut) return false; cancelAnimationFrame(raf); cut = null; return true; }
    function step(b) { const T = L[i].T; if (b === T.b + 1) T.next(); else { const pic = T.snap(); T.at(b, 0, b ? T.beats[b - 1].ms : null); T.replay(); melt(pic, 260); } }
    API.next = () => {
      const it = L[i]; if (cut) { const p = cut, b = it.T, pic = b.snap(); stopCut(); b.at(it.seq[0], p.tB); melt(pic, 260); }                                       // 接缝没走完就按：从现在这张化开，直接往下
      if (j + 1 < it.seq.length) { j++; step(it.seq[j]); tell(); return true; } return i + 1 < L.length && cross();
    };
    API.go = (q, k = 0) => { q = clamp(Math.round(q) || 0, 0, L.length - 1); const it = got(q, true); if (!it) return; stopCut(); cancelAnimationFrame(vf); veil.style.display = 'none'; i = q; j = clamp(k < 0 ? it.seq.length - 1 : Math.round(k) || 0, 0, it.seq.length - 1); front(i); it.T.go(it.seq[j]); it.T.ondone(); tell(); };
    API.prev = () => { if (!cut && j) API.go(i, j - 1); else if (i) API.go(i - 1, -1); else API.go(0, 0); };
    // 画出某一拍的第几毫秒（录视频、截图、测试）。第一拍前面有接缝的，0 毫秒是按下去那一刻
    const seams = new Map(), seamOf = q => { if (!q || quiet()) return null; if (!seams.has(q)) { const a = open(q - 1).T, sa = L[q - 1].seq, it = open(q); a.at(sa[sa.length - 1]); const p = plan(a, it.T, it.seq[0], it.seam, it.land === 'end'); p.a = a; seams.set(q, p); } const p = seams.get(q); return p.frame ? p : null; };
    API.length = (q, k = 0) => { const it = open(q), b = it.seq[k], p = k ? null : seamOf(q); return it.T.beats[b].ms + (p ? p.ms - p.tB : 0); };
    API.at = (q, k, t) => { stopCut(); const it = open(q), b = it.seq[k], p = k ? null : seamOf(q); i = q; j = k; front(q); if (p && t < p.ms) it.T.borrow(S => p.frame(S, t), cAbg(p, p.a)); else it.T.at(b, p ? p.tB + t - p.ms : t); return API; };
    API.seam = q => { const p = q ? (seamOf(q) || seams.get(q)) : null; return p ? { kind: p.kind, ms: p.ms || 0, tB: p.tB || 0 } : null; };
    API.destroy = () => { dead = true; GW.oops(host); stopCut(); cancelAnimationFrame(vf); clearTimeout(idle); L.forEach(it => { if (it.T) { it.T.destroy(); it.el.remove(); } }); veil.remove(); removeEventListener('keydown', keys); removeEventListener('hashchange', back); host.removeEventListener('click', tap); };
    Object.defineProperties(API, { i: { get: () => i }, j: { get: () => j }, stage: { get: () => L[i].T }, crossing: { get: () => !!cut }, count: { value: L.length }, last: { get: () => i + 1 >= L.length && j + 1 >= L[i].seq.length } });

    const hash = () => { const m = /b=(\d+)(?:\.(\d+))?/.exec(location.hash); return m && o.hash !== false ? [+m[1], +(m[2] || 0)] : null; }, back = () => { const h = hash(); if (h && (h[0] !== i || h[1] !== j)) API.go(...h); };
    function keys(e) {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target && e.target.tagName)) return; const k = e.key;
      if (k === 'ArrowRight' || k === ' ' || k === 'PageDown') { e.preventDefault(); if (!e.repeat) API.next(); } else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); if (!e.repeat) API.prev(); }
      else if (/^[1-9]$/.test(k)) { if (+k <= L.length) API.go(+k - 1); } else if (k === 'r' || k === 'R') { if (!cut) L[i].T.replay(); } else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : host.requestFullscreen && host.requestFullscreen(); } else if (GW.snd) GW.snd.key(e);
    }
    const tap = () => API.next(); if (o.keys !== false) { addEventListener('keydown', keys); addEventListener('hashchange', back); } if (o.click !== false) host.addEventListener('click', tap);
    const h = hash(); if (h) API.go(...h); if (!L[i].T) { const it = open(0), no = L.find(m => m.bad); front(0); if (quiet()) it.T.go(it.seq[0]); else { it.T.at(it.seq[0], 0); it.T.replay(); } tell(); if (no && !o.onfail) GW.oops(host, no.bad.message); } return API;
  };
  GW.show.sort = sort;
})(typeof window !== 'undefined' ? window : globalThis);
