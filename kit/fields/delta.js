/* 分岔　从一处出发，一层一层分出去：哪一支最粗，最后散成多少个末梢。
   一个末梢＝一个。同一支的都走同一条干流，经过一段的有几个，那一段就有多粗（粗细跟个数的平方根走，个数四倍，粗细两倍）。
   路是照规则长出来的，和河网一样：先有一块起伏的地，照个数分给每一支，再从每个末梢找一条最省力的路回到源头。
   每一帧都是「第几拍、第几毫秒」的一个函数。镜头只有平的推拉。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, zoom, view, fmt } = GW;
  const fail = s => { throw new Error('分岔：' + s); };

  // ---------- 一块起伏的地 ----------
  const MOST = 5000, TIGHT = 1.5, W = 1920, H = 1080, SP = 7, NX = Math.ceil(W / SP), NY = Math.ceil(H / SP), NN = NX * NY, DEG = 180 / Math.PI;
  const STEP = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [2, 1], [1, 2], [-1, 2], [-2, 1], [-2, -1], [-1, -2], [1, -2], [2, -1]];
  function hills(rng, wl) {                                              // 平滑的随机高低，wl 是一个坡多宽（像素）
    const w = Math.ceil(W / wl) + 5, h = Math.ceil(H / wl) + 5, g = Float32Array.from({ length: w * h }, () => GW.gauss(rng)), B = (t, o) => { const q = 1 - t; o[0] = q * q * q / 6; o[1] = (3 * t * t * t - 6 * t * t + 4) / 6; o[2] = (3 * q * q * q - 6 * q * q + 4) / 6; o[3] = t * t * t / 6; }, bx = [0, 0, 0, 0], by = [0, 0, 0, 0];
    return (x, y) => { const u = x / wl + 1, v = y / wl + 1, i = Math.floor(u), j = Math.floor(v); B(u - i, bx); B(v - j, by); let s = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += g[(j - 1 + b) * w + i - 1 + a] * bx[a] * by[b]; return s; };
  }
  function heap() {                                                      // 小的二叉堆：最近的先出来
    let K = new Float64Array(1 << 16), V = new Int32Array(1 << 16), n = 0;
    return {
      get n() { return n; },
      push(k, v) { if (n === K.length) { const a = new Float64Array(n * 2), b = new Int32Array(n * 2); a.set(K); b.set(V); K = a; V = b; } let i = n++; while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; },
      pop(o) { o[0] = K[0]; o[1] = V[0]; const k = K[--n], v = V[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; },
    };
  }
  const even = (L, n) => { const m = L.length; return L.filter((_, i) => Math.floor((i + 1) * n / m) > Math.floor(i * n / m)); };      // 从 L 里匀着留 n 个
  const mixup = (L, r) => { for (let i = L.length - 1; i > 0; i--) { const q = Math.floor(r() * (i + 1)); [L[i], L[q]] = [L[q], L[i]]; } return L; };

  // ---------- 一层一层长 ----------
  // 先照个数把地分给最上面几支，每一支走出一条干流。干流两边各有许多小流域，再照个数一串一串分给下一层，一层一层分到底。
  // 最后每一家在自己那块地上撒末梢，各找一条最省力的路并到自己的干流上。
  // 地方大小照个数。路怎么弯、谁在上谁在下，是这块地和种子定的，不是数据
  function grow(bands, { rough, bend, gap, open, root, no }, seed) {
    const rng = GW.rng(seed), [rx, ry] = root, X = new Float32Array(NN), Y = new Float32Array(NN), C = new Float32Array(NN), R = new Float32Array(NN), ang = new Float32Array(NN), okay = [], mid = -6, HUB = 118, S0 = 80;
    const h = [[260, 1], [120, .75], [55, .45]].map(([w, a]) => [hills(rng, w * bend), a]), tw = hills(rng, 260), edge = hills(rng, 90); let s1 = 0, s2 = 0;
    for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++, k++) {
      const x = X[k] = (i + .5 + (rng() - .5) * .84) * SP, y = Y[k] = (j + .5 + (rng() - .5) * .84) * SP, dx = x - rx, dy = y - ry, r = R[k] = Math.hypot(dx, dy), e = 22 * edge(x, y), z0 = edge(y * .8 + 200, x * .5 + 90); if (x < 60 || y < 42 || y > 1040 || x > 1838 || ((x - 940) / 900) ** 6 + ((y - 541) / 503) ** 6 > 1 - .5 * Math.abs(z0) || no.some(q => x > q[0] - e && x < q[2] + e && y > q[1] - e && y < q[3] + e)) continue;
      let a = Math.atan2(dy, dx) * DEG - mid; a = a > 180 ? a - 360 : a < -180 ? a + 360 : a; if (Math.abs(a) > open / 2 && r > 40) continue; let z = 0; for (const [f, w] of h) z += w * f(x, y); C[k] = z; s1 += z; s2 += z * z; okay.push(k); ang[k] = a + 9 * tw(x, y) * clamp(r / 300);
    }
    const m = okay.length, mu = s1 / m, sd = Math.sqrt(s2 / m - mu * mu); for (const k of okay) C[k] = Math.exp(rough * .5 * (C[k] - mu) / sd) * (1 + 4 * Math.exp(-Math.max(0, Y[k] - 44) / 14) + 4 * Math.exp(-Math.max(0, 1040 - Y[k]) / 14) + 3 * Math.exp(-(1834 - X[k]) / 14));
    let src = okay[0]; for (const k of okay) if (R[k] < R[src]) src = k; X[src] = rx; Y[src] = ry; R[src] = 0;
    const wide0 = gap / 17 * Math.max(17, .8 * Math.sqrt(m * SP * SP / bands.reduce((s, b) => s + b.n, 0)));      // 末梢少，就隔得更开，铺满这块地
    const lab = new Int32Array(NN).fill(-1), par = new Int32Array(NN).fill(-1), D = new Float64Array(NN).fill(1e18), top = new Int32Array(NN), idx = new Int32Array(NN), size = new Int32Array(NN), far = new Int32Array(NN), reach = new Float32Array(NN), soft = new Float32Array(NN); let nl = 0;

    // 最省力的路：从 from 那些点一起出发，只走自己那块地。往回走要加价。返回走到的点，近的在前
    const PACE = new Float64Array(NN * 16);                                 // 每一步有多长、是不是往回走：算过一次就记下
    const run = (from, free) => {
      const Q = heap(), o = [0, 0], done = new Uint8Array(NN), ord = []; for (const [k, d] of from) { D[k] = d; done[k] = 2; Q.push(d, k); }
      while (Q.n) { Q.pop(o); const d = o[0], a = o[1]; if (done[a] === 1 || d > D[a]) continue; if (done[a] === 0) ord.push(a); done[a] = 1; const ai = a % NX, aj = (a / NX) | 0, x = X[a], y = Y[a], la = lab[a];
        for (let q = 0; q < 16; q++) { const bi = ai + STEP[q][0], bj = aj + STEP[q][1]; if (bi < 0 || bj < 0 || bi >= NX || bj >= NY) continue; const b = bj * NX + bi; if (lab[b] < 0 || done[b] || (lab[b] !== la && !(free && (R[a] < HUB || R[b] < HUB)))) continue;
          let w = PACE[a * 16 + q]; if (!w) { const dx = X[b] - x, dy = Y[b] - y, L = Math.sqrt(dx * dx + dy * dy), ux = (x + X[b]) / 2 - rx, uy = (y + Y[b]) / 2 - ry, c = (dx * ux + dy * uy) / (L * Math.sqrt(ux * ux + uy * uy) + 1e-6); w = PACE[a * 16 + q] = L * .5 * (c < .15 ? 1 + 2.4 * (.15 - c) : 1); } const v = d + w * (C[a] + C[b]); if (v < D[b]) { D[b] = v; par[b] = a; Q.push(v, b); } } }
      return ord;
    };
    const note = { flat: 0, join: 0, runs: 0, parts: 0, d: [] }, tips = [], who = [], on = new Uint8Array(NN), tip = new Uint8Array(NN), has = new Uint8Array(NN);
    // 第一层：从源头往外看，照角度切成几块
    let level = []; { const N = bands.reduce((s, b) => s + b.n, 0), L = okay.slice().sort((a, b) => ang[a] - ang[b]); let i = 0, acc = 0; bands.forEach((g, j) => { acc += g.n; const e = j === bands.length - 1 ? m : Math.round(m * acc / N), p = { g, n: g.n, top: true, lab: nl++, at: L.slice(i, e) }; const w = (ang[L[e - 1]] - ang[L[i]]) / DEG; p.at.forEach((k, q) => { lab[k] = p.lab; const u = q / p.at.length; soft[k] = 1 + 5 * Math.exp(-Math.min(j ? u : 1, j < bands.length - 1 ? 1 - u : 1) * w * R[k] / 26); }); i = e; level.push(p); });
      for (const k of okay) C[k] *= soft[k]; run([[src, 0]], true); for (const k of okay) C[k] /= soft[k]; note.runs++; const taken = new Uint8Array(NN); for (const p of level) { let best = -1, bs = -1; p.at.forEach((k, i) => { if (D[k] > 1e17) return; const s = R[k] * (1 - 1.1 * Math.abs((i + .5) / p.at.length - .5)); if (s > bs) { bs = s; best = k; } }); p.stem = []; for (let k = best; k >= 0 && !taken[k]; k = par[k]) { p.stem.push(k); taken[k] = 1; lab[k] = p.lab; } p.stem.reverse(); for (const k of p.stem) { const q = par[k]; if (q >= 0) D[k] = D[q] + Math.hypot(X[k] - X[q], Y[k] - Y[q]) * .5 * (C[k] + C[q]); } } }

    // 给名字留一块空地：挨着干流，不压任何一条干流，尽量在自己这块地里
    const busy = new Uint8Array(NN), taken = [], cells = (q, f) => { for (let j = Math.max(0, Math.floor(q[1] / SP)); j <= Math.min(NY - 1, Math.floor(q[3] / SP)); j++) for (let i = Math.max(0, Math.floor(q[0] / SP)); i <= Math.min(NX - 1, Math.floor(q[2] / SP)); i++) if (f(j * NX + i) === false) return false; return true; };
    const block = q => { taken.push(q); const a = (q[0] + q[2]) / 2, b = (q[1] + q[3]) / 2, u = (q[2] - q[0]) / 2, v = (q[3] - q[1]) / 2; cells([a - u * 1.4 - 4, b - v * 1.4 - 4, a + u * 1.4 + 4, b + v * 1.4 + 4], k => { if (!busy[k] && Math.abs((X[k] - a) / (u + 5)) ** 3 + Math.abs((Y[k] - b) / (v + 5)) ** 3 < 1.75 + .55 * edge(X[k], Y[k])) lab[k] = -1; }); };
    const fits = (q, mine, pad) => { if (q[0] < 98 || q[2] > 1822 || q[1] < 52 || q[3] > 1000 || no.concat(taken).some(v => q[0] < v[2] + 34 && q[2] > v[0] - 10 && q[1] < v[3] + 10 && q[3] > v[1] - 10)) return -1; let a = 0, n = 0; if (!cells([q[0] - pad, q[1] - pad, q[2] + pad, q[3] + pad], k => { if (busy[k]) return false; n++; if (lab[k] === mine) a++; })) return -1; return a / Math.max(1, n); };
    const beside = (T, mine, [w, h], lo, hi, thick) => { const n = T.length; let best = null, bs = -1; for (let f = lo; f <= hi + 1e-6; f += .035) { const i = Math.min(n - 1, Math.round(f * (n - 1))), a = Math.max(0, i - 4), b = Math.min(n - 1, i + 4), tx = X[T[b]] - X[T[a]], ty = Y[T[b]] - Y[T[a]], L = Math.hypot(tx, ty) || 1; for (const s of [-1, 1]) for (const g of [16, 30]) { const nx = -ty / L * s, ny = tx / L * s, r = thick / 2 + g + Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2, x = X[T[i]] + nx * r, y = Y[T[i]] + ny * r, q = [x - w / 2, y - h / 2, x + w / 2, y + h / 2], v = fits(q, mine, 9); if (v < 0) continue; const z = v - Math.abs(f - (lo + hi) / 2) * .35 - g * .002; if (z > bs) { bs = z; best = q; } } } return best; };
    const beyond = (k, p, [w, h], mine) => { const dx = X[k] - X[p], dy = Y[k] - Y[p], L = Math.hypot(dx, dy) || 1; let best = null, bs = -9; for (let i = 0; i < 16; i++) for (const g of [12, 22]) { const c = Math.cos(i * Math.PI / 8), s = Math.sin(i * Math.PI / 8), r = 1 / Math.max(Math.abs(c) / (w / 2 + g), Math.abs(s) / (h / 2 + g)), x = X[k] + c * r, y = Y[k] + s * r, q = [x - w / 2, y - h / 2, x + w / 2, y + h / 2, Math.abs(c) < .35 ? 0 : Math.sign(c)], v = fits(q, mine, 4); if (v < 0) continue; const z = v * .6 + (c * dx + s * dy) / L * .5; if (z > bs) { bs = z; best = q; } } return best; };
    for (const p of level) for (const k of p.stem) busy[k] = 1; for (const p of level.slice().sort((a, b) => b.n - a.n)) if (p.g.tag) { const T = p.stem.filter(k => R[k] > 230); p.g.box = T.length > 8 ? beside(T, p.lab, p.g.tag, .12, .62, 14) : null; if (p.g.box) block(p.g.box); }

    for (let g = 0; level.length; g++) {
      const from = [], next = []; for (const p of level) { if (p.g) p.g.stem = p.stem; const T = p.top ? p.stem.filter(k => R[k] > S0) : p.stem; p.use = T.length ? T : p.stem.slice(-1); if (p.top) for (const k of p.stem) if (!p.use.includes(k)) lab[k] = -2; }
      for (const p of level) for (const k of p.use) from.push([k, D[k] * .62]); for (const p of level) { p.at = p.at.filter(k => lab[k] === p.lab); for (const k of p.at) D[k] = 1e18; } const ord = run(from, false); note.runs++;
      const by = new Map(level.map(p => [p.lab, p])); level.forEach(p => { p.ord = []; }); for (const k of ord) by.get(lab[k]).ord.push(k);
      // 谁的地站不下，就和挨着的那一家合起来，下一轮重新分。分过两回还不行，就合用一块
      for (const p of level) { for (const k of p.ord) has[k] = 0; } for (const p of level) for (const k of p.ord) has[par[k]] = 1; for (const p of level) p.cap = p.ord.reduce((s, k) => s + (has[k] ? 0 : 1), 1);
      for (const p of level.slice().sort((a, b) => a.cap / a.n - b.cap / b.n)) { if (p.gone || !p.mom || p.cap >= p.n * TIGHT) continue; const M = p.mom, i = M.indexOf(p); let q = null, bs = -1; for (const j of [i - 1, i + 1]) { const v = M[j]; if (!v || v.gone) continue; const s = (v.cap + p.cap) / (v.n + p.n); if (s > bs) { bs = s; q = v; } } if (!q) continue;
        const [a, b] = !p.end && (q.end || q.stem.length >= p.stem.length || q.n > p.n * 2) ? [q, p] : [p, q], m = { sub: [strip(a), strip(b)], n: a.n + b.n, red: a.red || b.red, lab: a.lab, at: a.at.concat(b.at), stem: a.stem, tries: Math.max(a.tries || 0, b.tries || 0) + 1 }; for (const k of b.at) if (lab[k] === b.lab) lab[k] = a.lab; const wall = b.end || over(a.stem[0], b.stem); for (const k of b.stem) lab[k] = wall ? -2 : a.lab; a.gone = b.gone = true; if (a.end && b.i0 < a.i0) { m.stem = a.T.slice(b.i0, a.i0).concat(a.stem); for (const k of m.stem) lab[k] = a.lab; } note.join++; if (m.tries > 2) flat(m); next.push(m); m.mom = null; }
      for (const p of level) { if (p.gone) continue; note.parts++; const parts = g > 11 ? flat(p) : share(p, rng); if (parts) next.push(...split(p, parts)); else if (plant(p) === null) return null; }
      level = next;
    }

    // 从 k 一路往源头走，经不经过 L 里的点。经过的话 L 不能再改道，不然两条会互为上家，绕成一个圈
    function over(k, L) { const S = new Set(L); for (let q = k, i = 0; q >= 0 && i < NN; q = par[q], i++) if (S.has(q)) return true; return false; }
    function strip(p) { return p.sub ? { sub: p.sub, n: p.n, red: p.red } : p.list ? { list: p.list, g: p.g, n: p.n, red: p.red } : { g: p.g, n: p.n, red: p.red }; }
    // 这一支怎么往下分：大的各占一块，小的几家合用一块
    function share(p, r) {
      if (p.sub) { p.sub.forEach(q => { q.end = false; }); return p.sub; } if (p.list) return null; while (p.g.kids.length === 1 && !p.g.own) { p.g.kids[0].same = p.g; p.g = p.g.kids[0]; } if (!p.g.kids.length) return null;
      const g = p.g, lim = 8, big = g.kids.filter(k => k.n >= lim), small = g.kids.filter(k => k.n < lim); for (let i = 0; i < (g.own || 0); i++) small.push(g); const cnt = k => k === g ? 1 : k.n, sum = small.reduce((s, k) => s + cnt(k), 0), nb = sum ? Math.max(1, Math.round(sum / 26)) : 0; if (big.length + nb < 2) { p.list = small; return null; }
      const packs = Array.from({ length: nb }, () => ({ n: 0, list: [] })); mixup(small, r).sort((a, b) => cnt(b) - cnt(a)).forEach(k => { const q = packs.reduce((a, b) => b.n < a.n ? b : a); q.list.push(k); q.n += cnt(k); q.red = q.red || k.red; });
      return big.map(k => ({ g: k, n: k.n, red: k.red })).concat(packs);
    }
    // 分了十几层还分不开（只剩一条死胡同）：里面的几家合用一块，挨着站
    function flat(p) { const L = [], w = q => q.sub ? q.sub.forEach(w) : q.list ? L.push(...q.list) : q.g.kids.length ? (q.g.kids.forEach(k => w({ g: k })), L.push(...Array(q.g.own || 0).fill(q.g))) : L.push(q.g); if (p.list) return null; if (p.g && !p.g.kids.length) return null; w(p); p.list = L; p.g = null; note.flat++; return null; }
    // 干流两边的小流域，绕着干流排成一圈（左边从根到梢，再从右边回来），照个数一串一串分下去
    function split(p, parts) {
      const T = p.use, n = T.length, sx = T.map(k => X[k]), sy = T.map(k => Y[k]); for (let q = 0; q < 6; q++) for (let i = 1; i < n - 1; i++) { sx[i] = sx[i] * .4 + .3 * (sx[i - 1] + sx[i + 1]); sy[i] = sy[i] * .4 + .3 * (sy[i - 1] + sy[i + 1]); } T.forEach((k, i) => { idx[k] = i; }); const isT = new Set(T), B = [];
      for (const k of p.ord) { const q = par[k]; if (isT.has(q)) { top[k] = k; size[k] = 1; far[k] = k; reach[k] = 0; const i = idx[q], a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), tx = sx[b] - sx[a], ty = sy[b] - sy[a], ex = X[k] - X[q], ey = Y[k] - Y[q], t = Math.atan2(tx * ey - ty * ex, tx * ex + ty * ey); B.push({ k, i, t, key: t < 0 ? i + 1 - (t + 3.15) / 3.15 * -.9 : 2 * n + 5 - i - (3.15 - t) / 3.15 * -.9 }); } else { const r = top[k] = top[q]; size[r]++; const d = Math.hypot(X[k] - X[par[r]], Y[k] - Y[par[r]]); if (d > reach[r]) { reach[r] = d; far[r] = k; } } }
      B.forEach(b => { b.s = size[b.k]; }); B.sort((a, b) => a.key - b.key); const all = B.reduce((s, b) => s + b.s, 0), left = B.filter(b => b.t < 0).reduce((s, b) => s + b.s, 0) / Math.max(1, all);
      // 排队：最大的一支放在干流尽头，红的那一家挨着它，别的打乱
      const c = parts.reduce((a, b) => b.n > a.n ? b : a), red = parts.find(q => q.red && q !== c), rest = mixup(parts.filter(q => q !== c && q !== red), rng), want = left * p.n - c.n / 2, lo = [], hi = []; let a = 0; for (const q of rest) if (a + q.n / 2 < want) { lo.push(q); a += q.n; } else hi.push(q); const S = [...lo, c, ...(red ? [red] : []), ...hi], out = [], dens = all / p.n;
      let i = 0, nB = all, nN = p.n; const per = q => q.n * nB / Math.max(1, nN), join = (t, v) => { if (t.sub) { t.sub.push(v); t.n += v.n; t.red = t.red || v.red; return t; } return { sub: [t, v], n: t.n + v.n, red: t.red || v.red, B: t.B }; },
        grab = (q, run) => { const s = run.reduce((v, b) => v + b.s, 0); while (S.length && (nB - s) / (nN - q.n) < dens * .6) { let j = 0; S.forEach((v, i) => { if (v.n < S[j].n || (S[j].red && !v.red)) j = i; }); q = join(q, S.splice(j, 1)[0]); } q.B = run; nB -= s; nN -= q.n; out.push(q); };
      while (S.length) {
        let q = S.shift(); if (i >= B.length) { out.push(join(out.pop(), q)); continue; }
        const run = [], goal = per(q); let s = 0; const more = () => { run.push(B[i]); s += B[i++].s; };
        while (i < B.length) { const b = s + B[i].s; if (b <= goal * 1.25 || !S.length) { more(); continue; } if (s >= goal * .72) break; more(); if (q === c) break;      // 迎面一条大支流：换一个大小合适的来，没有就几家合用
          const j = run.length > 1 || q.red ? -1 : S.findIndex(v => v !== c && !v.red && per(v) > b / 1.35 && per(v) < b * 1.3); if (j >= 0) { const v = S[j]; S.splice(j, 1); S.unshift(q); q = v; } else for (let j = 0; j < S.length && per(q) < b * .85;) { const v = S[j]; if (v !== c && !v.red && per(q) + per(v) < b * 1.25) { q = join(q, v); S.splice(j, 1); } else j++; } break; }
        grab(q, run);
      }
      if (i < B.length) { const q = out[out.length - 1]; q.B = q.B.concat(B.slice(i)); }
      const at = new Map(); for (const q of out) { q.lab = nl++; q.at = []; for (const b of q.B) at.set(b.k, q); } for (const k of p.ord) { const q = at.get(top[k]); lab[k] = q.lab; q.at.push(k); }
      // 站在干流尽头、两边都占着的那一支接着走干流。它那块地要是大半挂在一条岔路上，就改走那条岔路
      { const w = B.findIndex(b => b.t >= 0), L = w < 0 ? B[B.length - 1] : B[Math.max(0, w - 1)], R2 = w < 0 ? L : B[w], a = at.get(L.k), b = at.get(R2.k); out.forEach(q => { q.end = false; }); (a === b ? a : [a, b].reduce((u, v) => Math.max(...v.B.map(e => e.i)) > Math.max(...u.B.map(e => e.i)) ? v : u)).end = true; }
      for (const q of out) {
        q.T = T; q.i0 = Math.min(...q.B.map(b => b.i)); const i1 = Math.max(...q.B.map(b => b.i)), main = q.B.reduce((a, b) => { const u = b => b.s * (q.end ? 1 : Math.exp(-4 * (b.i - q.i0) / Math.max(12, i1 - q.i0))); return u(b) > u(a) ? b : a; }), twig = []; for (let k = far[main.k]; ; k = par[k]) { twig.push(k); if (k === main.k) break; } twig.reverse(); if (!q.end) { q.stem = twig; continue; }
        const i0 = q.i0; if (main.s > .5 * q.at.length && twig.length > 3) { q.stem = T.slice(i0, main.i + 1).concat(twig); for (const k of T.slice(main.i + 1)) { q.at.push(k); lab[k] = q.lab; busy[k] = 0; } } else q.stem = T.slice(i0); for (const k of q.stem) lab[k] = q.lab;
      }
      for (const q of out) for (const k of q.stem) busy[k] = 1;
      for (const q of out) if (q.g && q.stem.length > 2) { if (q.g.tag && !q.g.box) { q.g.box = beside(q.stem, q.lab, q.g.tag, .15, .95, 3); if (q.g.box) block(q.g.box); } if (q.g.tipTag) { const e = q.stem.length - 1; q.g.end = beyond(q.stem[e], q.stem[Math.max(0, e - 5)], q.g.tipTag, q.lab); if (q.g.end) block(q.g.end); } }
      for (const q of out) { q.mom = out; q.tries = p.tries; } return out;
    }
    // 这块地分到底了：撒末梢，两两隔得一样开
    function plant(p) {
      for (const k of p.ord) has[k] = 0; for (const k of p.ord) has[par[k]] = 1; for (const k of p.stem) on[k] = 1; const E = p.ord.filter(k => !has[k]), end = p.stem[p.stem.length - 1]; if (p.g) p.g.last = end; let T = [], d = wide0;
      for (let g = 0; g < 44; g++) { T = dart(mixup(E.slice(), GW.rng(seed * 31 + p.lab)), d, Math.min(14, d * .8), end); if (T.length >= p.n) break; d *= .92; } if (T.length < p.n) return null;
      if (d === wide0) T = [end].concat(T.slice(1).sort((a, b) => D[a] - D[b]).slice(0, p.n - 1)); note.d.push(+d.toFixed(1)); give(p, T);
    }
    function dart(ord, d, hmin, end) {
      const cx = Math.ceil(W / d) + 1, G = new Map(), T = [], undo = []; for (const k of [end].concat(ord)) { const x = X[k], y = Y[k], a = Math.floor(x / d), b = Math.floor(y / d); let bad = false; for (let v = b - 1; v <= b + 1 && !bad; v++) for (let u = a - 1; u <= a + 1; u++) { const q = G.get(v * cx + u); if (q !== undefined && q.some(i => (X[i] - x) ** 2 + (Y[i] - y) ** 2 < d * d)) { bad = true; break; } } if (bad) continue;
        if (k !== end) { let L = 0, q = k; while (!on[q]) { const n = par[q]; L += Math.hypot(X[n] - X[q], Y[n] - Y[q]); q = n; } if (L < hmin) continue; for (q = k; !on[q]; q = par[q]) { on[q] = 1; undo.push(q); } } T.push(k); const key = b * cx + a; if (G.has(key)) G.get(key).push(k); else G.set(key, [k]); }
      for (const q of undo) on[q] = 0; return T;
    }
    // 一家的：正好 n 个。几家小的合用的：大一点的先挑一条末梢数刚够的小支，只有一个的插空
    function give(p, T) {
      const add = (t, g) => { tips.push(t); who.push(g); }; if (!p.list) { const L = even(T, p.n); if (!L.includes(T[0])) L[0] = T[0]; for (const t of L) add(t, p.g); p.g.stem = p.stem; return; }
      const cnt = new Map(), kid = new Map(), base = p.stem[0]; for (const t of T) for (let k = t; ; k = par[k]) { const n = cnt.get(k) || 0; cnt.set(k, n + 1); if (k === base) break; if (!n) { const q = par[k]; if (kid.has(q)) kid.get(q).push(k); else kid.set(q, [k]); } }
      const isT = new Set(T), order = [], st = [base]; while (st.length) { const k = st.pop(); if (isT.has(k)) order.push(k); const c = kid.get(k); if (c) st.push(...c.sort((a, b) => Math.atan2(Y[a] - Y[k], X[a] - X[k]) - Math.atan2(Y[b] - Y[k], X[b] - X[k]))); }
      let i = 0; const L = even(order, p.n); for (const g of p.list) for (let j = 0, m = g === p.g ? 1 : g.n; j < m; j++, i++) { add(L[i], g); if (!j) g.last = L[i]; }
    }
    const flow = new Int32Array(NN), use = []; for (const t of tips) for (let k = t; k >= 0; k = par[k]) if (!flow[k]++) use.push(k);
    return { X, Y, par, flow, use, tips, who, src, D, note };
  }

  // ---------- 排一张：几支、谁挨着谁、名字写在哪、镜头推到哪 ----------
  function plan(D, P, seed, wide) {
    const { root, one } = tree(D), N = root.n, focus = one.way[0], NEAR = 1.5, TH = 28, r20 = v => Math.ceil(v / 20) * 20; let big = root.kids.slice(0, P.top); if (!big.includes(focus)) big = big.slice(0, -1).concat(focus); const others = root.kids.filter(g => !big.includes(g)); if (others.length === 1) big.push(others.pop());
    const rest = others.length ? { name: D.rest || `其余 ${others.length} 支`, n: others.reduce((s, g) => s + g.n, 0), own: 0, kids: others } : null, all = (rest ? big.concat(rest) : big).sort((a, b) => b.n - a.n), bands = []; all.forEach((g, i) => { if (i % 2) bands.push(g); else bands.unshift(g); }); if (all.length > 2 && bands.indexOf(all[0]) < 0) bands.push(all[0]);      // 最大的在当中，往两边排
    for (const g of bands) g.tag = [r20(Math.max(wide(g.name, TH), wide(fmt(g.n), 64, { f: 'serif', w: 300 })) + 4), 94];
    const shown = focus.kids.filter(g => g.n >= 8).slice(0, 6); const own = one.way.length > 1 ? one.way[1] : null; if (own && own.n >= 8 && !shown.includes(own)) shown.push(own); for (const g of shown) g.tag = [r20(wide(g.name, TH) + 12 + wide(fmt(g.n), 40, { f: 'serif', w: 300 })) / NEAR, 40 / NEAR]; const last = one.way[one.way.length - 1]; if (one.name) last.tipTag = [r20(wide(one.name, TH)) / NEAR, 34 / NEAR];
    const cap = 96 + wide(fmt(N), 200, { f: 'serif', w: 300 }) + 28 + wide(D.unit || '个', 64) + 26, no = [[0, 0, r20(cap), 346], [0, 978, r20(Math.min(1500, 96 + wide(D.from || '', 22) + 24)), 1080]], o = { rough: P.rough, bend: P.bend, gap: P.gap, open: P.open, root: [270, 700], no }; let G = null, more = 0; for (; !G && more < 6; more++) { G = grow(bands, { ...o, gap: P.gap }, seed + more * 101); if (!G) [root, ...bands].forEach(function w(g) { g.box = g.end = g.stem = null; g.last = -1; g.kids.forEach(w); }); } if (!G) fail('换了六块地都放不下，末梢太多或者分得太碎');
    // 抹圆：每个点往上家和下家中间挪一点，来回十六遍
    const { X, Y, par, flow, src } = G, use = G.use, m = use.length, id = new Int32Array(X.length).fill(-1); use.sort((a, b) => G.D[a] - G.D[b]);
    // 源头前面留一小段（STUB 个点）：全部的都从这里过
    const STUB = 10, seen = new Uint8Array(X.length), ord = Array(STUB).fill(-1), kids = new Map(); for (const k of use) { const p = par[k]; if (p >= 0) { if (kids.has(p)) kids.get(p).push(k); else kids.set(p, [k]); } } { const st = [src]; while (st.length) { const k = st.pop(); if (seen[k]) continue; seen[k] = 1; id[k] = ord.length; ord.push(k); const c = kids.get(k); if (c) st.push(...c); } }
    let x = Float32Array.from(ord, (k, i) => k < 0 ? lerp(104, X[src], i / STUB) : X[k]), y = Float32Array.from(ord, (k, i) => k < 0 ? Y[src] - 8 * (1 - i / STUB) + 13 * Math.sin(i / STUB * Math.PI) : Y[k]); const up = Int32Array.from(ord, (k, i) => i <= STUB ? i - 1 : id[par[k]]), f = Int32Array.from(ord, k => k < 0 ? N : flow[k]), M = ord.length, cx = new Float32Array(M), cy = new Float32Array(M), cw = new Float32Array(M);
    for (let q = 0; q < 16; q++) { cx.fill(0); cy.fill(0); cw.fill(0); for (let i = 1; i < M; i++) { const p = up[i]; cx[p] += x[i] * f[i]; cy[p] += y[i] * f[i]; cw[p] += f[i]; } for (let i = M - 1; i > 0; i--) if (cw[i]) { cx[i] = x[i] * .4 + .6 * (x[up[i]] * .5 + cx[i] / cw[i] * .5); cy[i] = y[i] * .4 + .6 * (y[up[i]] * .5 + cy[i] / cw[i] * .5); } for (let i = 1; i < M; i++) if (cw[i]) { x[i] = cx[i]; y[i] = cy[i]; } }
    // dist 是离源头的路程。slow 是长的时候走的路程：细的走得慢，所以干流先到、细枝后满
    const dist = new Float32Array(M), slow = new Float32Array(M), lnN = Math.log(N) || 1; for (let i = 1; i < M; i++) { const e = Math.hypot(x[i] - x[up[i]], y[i] - y[up[i]]), z = 1 - Math.log(f[i]) / lnN; dist[i] = dist[up[i]] + e; slow[i] = slow[up[i]] + e * (1 + 3 * z * z); }
    // 每一段是谁家的（好几家一起走的记 -1）。最粗的几支各描一条最粗的走法。写名字的几家描自己的干流
    const band = new Int16Array(M).fill(-1), sp = new Int16Array(M).fill(-1), og = new Int16Array(M).fill(-1), bandOf = new Map(); bands.forEach((b, j) => (function w(g) { bandOf.set(g, j); g.kids.forEach(w); })(b)); G.tips.forEach((t, i) => { const b = bandOf.get(G.who[i]); for (let k = id[t]; k > 0 && band[k] < 0 && f[k] <= bands[b].n; k = up[k]) band[k] = b; });
    const next = new Int32Array(M).fill(-1); for (let i = 1; i < M; i++) { const p = up[i]; if (next[p] < 0 || f[i] > f[next[p]]) next[p] = i; } bands.forEach((b, j) => { let k = b.stem.map(q => id[q]).find(q => q > 0 && band[q] === j); if (k == null) return; for (let q = up[k]; q > 0 && band[q] === j; q = up[q]) sp[q] = j; for (; k >= 0 && f[k] >= Math.max(2, b.n * .05); k = next[k]) sp[k] = j; });
    { const fam = new Int16Array(M).fill(-1), at = new Map(); shown.forEach((g, j) => { (function w(q) { at.set(q, j); q.kids.forEach(w); })(g); g.way = 0; }); const go = (k, j) => { for (; k > 0 && fam[k] !== j && fam[k] > -2; k = up[k]) fam[k] = fam[k] === -1 ? j : -2; for (; k > 0 && fam[k] !== j; k = up[k]) fam[k] = -2; }; G.tips.forEach((t, i) => { const j = at.get(G.who[i]); go(id[t], j == null ? 99 : j); }); const head = shown.map(() => 0); for (let i = 1; i < M; i++) { const j = fam[i]; if (j >= 0 && j < 99 && fam[up[i]] !== j && f[i] > (head[j] ? f[head[j]] : 0)) head[j] = i; } head.forEach((h, j) => { shown[j].way = h ? f[h] : 0; for (let k = h, lo = h ? Math.max(2, f[h] * .12) : 0; k > 0 && fam[k] === j && f[k] >= lo; k = next[k]) og[k] = j; }); }
    const n = M - 1, F4 = () => new Float32Array(n), I2 = () => new Int16Array(n), Z = { n, x0: F4(), y0: F4(), x1: F4(), y1: F4(), d0: F4(), d1: F4(), f: new Int32Array(n), b: I2(), sp: I2(), og: I2() };
    Array.from({ length: n }, (_, i) => i + 1).sort((a, b) => f[a] - f[b]).forEach((i, q) => { const p = up[i]; Z.x0[q] = x[p]; Z.y0[q] = y[p]; Z.x1[q] = x[i]; Z.y1[q] = y[i]; Z.d0[q] = slow[p]; Z.d1[q] = slow[i]; Z.f[q] = f[i]; Z.b[q] = band[i]; Z.sp[q] = sp[i]; Z.og[q] = og[i]; });
    const road = k => { const I = []; for (let i = k; i >= 0; i = up[i]) I.push(i); I.reverse(); return { x: I.map(i => x[i]), y: I.map(i => y[i]), s: I.map(i => dist[i]), f: I.map(i => f[i]) }; };      // 一个末梢的整条路
    const T = G.tips.map((t, i) => ({ k: id[t], g: G.who[i], b: bandOf.get(G.who[i]) })), end = id[last.last], red = road(end); red.way = one.way; red.name = one.name; red.box = null;
    // 红点旁边的名字：长的时候留好的空地还挨着就用它，不挨着就在红点四周找线最少的一处
    if (last.tipTag) { const X = x[end], Y = y[end], [w, h] = last.tipTag, gapTo = q => Math.hypot(Math.max(0, q[0] - X, X - q[2]), Math.max(0, q[1] - Y, Y - q[3])); if (last.end && gapTo(last.end) < 26 && !red.x.some((a, k) => a > last.end[0] - 3 && a < last.end[2] + 3 && red.y[k] > last.end[1] - 2 && red.y[k] < last.end[3] + 2)) red.box = last.end; else { let bs = 1e9; for (const g of [12, 22, 36]) for (let i = 0; i < 16; i++) { const c = Math.cos(i * Math.PI / 8), s = Math.sin(i * Math.PI / 8), r = 1 / Math.max(Math.abs(c) / (w / 2 + g), Math.abs(s) / (h / 2 + g)), q = [X + c * r - w / 2, Y + s * r - h / 2, X + c * r + w / 2, Y + s * r + h / 2, Math.abs(c) < .35 ? 0 : Math.sign(c)]; if (q[0] < 98 || q[2] > 1822 || q[1] < 52 || q[3] > 1004) continue; let v = g * .5; for (const g of shown) if (g.box && g.box[0] < q[2] + 6 && g.box[2] > q[0] - 6 && g.box[1] < q[3] + 4 && g.box[3] > q[1] - 4) v += 400; for (let k = 1; k < M; k++) if (x[k] > q[0] - 3 && x[k] < q[2] + 3 && y[k] > q[1] - 2 && y[k] < q[3] + 2) v += 1 + Math.sqrt(f[k]); red.x.forEach((a, k) => { if (a > q[0] - 4 && a < q[2] + 4 && red.y[k] > q[1] - 4 && red.y[k] < q[3] + 4) v += 120; }); if (v < bs) { bs = v; red.box = q; } } } }
    // 红的走到哪儿报哪一层的名字：有空地写名字的，走到名字旁边再报
    red.at = [0]; one.way.forEach(g => { let s = 0; g.spot = null; if (g.box && red.x.some((v, i) => Math.hypot(Math.max(0, g.box[0] - v, v - g.box[2]), Math.max(0, g.box[1] - red.y[i], red.y[i] - g.box[3])) < 70)) { g.spot = g.box; const a = (g.box[0] + g.box[2]) / 2, b = (g.box[1] + g.box[3]) / 2; let bd = 1e9; red.s.forEach((v, i) => { const d = Math.hypot(red.x[i] - a, red.y[i] - b); if (d < bd) { bd = d; s = v; } }); } else { const k = g.stem && g.stem.length ? id[g.stem[0]] : -1; s = (k >= 0 ? dist[k] : red.at[red.at.length - 1]) + 50; } s = clamp(s, red.at[red.at.length - 1], red.s[red.s.length - 1]); red.at.push(s); });
    // 旁边没有空地的，名字挨着红线写：上下左右四处，再沿着线往前挪几步，挑不压别的名字、也不压红线的那一处
    { const taken = one.way.filter(g => g.spot).map(g => g.spot); if (red.box) taken.push(red.box); one.way.forEach((g, i) => { if (g.spot) return; const w = wide(g.name, 28); let bs = 1e9; for (const ds of [0, 36, 72, 110, 150, 200]) { const q = Math.max(0, red.s.findIndex(v => v >= Math.min(red.at[i + 1] + ds, red.s[red.s.length - 1]))), x = red.x[q], y = red.y[q]; [[x + 14, y - 62], [x + 14, y + 20], [x - 14 - w, y - 62], [x - 14 - w, y + 20]].forEach(([a, b], j) => { if (a < 98 || a + w > 1822 || b < 52 || b + 34 > 1000) return; let v = ds * .12 + j * 6; for (const T of taken) if (T[0] < a + w + 12 && T[2] > a - 12 && T[1] < b + 40 && T[3] > b - 6) v += 900; red.x.forEach((u, k) => { if (u > a - 5 && u < a + w + 5 && red.y[k] > b - 4 && red.y[k] < b + 36) v += 30; }); if (v < bs) { bs = v; g.spot = [a, b, a + w, b + 34]; } }); } if (!g.spot) g.spot = [98, 60 + i * 44, 98 + w, 94 + i * 44]; taken.push(g.spot); }); }
    const pick = (L, m, r) => { const A = L.slice().sort((a, b) => Math.atan2(y[a.k] - 700, x[a.k] - 270) - Math.atan2(y[b.k] - 700, x[b.k] - 270)), o = Array.from({ length: Math.min(m, A.length) }, (_, i) => { const lo = Math.floor(i * A.length / m), hi = Math.max(lo + 1, Math.floor((i + 1) * A.length / m)); let b = lo; for (let q = lo; q < hi; q++) if (dist[A[q].k] > dist[A[b].k]) b = q; return A[b].k; }); return mixup(o, r).map(road); }, r = GW.rng(seed + 5);
    for (let q = 0; q < n; q++) if (Z.b[q] === -1 && !red.x.includes(Z.x1[q])) Z.b[q] = -2;      // 几家一起走的里面，不通到红点的记 -2，推近的时候退下去
    // 镜头：推到这一支。试一千多个位置，挑看得见的末梢最多、不压大数和出处、名字都在屏上的那一个
    focus.i = bands.indexOf(focus); const near = shown.map((g, j) => { let d = 1e9, at = -1; if (!g.box) return d; for (let i = 1; i < M; i++) if (og[i] === j) { const e = Math.hypot(Math.max(0, g.box[0] - x[i], x[i] - g.box[2]), Math.max(0, g.box[1] - y[i], y[i] - g.box[3])); if (e < d) { d = e; at = i; } } if (at < 0) return d; const a = clamp(x[at], g.box[0], g.box[2]), b = clamp(y[at], g.box[1], g.box[3]); for (let i = 1; i < M; i++) if (f[i] > g.way * 1.6) for (let u = .1; u < .95; u += .2) if (Math.hypot(x[i] - lerp(a, x[at], u), y[i] - lerp(b, y[at], u)) < 6) return 1e9; return d; }), cand = shown.filter((g, j) => near[j] < 40 && g.way > g.n * .5), mineT = T.filter(t => t.b === focus.i), dots = []; mineT.forEach((t, i) => { if (i % 2 === 0) dots.push([x[t.k], y[t.k]]); }); const bar = []; for (let i = 0; i < M; i++) if ((band[i] < 0 && red.x.includes(x[i]) || band[i] === focus.i && f[i] > focus.n * .06) && i % 3 === 0) bar.push([x[i], y[i]]); const capF = 96 + wide(focus.name, 64) + 28 + wide(fmt(focus.n), 200, { f: 'serif', w: 300 }) + 28 + wide(D.unit || '个', 64) + 30, srcW = 96 + wide(D.from || '', 22) + 30;
    const DX = Float64Array.from(dots, q => q[0]), DY = Float64Array.from(dots, q => q[1]), BX = Float64Array.from(bar, q => q[0]), BY = Float64Array.from(bar, q => q[1]);
    const ax = Math.min(...dots.map(q => q[0])), bx = Math.max(...dots.map(q => q[0])), ay = Math.min(...dots.map(q => q[1])), by = Math.max(...dots.map(q => q[1])), inside = (q, V) => { const a = V.X(q[0]), b = V.Y(q[1]), c = V.X(q[2]), d = V.Y(q[3]); return a > 70 && c < 1850 && b > 60 && d < 1000 && !(a < capF + 10 && b < 330) && !(a < srcW && d > 970); }; let home = null, hs = -1e9, keep = [];
    for (const k of [NEAR, NEAR * 1.12, NEAR * 1.26, NEAR * 1.42, NEAR * 1.6]) for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) { const c = { x: lerp(ax, bx, i / 14), y: lerp(ay - 60, by + 60, j / 14), w: 1920 / k }, V = view(c), ox = 960 - c.x * k, oy = 540 - c.y * k; let s = 0; for (let q = 0; q < DX.length; q++) { const u = DX[q] * k + ox, v = DY[q] * k + oy; if (u < 40 || u > 1880 || v < 40 || v > 1050) continue; s += u < capF && v < 318 ? -9 : u < srcW && v > 975 ? -5 : 1; } s /= dots.length; for (let q = 0; q < BX.length; q++) { const u = BX[q] * k + ox, v = BY[q] * k + oy; if (u > 0 && u < capF + 10 && v < 330) s -= .1; if (u > 0 && u < srcW && v > 960) s -= .1; }
      let w = 0; for (const g of cand) if (inside(g.box, V)) w += .1 + .25 * g.n / focus.n; if (red.box && inside(red.box, V)) w += .5; s += w + .22 * (k / NEAR - 1); if (s > hs) { hs = s; home = c; keep = cand.filter(g => inside(g.box, V)); } }
    const S = keep; Z.og.forEach((v, i) => { if (v >= 0) Z.og[i] = S.indexOf(shown[v]); });
    return { root, N, seg: Z, bands, focus, shown: S, red, home, when: Math.max(...T.map(t => slow[t.k])), tipD: T.map(t => slow[t.k]).sort((a, b) => a - b), drops: { all: pick(T, 9, r), in: pick(T.filter(t => t.b === focus.i), 7, r) }, note: { ...G.note, more, m: M } };
  }

  // ---------- 示例数据：Epoch AI 的模型库，国家 → 机构 → 几个模型（怎么数出来的见 delta.md） ----------
  const ZH = { Alibaba: '阿里巴巴', ByteDance: '字节跳动', DeepSeek: '深度求索', Baidu: '百度', 'Ant Group': '蚂蚁集团', Moonshot: '月之暗面', Tencent: '腾讯' };
  const EPOCH = `
美国|几家合作,308;OpenAI,145;Google DeepMind,118;Google,92;Meta AI,81;Microsoft,69;Nvidia,69;Anthropic,36;Stanford University,36;IBM,28;xAI,26;Amazon,25;Massachusetts Institute of Technology (MIT),25;Google Brain,24;Microsoft Research,21;Carnegie Mellon University (CMU),20;Google Research,18;New York University (NYU),14;University of California (UC) Berkeley,14;Apple,12;AT&T,12;University of Washington,11;University of California San Diego,10;Inception Labs,9;EleutherAI,9;Nous Research,8;Runway,8;Salesforce,8;Facebook AI,8;Allen Institute for AI,7;Hume,7;ElevenLabs,7;Writer,7;Perplexity,7;Salesforce Research,7;Facebook,7;Cognition,6;Harvard University,6;University of Southern California,6;University of Texas at Austin,6;Suno,5;Adobe,5;LumaLabs,5;Hugging Face,5;Princeton University,5;Thinking Machines,4;Cartesia,4;Cursor,4;Physical Intelligence,4;Prime Intellect,4;Fish Audio,4;Voyage AI,4;Reka AI,4;Pika Labs,4;BRIA AI,4;Microsoft Research AI for Science,4;Databricks,4;Boston University,4;Bell Laboratories,4;Reve,3;Character.ai,3;Anthrogen,3;Midjourney,3;University of Missouri,3;Nexusflow,3;Playground,3;University of Maryland,3;Inflection AI,3;Adept,3;Cerebras Systems,3;Cornell University,3;University of Massachusetts Amherst,3;ASAPP,3;MetaMind Inc,3;Courant Institute of Mathematical Sciences,3;Generalist,2;Figure AI,2;1X,2;Deepgram,2;Zyphra,2;Saama,2;Rhymes AI,2;Ginkgo Bioworks,2;Johns Hopkins University,2;University of Wisconsin Madison,2;University of Pittsburgh,2;Magic,2;Abacus AI,2;Columbia University,2;NEC Laboratories,2;MosaicML,2;Together,2;Oregon State University,2;University of Rochester,2;University of California Los Angeles (UCLA),2;University of Notre Dame,2;Craiyon,2;Toyota Technological Institute at Chicago,2;Northeastern University,2;University of Michigan,2;Northwestern University,2;Xerox,2;UT Austin,2;California Institute of Technology,2;Particle,1;Canva,1;Mirendil,1;PrismML,1;Reflection,1;Periodic Labs,1;TypeSafe.ai,1;Arcee AI,1;Resemble AI,1;FutureHouse,1;Marin,1;Chan Zuckerberg Initiative,1;Cisco,1;CassetteAI,1;Hedra AI,1;Poolside,1;Earth Species Project,1;Recursion Pharmaceuticals,1;Genmo,1;Chai discovery,1;Regeneron,1;Pennsylvania State University,1;Liquid,1;YDS Pharmatech,1;Shape Therapeutics,1;University of Florida,1;George Washington University,1;University of Virginia,1;Harmonic,1;University of Central Florida,1;Yale School of Public Health,1;Kansas State University,1;Virginia Tech (Virginia Polytechnic Institute and State University),1;Equall.ai,1;Gray Swan,1;310.ai,1;Verily Research,1;Factory,1;IBM Research,1;Nixtla,1;DeepOrigin,1;Snowflake,1;Georgia Institute of Technology,1;Covariant,1;Duke University,1;Ultralytics,1;Google Cloud,1;TensorTour,1;Intel Labs,1;Ohio State University,1;University of Delaware,1;Pinterest,1;OpenLM Research,1;Texas A&M,1;Collaborations Pharmaceuticals,1;X-Mechanics,1;Indiana University Bloomington,1;MIT-IBM Watson AI Lab,1;West Virginia University,1;Capital One,1;Jane Street,1;LinkedIn,1;Google AI,1;Twitter,1;UC Irvine,1;Baidu Research - Silicon Valley AI Lab,1;Netflix,1;Yahoo Research,1;Brown University,1;University of Minnesota,1;University of Pennsylvania,1;National Cancer Institute,1;Science Applications International Corporation / SAIC,1;University of Kansas,1;Purdue University,1;Cornell Aeronautical Laboratory,1;Sandia Corporation,1;Institute for Advanced Study,1
中国|几家合作,197;Alibaba,125;ByteDance,53;DeepSeek,37;Baidu,21;Ant Group,20;MiniMax,18;Moonshot,15;Beijing Academy of Artificial Intelligence / BAAI,14;Xiaomi Corp,13;Tencent,13;Z.ai (Zhipu AI),13;Kuaishou Technology,12;Kunlun Inc.,12;Tsinghua University,12;KE Holdings Inc. (“Beike”),12;StepFun,11;China Telecom,11;SenseTime,10;Baichuan,8;01.AI,8;Shanghai AI Lab,7;Langboat,7;360 Security Technology,6;Chinese University of Hong Kong (CUHK),6;Huawei,5;iFlytek,5;Yayi (Wenge),5;Inspur,5;Peking University,5;HiDream,4;Harbin Institute of Technology,4;Microsoft Research Asia,4;West Lake Xinchen / Xinchen AI / 西湖心辰（杭州）科技有限公司,4;vivo AI lab,4;DP Technology,4;Lenovo,3;China Unicom,3;Alibaba DAMO Academy,3;Megvii Inc,3;台湾地区科技主管部门,3;EFFYIC (识因智能),3;台湾大学,3;Meituan Inc,2;OpenBMB (Open Lab for Big Model Base),2;ZTE,2;Beijing 58 Information Technology,2;4Paradigm,2;Hunan University,2;Mianbi Intelligence,2;NIO,2;SoundAI,2;China Mobile,2;Nanbeige LLM Lab,2;CausalLM,2;Zhejiang University (ZJU),2;NetEase,2;Fudan University,2;Huawei Noah's Ark Lab,2;Lenovo Research,2;Chinese Academy of Sciences,2;Rednote,1;PixVerse AI,1;Guangzhou Lingju Information Technology Co Ltd.,1;Foxconn,1;Shanghai Jiao Tong University,1;Suzhou Jueqing Diyu Intelligent Technology,1;CreditEase,1;ShengShu,1;Zhijiang Lab,1;Shandong University,1;Hong Kong Polytechnic University,1;Shanghai Ocean University,1;Northeastern University (China),1;Nanjing Agricultural University,1;Soochow University,1;Beijing University of Chemical Technology,1;Dahan Software / Hanweb,1;Sichuan University,1;Moore Threads,1;Beijing Weimeng Chuangke Network Technology,1;Hong Kong University of Science and Technology (HKUST),1;Westlake University,1;Beijing Institute of Technology,1;Zhuhai Wujiefangzhou Intelligent Technology,1;Beijing Bitauto Interactive Advertising Company Limited,1;Chengdu University of Traditional Chinese Medicine,1;Weitu AI,1;Zhuoshi Technology,1;Hisense,1;Rock AI / Shanghai Stonehill Technology,1;Tianjin Medical University,1;Shenzhen Honor Software Technology,1;Geely Automobile Research Institute (Ningbo) Company,1;Zhujian Intelligence,1;Transwarp Technology,1;Oppo Mobile Telecommunications,1;Zhuiyi Technology,1;Mobvoi,1;Beijing Zhizhe Tianxia Technology,1;ShanghaiTech University,1;DeepLang AI,1;Dahua Technology,1;Peng Cheng Laboratory,1;Tigerobo,1;TAL Education Group (Xueersi),1;Renmin University of China,1;K.D. Feddersen (KDF),1;JD.com,1;FlagAlpha,1;Unisound,1;Du Xiaoman,1;National Supercomputer Center in Tianjin,1;CloudWalk Technology,1;WeChat AI,1;Henan University,1;Zhengzhou University,1;Insilico Medicine AI,1;Tongji University,1;Nanjing University,1;IDEA CCNL,1;University of Electronic Science and Technology of China,1;Beihang University,1;新竹交通大学,1
多国合作|中国＋美国,86;法国＋美国,75;加拿大＋美国,40;美国＋英国,35;中国＋新加坡,18;德国＋美国,16;以色列＋美国,15;中国＋加拿大,11;瑞士＋美国,10;中国＋英国,8;加拿大＋英国,8;印度＋美国＋英国＋荷兰,8;德国＋瑞士,7;日本＋美国,6;美国＋韩国,6;没写哪几国,6;捷克＋美国,6;中国＋新加坡＋美国,5;印度＋美国,5;美国＋阿联酋,5;中国＋澳大利亚,5;中国＋德国＋美国＋韩国,5;瑞士＋美国＋英国,4;以色列＋法国＋美国,4;美国＋芬兰,4;加拿大＋美国＋英国,4;德国＋英国,4;美国＋西班牙,4;中国＋澳大利亚＋美国,3;中国＋澳大利亚＋英国,3;中国＋德国＋英国,3;奥地利＋美国,3;新加坡＋美国,2;冰岛＋德国＋美国,2;加拿大＋德国,2;中国＋加拿大＋波兰＋美国＋英国,2;瑞典＋英国,2;加拿大＋法国,2;德国＋法国＋美国,2;沙特阿拉伯＋瑞典,2;法国＋荷兰,2;中国＋美国＋西班牙,2;中国＋日本,2;芬兰等,2;德国＋瑞士＋美国＋英国,2;加拿大＋德国＋美国,2;中国＋加拿大＋美国,2;法国＋美国＋英国,2;中国＋瑞士,2;法国＋美国＋越南,2;加拿大＋法国＋美国,2;澳大利亚＋美国,2;中国＋美国＋英国,2;中国＋法国＋美国,2;乌克兰＋波兰,1;希腊＋美国＋英国,1;加拿大＋瑞士＋美国,1;保加利亚＋瑞士,1;加拿大＋新加坡＋美国,1;法国＋美国＋西班牙,1;印度＋印度尼西亚＋新加坡,1;法国＋瑞典,1;沙特阿拉伯＋美国＋韩国,1;中国＋美国＋阿联酋,1;卢森堡＋德国＋英国＋韩国,1;中国＋加拿大＋美国＋英国,1;加拿大＋日本,1;德国＋荷兰,1;中国＋阿联酋,1;法国＋瑞士＋美国,1;新加坡＋美国＋英国,1;加拿大＋澳大利亚＋美国＋英国,1;美国＋越南,1;中国＋德国,1;意大利＋美国,1;中国＋新加坡＋日本,1;瑞典＋美国＋英国,1;美国＋西班牙＋韩国,1;德国＋美国＋韩国,1;丹麦＋加拿大＋德国＋法国＋瑞典＋美国＋英国,1;克罗地亚＋新加坡,1;印度＋意大利＋美国,1;中国＋瑞典＋美国＋英国,1;德国＋美国＋英国＋西班牙,1;美国＋英国＋韩国,1;以色列＋德国＋美国,1;法国＋美国＋英国＋韩国,1;以色列＋加拿大＋印度＋德国＋新加坡＋澳大利亚＋瑞典＋美国＋英国＋荷兰＋西班牙,1;德国＋美国＋英国,1;中国＋新加坡＋澳大利亚＋美国,1;德国＋英国＋西班牙,1;美国等,1;中国＋奥地利＋意大利＋瑞士＋美国＋英国,1;美国＋荷兰,1;丹麦＋瑞典＋瑞士＋美国＋英国,1;中国＋瑞士＋美国,1;奥地利＋瑞士,1;英国＋葡萄牙,1;沙特阿拉伯＋瑞士,1;新西兰＋波兰＋美国,1;瑞典＋立陶宛,1;中国＋以色列＋美国＋英国,1;中国＋加拿大＋法国＋美国,1;德国＋意大利,1;奥地利＋挪威,1;瑞士＋韩国,1;瑞士＋英国,1;比利时＋美国,1;丹麦＋阿根廷＋马来西亚,1;爱尔兰＋美国,1;加拿大＋波兰,1;中国＋新加坡＋澳大利亚,1;波兰＋美国,1;加拿大＋捷克,1;伊朗＋比利时＋法国,1;奥地利＋英国,1;以色列＋加拿大＋美国,1;中国＋爱尔兰,1;加拿大＋美国＋荷兰,1;加拿大＋芬兰,1;法国＋荷兰＋阿根廷,1;意大利＋荷兰,1;加拿大＋新加坡,1;丹麦＋英国,1
英国|DeepMind,45;Stability AI,25;几家合作,16;University of Oxford,12;University of Edinburgh,8;University College London (UCL),5;Wayve,4;InstaDeep,3;Darktrace,2;Recraft,2;Peptone,2;Speechmatics,2;University of Sheffield,2;University of Cambridge,2;University of Warwick,2;Veed,1;Intelligent Internet,1;FASHN AI,1;Ruliad,1;Haiper,1;Huddersfield University,1;Cosine,1;University of Exeter,1;Basecamp Research,1;Imperial College London,1;Refact AI,1;University of Manchester,1;University of Sussex,1;Alan Turing Institute,1;University of London,1
国家未注明|机构未注明,64;OpenEvidence,4;Humans& (Humans and),3;hexgrad,2;AssemblyAI,2;Ricursive Intelligence,1;Amazon Web Services (AWS),1;Deep Cogito,1;LMMs-Lab,1;Caldera AI,1
韩国|LG AI Research,17;几家合作,13;NAVER,7;SK Telecom,6;Upstage,5;Samsung,5;Korea Advanced Institute of Science and Technology (KAIST),5;NCSOFT,3;Trillion Labs,2;Kakao,2;Konan Technology,2;KT,2;Seoul National University,2;Motif Technologies,1;NC AI,1;Samsung SAIT AI Lab,1;Jeonbuk National University,1;SaltLux,1;LG,1;Soongsil University,1
加拿大|University of Toronto,30;University of Montreal / Université de Montréal,13;Cohere,10;几家合作,8;Ideogram,4;Moonvalley,2;DeepGenomics,2;Cohere Labs (formerly Cohere for AI),2;HEC Montreal,1;Carleton University,1;York University,1;Pragmatic Theory Inc.,1;McGill University,1
法国|Mistral AI,44;几家合作,6;LightOn,5;PleIAs,4;INRIA,3;École des Ponts ParisTech,1;Université Paris-Est,1;Collège de France,1;Xerox Research Centre Europe (XRCE),1;EURECOM,1
德国|Black Forest Labs,9;几家合作,9;Technical University of Munich,5;Aleph Alpha,4;Saarland University,4;University of Freiburg,3;Ludwig Maximilian University of Munich,3;University of Bonn,3;Heidelberg University,2;RWTH Aachen University,2;DeepL,1;Max Planck Institute of Biochemistry,1;LAION,1;University of Bayreuth,1;Ulm University,1;TU Darmstadt,1;Fraunhofer Heinrich Hertz Institute,1;Max Planck Institute for Intelligent Systems,1;University of Lubeck,1;University of Erlangen - Nuremburg,1
日本|几家合作,14;NTT Communication Science Laboratories,5;Tokyo Institute of Technology,4;Preferred Networks Inc,3;rinna,3;CyberAgent,2;NHK Broadcasting Science Research Laboratories,2;Softbank,1;Hokkaido University,1;NEC Corporation,1;KARAKURI Inc.,1;Lightblue,1;Elyza,1;Stockmark,1;LINE Corporation,1;Matsuo Lab,1;AI inside,1;Abeja,1;Waseda University,1;Advanced Telecommunications Research Institute,1;Biological Cybernetics,1;University of Tokyo,1;Tokyo Medical and Dental University,1
俄罗斯|Sber,12;Yandex,8;几家合作,7;T-Bank,3;Samsung R&D Institute Russia,2;MTS,1
瑞士|几家合作,13;IDSIA,7;Ecole Polytechnique F´ed´erale de Lausanne (EPFL),3;ETH Zurich,2;IDIAP,2;University of Geneva,1
新加坡|AI Singapore,9;几家合作,3;National University of Singapore,3;Nanyang Technological University,2;Singapore University of Technology & Design,2;Sapient Intelligence,1;OpenProtein.ai,1;Jenni,1
以色列|AI21 Labs,8;Lightricks,4;Deci AI,3;Ben-Gurion University,3;Bar-Ilan University,1;Technion - Israel Institute of Technology,1;Ben-Gurion University of the Negev,1
泰国|Typhoon / SCB 10X,9;几家合作,4
阿联酋|Technology Innovation Institute,8;几家合作,2
意大利|University of Siena,5;University of Bologna,1;Sapienza Università di Roma,1;University of Genoa,1
沙特阿拉伯|Saudi Data and Artificial Intelligence Authority,4;Saudi Aramco,1;King Abdullah University of Science and Technology (KAUST),1;几家合作,1;Drahim,1
澳大利亚|Leonardo AI,2;Harrison.ai,1;Cerenaut,1;Murdoch University,1;University of Technology Sydney,1;几家合作,1
印度|Sarvam,2;Indraprastha Institute of Information Technology Delhi,1;Indian Institute of Science Education and Research,1;Indian Institute of Technology Delhi,1;University of Hyderabad,1;Indian Statistical Institute,1
荷兰|Eindhoven University of Technology,3;几家合作,2;Utrecht University,1;University of Amsterdam,1
波兰|几家合作,2;Papla Media,1;Warsaw University,1
瑞典|几家合作,3;AI Sweden,1
奥地利|Institute of Science and Technology Austria (ISTA),3;Johannes Kepler University Linz,1
黎巴嫩|American University of Beirut,4
比利时|ESAT - PSI,2;Ghent University,2
丹麦|几家合作,2;Aarhus university,1
西班牙|几家合作,2;Complutense University of Madrid,1
芬兰|几家合作,1;Helsinki University of Technology,1
伊朗|Isfahan University of Technology,1
匈牙利|Hungarian Research Centre for Linguistics,1
希腊|Aristotle University of Thessaloniki,1
墨西哥|Instituto de Ciencias Aplicadas y Technologia,1
克罗地亚|University of Zagreb,1
新西兰|University of Canterbury,1`;
  function epoch() {
    const leaves = []; let one = 0; for (const l of EPOCH.trim().split('\n')) { const [c, s] = l.split('|'); for (const q of s.split(';')) { const i = q.lastIndexOf(','), o = q.slice(0, i), n = +q.slice(i + 1), path = [c, c === '中国' && ZH[o] || o]; if (c === '中国' && o === 'DeepSeek') { one = leaves.length; leaves.push({ path, n: 1, name: 'DeepSeek-R1' }, { path, n: n - 1 }); } else leaves.push({ path, n }); } }
    return { root: 'AI 模型库', leaves, one, rest: '其余和未注明', unit: '个模型', mark: '一个末梢＝一个模型', from: 'Epoch AI，AI 模型数据库，2026 年，CC BY 4.0' };
  }

  // ---------- 把数据理成一棵树，缺什么当场说 ----------
  function tree(D) {
    const L = D && D.leaves; if (!Array.isArray(L) || !L.length) fail("没有数据。要给 leaves: [{ path: ['第一层', '第二层'], n: 几个 }, …]"); const root = { name: D.root || '全部', n: 0, own: 0, kids: [], at: new Map() }; let one = null;
    L.forEach((v, i) => { const P = v.path; if (!Array.isArray(P) || !P.length || P.length > 3 || P.some(s => s == null || s === '')) fail(`第 ${i + 1} 条的 path 要写一到三层名字`); const n = v.n == null ? 1 : v.n; if (!(Number.isInteger(n) && n > 0)) fail(`第 ${i + 1} 条的 n 是 ${v.n}，要是 1、2、3 这样的数`);
      let g = root; g.n += n; const way = []; for (const s of P) { let k = g.at.get(s); if (!k) { k = { name: String(s), n: 0, own: 0, kids: [], at: new Map() }; g.at.set(s, k); g.kids.push(k); } k.n += n; g = k; way.push(k); } g.own += n; if (i === (D.one || 0)) one = { way, name: v.name == null ? '' : String(v.name) }; });
    if (!one) fail(`one 写的是第 ${D.one} 条，数据里没有`); if (root.n > MOST) fail(`一共 ${fmt(root.n)} 个末梢，超过 ${fmt(MOST)} 个线就挤成一片了：先几个并成一个，单位也跟着改`);
    (function w(g) { if (!g.kids.length) g.own = 0; g.kids.sort((a, b) => b.n - a.n); g.kids.forEach(w); })(root); one.way.forEach(g => { g.red = true; }); return { root, one };
  }

  const KEEP = [];                                                       // 同一份数据、同一组参数，长一次就够
  const LANDS = [7, 36, 76, 200, 82, 175, 108, 47, 43, 48, 133, 15], LEAD = 420, LAP = 18000, HOLD = 1100, DROPS = 9;

  // 长出来的不一定好认：名字写不下几个、红的那一条绕了远路，就换一块地再长一次，留好认的那一次
  function best(D, P, seed, fw) {
    let G = null, s = -1e9; for (let q = 0, used = 0; q < 2 && used < 3; q++) {
      const g = plan(D, P, seed + q * 5003, fw), R = g.red, m = R.x.length - 1, far = R.s[m] / Math.max(1, Math.hypot(R.x[m] - R.x[0], R.y[m] - R.y[0])), want = Math.min(3, g.focus.kids.filter(k => k.n >= 8).length), miss = g.bands.filter(b => !b.box).length, v = Math.min(want, g.shown.length) - 2 * miss - (far > 1.45 ? 2 : 0); used += g.note.more;
      if (v > s) { s = v; G = g; } if (v >= want || g.N > 4000) break; }
    return G; }

  GW.field('delta', {
    zh: '分岔', en: 'River delta', face: 'black',
    says: '一样东西一层一层分成很多份，哪一支最粗，最后散成多少个',
    mark: '一个末梢＝一个（一件、一个模型）。一段线多粗＝有几个从这里过',
    data: "{ root: '全部', leaves: [{ path: ['第一层', '第二层'], n: 几个, name }], one: 红的是第几条, rest, unit, from }　一到三层。末梢一共 5,000 个以内",
    nums: ['leaves.*.n', 'one'],
    params: {
      top: { v: 3, min: 1, max: 4, step: 1, zh: '最粗的几支单独写名字', u: '支', kind: 'data' },
      rough: { v: 1.8, min: .4, max: 3, step: .1, zh: '地起伏多大', u: '', kind: 'look' },
      bend: { v: 1, min: .75, max: 1.7, step: .05, zh: '一个弯多大', u: '倍', kind: 'look' },
      gap: { v: 17, min: 8, max: 22, step: .5, zh: '末梢最多隔多开', u: '像素', kind: 'look' },
      open: { v: 200, min: 120, max: 230, step: 5, zh: '张多开', u: '度', kind: 'look' },
      thick: { v: 20, min: 9, max: 32, step: 1, zh: '源头那一段多粗', u: '像素', kind: 'look' },
      land: { v: 1, min: 1, max: 12, step: 1, zh: '换一块地', u: '号', kind: 'look' },
      dim: { v: .4, min: .15, max: .8, step: .05, zh: '没点到的留多亮（0—1）', u: '', kind: 'look' },
      grow: { v: 7600, min: 4000, max: 13000, step: 200, zh: '全部长完用多久', u: '毫秒', kind: 'time' },
    },
    notData: ['线往哪儿弯、落在哪儿：在一块随机起伏的地上找最省力的路，长出来的', '谁在上、谁在下，末梢之间隔多开', '名字旁边空出来的那一块：是给字留的', '几支还没分开的那一段：粗细是它们加起来', '不到 8 个的几家挨着站，合用一条小干流', '细线画得暗、粗线画得亮。不到 1 像素的画成 1 像素', '长的时候细线走得慢，所以干流先到', '红的那一条画粗一点，只为找得到', '停住以后往外走的亮点：走的路是真的，几颗、多快不是'],
    sample: () => epoch(),
    build(S, P, D) {
      const { M, text, num, col } = S, unit = D.unit || '个', fw = (s, z, o) => S.width(s, z, o), seed = Math.floor(S.rng() * 1e5) + ((LANDS[P.land - 1] || P.land) + 47) * 7919, key = JSON.stringify([P.top, P.rough, P.bend, P.gap, P.open, seed]);
      let G = KEEP.find(k => k.D === D && k.key === key); if (!G) { G = best(D, P, seed, fw); G.D = D; G.key = key; KEEP.unshift(G); KEEP.length = Math.min(KEEP.length, 8); }
      const { N, seg: Z, bands, focus, shown, red, when: far, tipD, drops } = G, n = Z.n;
      // ---- 粗细、浓淡、几时长到 ----
      const K0 = P.thick / Math.sqrt(N), wid = new Float32Array(n), lum = new Float32Array(n), t0 = new Float32Array(n), t1 = new Float32Array(n);
      const GT = Float32Array.from({ length: 501 }, (_, i) => { const u = i / 500; return far * (.4 * u + .6 * u * u * (3 - 2 * u)); }), when = d => { let a = 0, b = 500; while (b - a > 1) { const m = (a + b) >> 1; if (GT[m] <= d) a = m; else b = m; } return LEAD + P.grow * (a + clamp((d - GT[a]) / Math.max(1e-6, GT[b] - GT[a]))) / 500; };
      for (let i = 0; i < n; i++) { const w = K0 * Math.sqrt(Z.f[i]); wid[i] = Math.max(1, w); lum[i] = .3 + .54 * Math.pow(Math.log(Z.f[i]) / Math.log(N), .9); t0[i] = when(Z.d0[i]); t1[i] = when(Z.d1[i]); } const tipT = tipD.map(when), DONE = LEAD + P.grow;
      const PAL = Array.from({ length: 65 }, (_, i) => GW.mix(col.bg, col.fg, i / 64)), shade = v => PAL[v >= 1 ? 64 : v <= 0 ? 0 : Math.round(v * 64)], count = t => { let a = 0, b = tipT.length; while (a < b) { const m = (a + b) >> 1; if (tipT[m] <= t) a = m + 1; else b = m; } return a; };
      const FULL = { x: 960, y: 540, w: 1920 }, HOME = G.home, IN = zoom(FULL, HOME);
      // ---- 画整棵：镜头 c。长到第 g 毫秒。light(i) 这一段多亮 ----
      function river(c, g, light) {
        const V = view(c), k = V.k, ks = Math.pow(k, .6); for (let i = 0; i < n; i++) {
          if (g <= t0[i]) continue; let x0 = (Z.x0[i] - c.x) * k + 960, y0 = (Z.y0[i] - c.y) * k + 540, x1 = (Z.x1[i] - c.x) * k + 960, y1 = (Z.y1[i] - c.y) * k + 540; if ((x0 < -20 && x1 < -20) || (x0 > 1940 && x1 > 1940) || (y0 < -20 && y1 < -20) || (y0 > 1100 && y1 > 1100)) continue;
          if (g < t1[i]) { const u = (g - t0[i]) / (t1[i] - t0[i]); x1 = x0 + (x1 - x0) * u; y1 = y0 + (y1 - y0) * u; } let a = light(i); const old = g - t1[i]; if (old < 1900) { const y = 1 - smooth(150, 1900, old); a += (Math.max(a, .92) - a) * y; } if (a > .012) M.line(x0, y0, x1, y1, wid[i] * ks, 1, shade(a)); } }
      // 红的那一条：从源头画到第 s 像素。head 前头那颗亮点多大
      function thread(c, s, head) { const V = view(c), ks = Math.sqrt(V.k), R = red, w = 3 * ks; let i = 1; for (; i < R.s.length && R.s[i] <= s; i++) M.line(V.X(R.x[i - 1]), V.Y(R.y[i - 1]), V.X(R.x[i]), V.Y(R.y[i]), w, 1, col.hot); const [x, y] = on(R, s); if (i > 1 || s > 0) M.line(V.X(R.x[i - 1]), V.Y(R.y[i - 1]), V.X(x), V.Y(y), w, 1, col.hot); if (head > 0) M.dot(V.X(x), V.Y(y), head * ks, 1, col.hot); }
      const on = (R, s) => { const L = R.s, m = L.length; if (s <= 0) return [R.x[0], R.y[0], 0]; if (s >= L[m - 1]) return [R.x[m - 1], R.y[m - 1], m - 1]; let a = 0, b = m - 1; while (b - a > 1) { const q = (a + b) >> 1; if (L[q] <= s) a = q; else b = q; } const u = (s - L[a]) / (L[b] - L[a]); return [lerp(R.x[a], R.x[b], u), lerp(R.y[a], R.y[b], u), b]; };
      // 亮点沿着路往外走：每一颗走的是一个末梢的整条路
      function beads(c, set, w, amp) { if (w <= 0 || amp <= 0) return; const V = view(c), ks = Math.pow(V.k, .6); set.forEach((R, j) => { const u = w / LAP - j / set.length; if (u < 0) return; const v = u % 1 / .72; if (v > 1) return; const s = v * R.s[R.s.length - 1], a = amp * smooth(0, .05, v) * (1 - smooth(.96, 1, v)); if (a <= 0) return; let p = null; for (let q = -11; q <= 11; q++) { const [x, y, i] = on(R, s + q * 1.8 * ks / V.k), X = V.X(x), Y = V.Y(y), g = 2.7 * a * Math.exp(-q * q / 26); if (p && g > .06) M.line(p[0], p[1], X, Y, (Math.max(1, K0 * Math.sqrt(R.f[i])) + 2 * g) * ks, 1, shade(lerp(.3 + .54 * Math.pow(Math.log(R.f[i]) / Math.log(N), .9), 1, Math.min(1, g / 1.1)))); p = [X, Y]; } }); }

      // ---- 时间 ----
      const L = red.s[red.s.length - 1], legs = [0, ...red.at.slice(1), L].map((v, i, A) => i ? Math.max(v, A[i - 1]) : v), go = []; { let t = 700; for (let i = 1; i < legs.length; i++) { const d = 420 + (legs[i] - legs[i - 1]) * 1.75; go.push([t, t + d, legs[i - 1], legs[i]]); t += d + 260; } } const B0 = go[go.length - 1][1] + 1500, walk = t => { let s = 0; for (const [a, b, p, q] of go) if (t >= a) s = lerp(p, q, run(seg(t, a, b), .35)); return s; };
      const B1 = DONE + HOLD, STEP2 = 1000, B2 = 700 + bands.length * STEP2 + 1000, PULL = 3000, B3 = 300 + PULL + shown.length * 260 + 1300, order = bands.map((_, i) => i).sort((a, b) => bands[b].n - bands[a].n), turn = order.map((_, i) => order.indexOf(i));
      const beats = [{ ms: B0, zh: '认住一条：从源头走到一个末梢' }, { ms: B1, zh: '全部长出来', loop: true }, { ms: B2, zh: '哪一支最粗', loop: true }]; if (bands.length > 1 && focus.kids.length > 1) beats.push({ ms: B3, zh: `只看${focus.name}这一支`, loop: true });
      const lit = (j, t) => smooth(600 + turn[j] * STEP2, 1200 + turn[j] * STEP2, t), fade = t => smooth(0, 900, t);
      const light1 = i => lum[i], light2 = t => { const f = lerp(1, P.dim, fade(t)), U = bands.map((_, j) => lit(j, t)); return i => { const a = lum[i] * f, j = Z.sp[i]; return j < 0 ? (Z.b[i] < 0 ? lerp(lum[i], .95, fade(t)) : a) : a + (Math.max(.95, a) - a) * U[j]; }; };
      const light3 = (t, from) => { const old = light2(from), u = fade(t), U = shown.map((_, j) => smooth(300 + PULL * .8 + j * 260, 800 + PULL * .8 + j * 260, t)); return i => { const a = Z.b[i] === focus.i || Z.b[i] === -1 ? lum[i] * .95 : 0, v = lerp(old(i), a, u), j = Z.og[i]; return j < 0 ? v : v + (Math.max(.95, v) - v) * U[j]; }; };
      const mark = D.mark || `一个末梢＝一${unit}`, big = (t, a) => { if (!t || a <= 0) return; num(fmt(t), unit, 96, 250, 200, { a }); text(mark, 96, 322, 28, { a, c: S.c.sub }); };
      const tag = (g, a, full) => { const q = g.box; if (!q || a <= 0) return; text(g.name, q[0], q[1] + 24, 28, { a, c: full ? S.c.sub : null, halo: q[4] ? 6 : 0 }); if (full) text(fmt(g.n), q[0] - 2, q[1] + 84, 64, { f: 'serif', w: 300, a, halo: q[4] ? 6 : 0 }); };
      const tipName = (c, a) => { const q = red.box, V = view(c); if (q && red.name && a > 0) text(red.name, V.X(q[4] < 0 ? q[2] : q[4] > 0 ? q[0] : (q[0] + q[2]) / 2), V.Y((q[1] + q[3]) / 2) + 10, 28, { a, al: q[4] < 0 ? 'right' : q[4] > 0 ? 'left' : 'mid', c: col.hot }); };
      return {
        beats,
        frame(b, t, from) {
          const at = q => q === b ? t : q === b - 1 ? from : S.froms[q + 1] != null ? S.froms[q + 1] : beats[q].ms; let src = 1;
          const grown = b === 0 ? 0 : b === 1 ? t : at(1) + (b === 2 ? t : at(2) + t) * 2.4, past = b === 0 ? 0 : b === 1 ? t : 1e9, s = b === 0 ? walk(t) : lerp(walk(at(0)), L, smooth(0, 500, past)), over = b > 0 && at(b - 1) > beats[b - 1].ms ? at(b - 1) - beats[b - 1].ms : 0;
          if (b === 0) { thread(FULL, s, t < 300 ? 0 : lerp(0, 6, smooth(300, 700, t))); text(G.root.name, 96, red.y[0] - 34, 28, { a: smooth(300, 800, t), c: S.c.sub }); red.way.forEach((g, i) => { const a0 = go[Math.min(i, go.length - 1)][1] - 260; tag({ ...g, box: g.spot }, smooth(a0, a0 + 500, t), false); }); tipName(FULL, smooth(go[go.length - 1][1], go[go.length - 1][1] + 500, t)); src = smooth(300, 900, t); }
          if (b === 1) { river(FULL, grown, light1); beads(FULL, drops.all, t - beats[1].ms, 1); thread(FULL, s, 6); big(count(t), smooth(LEAD, LEAD + 500, t)); }
          if (b === 2) { river(FULL, grown, light2(t)); beads(FULL, drops.all, over ? over + t : t - beats[2].ms, over ? Math.max(1 - smooth(0, 700, t), 0) : 1); if (over && t > beats[2].ms) beads(FULL, drops.all, t - beats[2].ms, 1); thread(FULL, s, 6); big(count(grown), smooth(LEAD, LEAD + 500, grown)); bands.forEach((g, j) => tag(g, lit(j, t), true)); }
          if (b === 3) { const c = IN(run(seg(t, 300, 300 + PULL), .35)); river(c, grown, light3(t, from)); if (over) beads(c, drops.all, over + t, 1 - smooth(0, 700, t)); beads(c, drops.in, t - beats[3].ms, 1); thread(c, s, 6);
            const V = view(c), a = smooth(300 + PULL * .6, 300 + PULL * .6 + 600, t); num(fmt(focus.n), unit, 96, 250, 200, { a, pre: focus.name }); shown.forEach((g, j) => { const q = g.box, u = smooth(300 + PULL * .8 + j * 260, 800 + PULL * .8 + j * 260, t), x = V.X(q[0]), y = V.Y((q[1] + q[3]) / 2) + 13; if (u > 0) { const w = text(g.name, x, y, 28, { a: u, c: S.c.sub }); text(fmt(g.n), x + w + 12, y, 40, { f: 'serif', w: 300, a: u }); } }); tipName(c, smooth(300 + PULL * .8, 900 + PULL * .8, t)); }
          S.source(D.from, src);
        },
        cues: b => b === 0 ? [...go.map((v, i) => [v[1], i === go.length - 1 ? 'bell' : 'pluck', i === go.length - 1 ? { p: 7, v: .3, d: 3.4 } : { p: 7 + i * 2, v: .26 }])]
          : b === 1 ? [[LEAD, 'whoosh', { up: 1, d: P.grow / 1000 * .8, v: .22 }], [LEAD + P.grow * .12, 'rain', { d: P.grow / 1000 * .86, n: 420, f0: .25, f1: 1.6, p0: 7, p1: 15, v: .3 }], [DONE, 'bell', { p: 2, v: .22, d: 4 }]]
            : b === 2 ? order.map((j, i) => [900 + i * STEP2, 'thud', { v: .4 * Math.sqrt(bands[j].n / bands[order[0]].n) + .06 }]) : [[300, 'whoosh', { d: PULL / 1000 * .8, v: .28 }], ...shown.map((g, j) => [450 + PULL * .8 + j * 260, 'pluck', { p: 12 - j, v: .2 }])],
      };
    },
  });
})();
