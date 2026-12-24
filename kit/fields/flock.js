/* 群飞　单个看不出，合起来才看得出。
   每一笔当一只鸟，最多看身边 7 只（先碰到的 7 只，不保证是最近的 7 只），守三条规则：分开、对齐、靠拢（Reynolds 1987）。飞够了落下来，成一张图。再推近，挑出一笔。
   飞是真的在算：一步 1/60 秒（九千笔以上 1/30 秒），算过的每半秒存一份，所以跳到哪一刻都算得出同一张画。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, few, fmt, zoom, view } = GW;
  const K7 = 7, LOOK = 26, BX = 1300, BY = 760, BZ = 520;                      // 看几只邻居、最多查几只。盒子多大
  const N0 = 3600, MOST = 24000, ROOST = [600, 225, 180], WIDE = [680, 240, 240];                      // 3,600 笔时巢上方那片天的三个半径。笔多了照立方根放大，放到 WIDE 为止，再大就出屏、压到字
  const fail = s => { throw new Error('群飞（flock）：' + s); };
  // ---------- 一群 ----------
  function Flock(n, M, seed) {
    const CELL = Math.max(30, M.sep * 1.75), GX = Math.ceil(2 * BX / CELL), GY = Math.ceil(2 * BY / CELL), GZ = Math.ceil(2 * BZ / CELL), NC = GX * GY * GZ, L = GX * GY;
    const P = new Float32Array(n * 3), V = new Float32Array(n * 3), NV = new Float32Array(n * 3), SP = new Float32Array(n * 3), SV = new Float32Array(n * 3), cell = new Int32Array(n), start = new Int32Array(NC + 1), cur = new Int32Array(NC + 1), ord = new Int32Array(n), DN = new Float32Array(NC), D2 = new Float32Array(NC), [RA, RB, RC] = ROOST.map((v, i) => Math.min(v * Math.cbrt(n / N0), WIDE[i])), many = n > N0; let T = 0;
    const OFF = []; for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) OFF.push([Math.abs(x) + Math.abs(y) + Math.abs(z), x + y * GX + z * L]); OFF.sort((a, b) => a[0] - b[0]);
    const r = GW.rng(seed); for (let i = 0; i < n; i++) { const a = r() * 6.2832, z = r() * 2 - 1, q = Math.sqrt(1 - z * z), R = 30 * Math.cbrt(r()); P[i * 3] = R * q * Math.cos(a); P[i * 3 + 1] = R * q * Math.sin(a) - 10; P[i * 3 + 2] = R * z; const b = r() * 6.2832, zz = r() * 2 - 1, qq = Math.sqrt(1 - zz * zz), sp = 120 + 520 * r(); V[i * 3] = qq * Math.cos(b) * sp; V[i * 3 + 1] = qq * Math.sin(b) * sp; V[i * 3 + 2] = zz * sp * .6; }
    function step(dt, wS, wA, wC, home) {
      T += dt; start.fill(0);
      for (let i = 0; i < n; i++) { const x = clamp(Math.floor((P[i * 3] + BX) / CELL), 1, GX - 2), y = clamp(Math.floor((P[i * 3 + 1] + BY) / CELL), 1, GY - 2), z = clamp(Math.floor((P[i * 3 + 2] + BZ) / CELL), 1, GZ - 2), c = x + y * GX + z * L; cell[i] = c; start[c + 1]++; }
      for (let c = 0; c < NC; c++) start[c + 1] += start[c]; cur.set(start); for (let i = 0; i < n; i++) { const o = cur[cell[i]]++, a = i * 3, b = o * 3; ord[o] = i; SP[b] = P[a]; SP[b + 1] = P[a + 1]; SP[b + 2] = P[a + 2]; SV[b] = V[a]; SV[b + 1] = V[a + 1]; SV[b + 2] = V[a + 2]; }          // 同一格的挨着存，找邻居快一点
      // 一片地方太挤，整片往外散：每一格里有几只，抹匀了当压力
      for (let c = 0; c < NC; c++) DN[c] = Math.max(0, start[c + 1] - start[c] - 4);
      [1, GX, L].forEach((s, a) => { const A = a & 1 ? D2 : DN, B = a & 1 ? DN : D2; for (let c = s; c < NC - s; c++) B[c] = .25 * A[c - s] + .5 * A[c] + .25 * A[c + s]; });
      const hx = 190 * Math.sin(T * .37), hy = 60 * Math.sin(T * .53 + .6) - 15, hz = 60 * Math.sin(T * .41 + 2), th = .42 * Math.sin(T * .29 + .4), ct = Math.cos(th), sn = Math.sin(th), R2 = CELL * CELL, SEP = M.sep, SEP2 = SEP * SEP, V1 = M.v * 1.35, V0 = M.v * .75;
      for (let o = 0; o < n; o++) {
        const i = ord[o], i3 = i * 3, px = P[i3], py = P[i3 + 1], pz = P[i3 + 2], vx = V[i3], vy = V[i3 + 1], vz = V[i3 + 2], c0 = cell[i]; let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy = 0, cz = 0, k = 0, seen = 0;
        for (let q = 0; q < 27 && seen < LOOK && k < K7; q++) { const c = c0 + OFF[q][1], a = start[c], b = start[c + 1], m = b - a; if (!m) continue; let j0 = a + ((i * 7919 + q * 31) % m); for (let w = 0; w < m && seen < LOOK && k < K7; w++) { const j = j0; if (++j0 >= b) j0 = a; if (j === o) continue; seen++; const j3 = j * 3, dx = SP[j3] - px, dy = SP[j3 + 1] - py, dz = SP[j3 + 2] - pz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > R2) continue; k++; ax += SV[j3]; ay += SV[j3 + 1]; az += SV[j3 + 2]; cx += dx; cy += dy; cz += dz; if (d2 < SEP2) { const d = Math.sqrt(d2) + .5, f = (1 - d / SEP) / d; sx -= dx * f; sy -= dy * f; sz -= dz * f; } } }
        let fx = 0, fy = 0, fz = 0; if (k) { const q = 1 / k, s = wS * M.ws * q * 1.6, a = wA * M.wa, c = wC * M.wc * q; fx = s * sx + a * (ax * q - vx) + c * cx; fy = s * sy + a * (ay * q - vy) + c * cy; fz = s * sz + a * (az * q - vz) + c * cz; }
        // 离巢太远才往回拐：这一条不是三条规则里的，只为留在画面里
        const tx = hx - px, ty = hy - py, tz = hz - pz, rx = (tx * ct + ty * sn) / RA, ry = (-tx * sn + ty * ct) / RB, rz = tz / RC, rd = Math.sqrt(rx * rx + ry * ry + rz * rz), td = Math.sqrt(tx * tx + ty * ty + tz * tz) + 1e-3, away = .5 - .5 * (tx * vx + ty * vy + tz * vz) / (td * (Math.sqrt(vx * vx + vy * vy + vz * vz) + 1)), pull = home * M.roost * (.35 + 1.3 * away) * smooth(.7, 1.5, rd) / td; fx += tx * pull; fy += ty * pull * 1.6; fz += tz * pull * 1.6;
        if (wS && M.wp) { const c = c0, q = wS * M.wp * .5; fx -= q * (D2[c + 1] - D2[c - 1]); fy -= q * (D2[c + GX] - D2[c - GX]); fz -= q * (D2[Math.min(NC - 1, c + L)] - D2[Math.max(0, c - L)]); }
        // 屏幕边上的软墙。笔多过 3,600 就照屏上的位置立（近的看着大，要早一点拐），底下给字留出地方
        const e = many ? (900 + pz) / 900 : 1, wx = many ? 830 * e : 900, wt = many ? 390 * e : 470, wb = many ? 300 * e : 470;
        if (px > wx) fx -= (px - wx) * 7; else if (px < -wx) fx -= (px + wx) * 7; if (py > wb) fy -= (py - wb) * 7; else if (py < -wt) fy -= (py + wt) * 7; if (pz > 330) fz -= (pz - 330) * 7; else if (pz < -330) fz -= (pz + 330) * 7;
        const nx = vx + fx * dt, ny = vy + fy * dt, nz = vz + fz * dt, s = Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6, lim = s > V1 ? V1 / s : s < V0 ? V0 / s : 1; NV[i3] = nx * lim; NV[i3 + 1] = ny * lim; NV[i3 + 2] = nz * lim;
      }
      V.set(NV); for (let i = 0; i < n * 3; i++) P[i] += V[i] * dt;
    }
    return { P, V, step, get T() { return T; }, set T(v) { T = v; } };
  }
  // ---------- 一个字里面排 n 笔，顺着笔画的方向 ----------
  function inside(ch, n, size) {
    const q = 220, c = document.createElement('canvas'); c.width = c.height = q; const g = c.getContext('2d', { willReadFrequently: true }); g.font = GW.font('serif', q * .86, 500); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(ch); g.fillText(ch, q / 2, q / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    const A = g.getImageData(0, 0, q, q).data, I = new Float32Array(q * q); for (let i = 0; i < q * q; i++) I[i] = A[i * 4 + 3] / 255; const blur = (S, R) => { let a = S; for (let k = 0; k < 3; k++) { const b = new Float32Array(q * q), d = new Float32Array(q * q); for (let y = 0; y < q; y++) { let s = 0; for (let x = -R; x < q; x++) { if (x + R < q) s += a[y * q + x + R]; if (x - R - 1 >= 0) s -= a[y * q + x - R - 1]; if (x >= 0) b[y * q + x] = s / (2 * R + 1); } } for (let x = 0; x < q; x++) { let s = 0; for (let y = -R; y < q; y++) { if (y + R < q) s += b[(y + R) * q + x]; if (y - R - 1 >= 0) s -= b[(y - R - 1) * q + x]; if (y >= 0) d[y * q + x] = s / (2 * R + 1); } } a = d; } return a; };
    const B = blur(I, 1), xx = new Float32Array(q * q), yy = new Float32Array(q * q), xy = new Float32Array(q * q); for (let y = 1; y < q - 1; y++) for (let x = 1; x < q - 1; x++) { const i = y * q + x, a = B[i + 1] - B[i - 1], b = B[i + q] - B[i - q]; xx[i] = a * a; yy[i] = b * b; xy[i] = a * b; } const X = blur(xx, 4), Y = blur(yy, 4), Z = blur(xy, 4);
    const pts = []; let area = 0; for (let i = 0; i < q * q; i++) if (I[i] > .5) area++; if (!area) fail(`「${ch}」写出来是空的，target 换一个看得见的字`); let st = Math.sqrt(area / n) * .985, best = []; for (let k = 0; k < 60; k++) { best = []; for (let row = 0, y = st / 2; y < q; y += st * .866, row++) for (let x = (row % 2) * st / 2 + st / 4; x < q; x += st) { const i = (y | 0) * q + (x | 0); if (I[i] > .5) best.push([x, y, .5 * Math.atan2(2 * Z[i], X[i] - Y[i]) + Math.PI / 2]); } if (best.length >= n) break; st *= .985; }
    const by = best.length / n; for (let i = 0; i < n; i++) { const p = best[Math.min(best.length - 1, Math.floor(i * by))] || [q / 2, q / 2, 0]; pts.push([(p[0] / q - .5) * size, (p[1] / q - .5) * size, p[2]]); } return pts;
  }
  GW.inside = inside;

  // ---------- 一共几笔：数据说了算，数据没说才听参数的 ----------
  function count(D, P) {
    const L = D.items, T = D.target; if (L != null && !Array.isArray(L)) fail('items 要是一个列表，一条就是一笔');
    let spots = Array.isArray(T) ? T : null; if (T == null && L && L.length && L.every(d => d && Number.isFinite(d.x) && Number.isFinite(d.y))) spots = L.map(d => [d.x, d.y]);
    if (!spots && (typeof T !== 'string' || [...T].length !== 1)) fail('target 要给一个字，或者一组坐标 [[x, y], …]（画面 1920 × 1080）。也可以给 items，每一条都写 x 和 y');
    const said = [['n', D.n], ['items', L && L.length], ['target 的坐标', spots && spots.length]].filter(d => d[1] != null), n = Math.round(said.length ? said[0][1] : P.n);
    for (const [k, v] of said) if (v !== said[0][1]) fail(`${said[0][0]} 是 ${fmt(said[0][1])} 笔，${k}是 ${fmt(v)} 个，对不上。一笔要有一个落的地方`);
    if (!(n >= 2)) fail(`笔数是 ${said.length ? said[0][1] : P.n}，至少要 2 笔`); if (n > MOST) fail(`${fmt(n)} 笔太多，最多 ${fmt(MOST)} 笔。先挑一部分，或者一笔当几条，写在 unit 里`);
    if (spots) spots = spots.map((p, i) => { if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) fail(`target 第 ${i + 1} 个坐标不是两个数`); return [p[0], p[1], p[2] || 0]; });
    const one = D.one == null ? 0 : D.one; if (!(Number.isInteger(one) && one >= 0 && one < n)) fail(`one 是 ${one}，要在 0 到 ${fmt(n - 1)} 之间（从 0 数）`);
    return { n, one, spots, name: D.name || (L && L[one] && L[one].name) || '' };
  }

  GW.field('flock', {
    zh: '群飞', en: 'Flock', face: 'black',
    says: '每一个只看身边几个，照几条简单的规则走，合起来就有了形状',
    mark: '一笔＝一条记录', data: '{ target: "观"（一个字）或 [[x, y], …], n 一共几笔（也可以给 items: [{ name, x, y }, …]，有几条就是几笔）, one: 第几笔要挑出来（从 0 数）, name: 那一笔叫什么, unit, rules: [三条规则的名字], from: 出处 }　2 到 24,000 笔',
    nums: ['n', 'one', 'target.*.*', 'items.*.x', 'items.*.y'],
    params: {
      n: { v: 3600, min: 600, max: 24000, step: 200, zh: '一共几笔', u: '笔', kind: 'data' },
      sep: { v: 30, min: 18, max: 48, step: 1, zh: '分开：离多近就要让', u: '像素', kind: 'look' },
      ws: { v: 2600, min: 600, max: 5000, step: 100, zh: '分开使多大劲', u: '', kind: 'look' },
      wp: { v: 75, min: 0, max: 200, step: 5, zh: '太挤了往外散多大劲', u: '', kind: 'look' },
      wa: { v: 4, min: 0, max: 9, step: .25, zh: '对齐使多大劲', u: '', kind: 'look' },
      wc: { v: 9, min: 0, max: 20, step: .5, zh: '靠拢使多大劲', u: '', kind: 'look' },
      v: { v: 290, min: 160, max: 460, step: 10, zh: '平常飞多快', u: '像素每秒', kind: 'time' },
      roost: { v: 620, min: 420, max: 1100, step: 20, zh: '飞远了，往回拉多大劲', u: '', kind: 'look' },
      len: { v: 15, min: 6, max: 28, step: 1, zh: '一笔多长', u: '像素', kind: 'look' },
    },
    notData: ['飞的路线（规则算出来的，不是记录）', '「飞远了往回拉」「太挤了整片往外散」两条，只为留在画面里', '谁先飞、谁先落', '笔多的时候，红的那一笔画长一点，只为找得到'],
    sample: P => ({ target: '观', one: Math.round(P.n * .42), name: '这一笔', unit: '笔', rules: ['分开', '对齐', '靠拢'], from: '示例数据' }),
    build(S, P, D) {
      const { M, text, num, col } = S, { n, one, spots, name } = count(D, P), rules = D.rules || ['分开', '对齐', '靠拢'], CX = 960, CY = 500, BASE = 958, unit = D.unit || '笔';                     // BASE：最底下是出处，别的字都坐在它上面这一行
      const goal = spots || inside(D.target, n, 860).map(([x, y, a]) => [CX + x, CY + 5 + y, a]);
      const Q = Math.max(1, Math.sqrt(n / N0)), LEN = P.len / Q, NZ = 9 * Q, FIND = Q > 1 ? Math.min(14 * Q, 34) : 0, SILK = Math.pow(Q, -.5);                             // 笔多了：落下来的每一笔照个数缩短，推近也照样多推几倍，字里的笔才分得开。FIND：红的那一笔在屏上至少多长，不然找不到，SILK：落成字以后线细到几分
      // 开头：一格一笔，排成目录
      const G = GW.grid(n, { x: 420, y: 130, w: 1080, h: 760, aspect: 1.6 }), home = Array.from({ length: n }, (_, i) => { const [x, y] = G.at(i); return [x + G.w / 2, y + G.h / 2, goal[i][2]]; }), HL = Math.min(P.len, G.w * .72);
      const FLY = 13000, R1 = [2600, 5200, 7800], UP = 2300, sim = Flock(n, P, Math.floor(S.rng() * 1e9)), snap = [{ P: sim.P.slice(), V: sim.V.slice(), T: 0 }]; let at = 0; const ROOM = Math.round(clamp(240 * 9000 / n, 60, 240));                                    // ROOM：最多存几份，笔多就少存，不占太多内存　 R1 三条规则各在第几毫秒打开。UP 全放出去要多久
      // 一步多久：九千笔以内 1/60 秒。再多就 1/30 秒，算好下一步再照它飞的方向退回来一点，画面还是每一帧都在走
      const BIG = n > 9000, DT = BIG ? 1 / 30 : 1 / 60, KEEP = Math.round(.5 / DT); let back = 0;
      function run(t) {                                                                              // 把那一群算到第 t 毫秒
        const s0 = Math.max(0, t / 1000 / DT), want = BIG ? Math.ceil(s0 - 1e-6) : Math.round(s0); back = BIG ? Math.max(0, want - s0) * DT : 0;
        if (want < at || want - at > KEEP * 2) { const k = Math.min(snap.length - 1, Math.floor(want / KEEP)); if (k * KEEP > at || want < at) { sim.P.set(snap[k].P); sim.V.set(snap[k].V); sim.T = snap[k].T; at = k * KEEP; } }
        while (at < want) { const s = at * DT * 1000, w = R1.map(r => smooth(r, r + 900, s)); sim.step(DT, .25 + .75 * w[0], w[1], w[2], smooth(300, 1800, s)); at++; if (at % KEEP === 0 && snap.length === at / KEEP && snap.length < ROOM) snap.push({ P: sim.P.slice(), V: sim.V.slice(), T: sim.T }); }
      }
      const rank = Array.from({ length: n }, (_, i) => i).sort((a, b) => GW.hash(a) - GW.hash(b)), go = new Float32Array(n); rank.forEach((i, r) => { go[i] = i === one ? 0 : 160 + (UP - 160) * few(.88 * r / n + .12 * GW.hash(i + 9)); });          // 先飞走几只，后面一大片
      const land = goal.map((g, i) => 150 + 1300 * clamp(Math.hypot(g[0] - CX, g[1] - CY) / 520) + 420 * GW.hash(i + 3)), LD = 1900, SET = 150 + 1300 + 420 + LD;
      const A = new Float32Array(n * 6);                                                            // 每一笔这一刻在哪：x y 朝哪边（两个数） 长 浓
      const turn = (a, b, q) => { let d = (b - a) % Math.PI; if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; return a + d * q; };
      function pose(i, fly, u, v) {                                                                  // fly：离开格子几分，u：落下几分，v：挪到最后那张图几分（没有就是 0）
        const i3 = i * 3, F = sim.P, U = sim.V, s = 900 / (900 + F[i3 + 2] - U[i3 + 2] * back), fx = CX + (F[i3] - U[i3] * back) * s, fy = CY + (F[i3 + 1] - U[i3 + 1] * back) * s, h = home[i], g = goal[i], k = i * 6;
        if (fly === 1 && !(u > 0)) { const vx = sim.V[i3], vy = sim.V[i3 + 1], q = 1 / (Math.sqrt(vx * vx + vy * vy) + 1e-6); A[k] = fx; A[k + 1] = fy; A[k + 2] = vx * q; A[k + 3] = vy * q; A[k + 4] = P.len * s; A[k + 5] = .5; return; }          // 大多数时候都是这一种，走近路
        let x = lerp(h[0], fx, fly), y = lerp(h[1], fy, fly), a = turn(h[2], Math.atan2(sim.V[i3 + 1], sim.V[i3]), fly), l = lerp(HL, P.len * s, fly), w = lerp(.8, .5, fly); if (u > 0) { x = lerp(x, g[0], u); y = lerp(y, g[1], u); a = turn(a, g[2], u); l = lerp(l, LEN, u); w = lerp(w, .86, u); }
        A[k] = x; A[k + 1] = y; A[k + 2] = Math.cos(a); A[k + 3] = Math.sin(a); A[k + 4] = l; A[k + 5] = w;
      }
      // away：角上那几行字各占哪一块。笔离字不到 90 像素就淡下去，贴着字就没有了
      function strokes(c, dim, oneW, thin = 1, away = null, off = 0) { const V = view(c), q = 1.6 * thin + (V.k - 1) / (NZ - 1) * (5.6 - 1.6 * thin); for (let k = 0; k < n; k++) { const i = k === n - 1 ? one : k >= one ? k + 1 : k; const j = i * 6, x = V.X(A[j]), y = V.Y(A[j + 1]), hot = i === one, l = Math.max(A[j + 4] * V.k, hot ? FIND : 0) / 2, dx = A[j + 2] * l, dy = A[j + 3] * l; if (x < -80 || x > 2000 || y < -80 || y > 1160) continue; let a = A[j + 5] * dim; if (off > 0) for (const [p, r, s, u] of away) { const gx = Math.max(0, p - x - Math.abs(dx), x - Math.abs(dx) - s), gy = Math.max(0, r - y - Math.abs(dy), y - Math.abs(dy) - u); if (gx < 90 && gy < 90) a *= 1 - off * (1 - smooth(10, 90, Math.hypot(gx, gy))); } M.line(x - dx, y - dy, x + dx, y + dy, hot ? oneW : q, hot ? 1 : a, hot ? col.hot : col.fg); } }
      // 从飞到第 fr 毫秒的样子往下落了 t 毫秒。还没离开格子的，一边飞一边落
      function fall(fr, t) { if (t < SET) run(fr + t * .6); for (let i = 0; i < n; i++) pose(i, ease(seg(fr + t * .6, go[i], go[i] + 1500)), ease(seg(t, land[i], land[i] + LD))); }
      const FULL = { x: 960, y: 540, w: 1920 }, NEAR = { x: goal[one][0], y: goal[one][1], w: 1920 / NZ }, Z = zoom(FULL, NEAR);
      const beats = [{ ms: 1700, zh: '一格一笔' }, { ms: FLY, zh: '飞起来，三条规则一条一条打开', loop: true }, { ms: SET + 700, zh: '落下来' }, { ms: 3600, zh: '挑出一笔' }];
      return {
        beats, sim, run,
        frame(b, t, from) {
          if (b === 0) { for (let i = 0; i < n; i++) pose(i, 0, 0); strokes(FULL, smooth(0, 700, t), 4 * smooth(700, 1100, t)); num(fmt(n), unit, 96, BASE, 96, { a: smooth(500, 1200, t) }); }
          if (b === 1) { run(t); for (let i = 0; i < n; i++) pose(i, ease(seg(t, go[i], go[i] + 1500)), 0); strokes(FULL, smooth(0, 700, from + t), 4 * smooth(700, 1100, from + t)); rules.forEach((r, k) => text(r, 96 + k * 150, BASE, 48, { halo: 7, a: smooth(R1[k], R1[k] + 700, t) })); text(`最多看身边 7 ${unit}`, 1824, BASE, 34, { halo: 6, al: 'right', c: S.c.sub, a: smooth(R1[0], R1[0] + 700, t) }); }
          if (b === 2) { fall(from, t); strokes(FULL, 1, 4, lerp(1, SILK, ease(seg(t, 0, SET)))); }
          if (b === 3) { fall(S.froms[2] == null ? FLY : S.froms[2], from + t * 1.5); const u = GW.run(seg(t, 0, 2900), .35), c = Z(u); const tail = `${fmt(n)} ${unit}里的一${unit}`; strokes(c, lerp(1, .32, smooth(.3, 1, u)), lerp(4, 11, u), lerp(lerp(1, SILK, ease(seg(from, 0, SET))), SILK, u), [[1824 - S.width(name, 64, { f: 'serif', w: 500 }), BASE - 52, 1824, BASE + 12], [96, BASE - 30, 96 + Math.max(S.width(tail, 34), D.from ? S.width(D.from, GW.TYPE.source) : 0), GW.SAFE.base + 6]], smooth(1900, 3100, t)); text(name, 1824, BASE, 64, { halo: 8, al: 'right', f: 'serif', w: 500, a: smooth(2500, 3300, t) }); text(tail, 96, BASE, 34, { halo: 6, c: S.c.sub, a: smooth(2500, 3300, t) }); }
          if (D.from) text(D.from, GW.SAFE.left, GW.SAFE.base, GW.TYPE.source, { c: S.c.sub, halo: 5, a: b > 1 ? 1 : smooth(500, 1200, b ? from + t : t) });          // 和 S.source 同一个地方，多垫一圈底色：推近以后会有笔从底下过
        },
        cues: b => b === 1 ? [[0, 'whoosh', { d: 3, v: .4, up: true }], ...R1.map((r, k) => [r, 'pluck', { p: 5 + 2 * k, v: .4 }])] : b === 2 ? [[150, 'rain', { d: 3.2, n: Math.min(n, 2400), p0: 14, p1: 9, v: .45 }], [SET, 'bell', { p: 7, v: .35, d: 4 }]] : b === 3 ? [[0, 'whoosh', { d: 2.8, v: .3 }], [2900, 'dot', { p: 12, v: .5 }]] : [[700, 'dot', { p: 12, v: .4 }]],
      };
    },
  });
})();
