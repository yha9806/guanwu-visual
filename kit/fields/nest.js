/* 层层装　先认住一个，再一级一级往后退：它装在几个里，几个又装在多少个里。最后每一个散成几个别的东西，落成一座城。
   一共只有一个量在走：P。P＝0 是正中那一个，P＝1 是第一级全亮，P＝2 是第二级……镜头多远、哪一块亮、屏上数到几，全由 P 算，所以半路按下一拍也接得上。
   排法：小的排成中的，中的排成大的，装不满的照实空着。退到底，一块占整数个像素，缝也是整数块，台子缩小了也不起花纹。
   散：一块换成几户，这一块就由那几户拼成，再一户一户飞走。城：先分区，每区一个朝向，区里切街区，街区里一户一格。大路、环路、河边亮，里面暗。点数正好，一户不多一户不少。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, hash, fmt } = GW, PI = Math.PI;
  const fail = s => { throw new Error('层层装：' + s); };

  // ---------- 版面（1920×1080 上的像素） ----------
  const BOX = { x: 960, y: 434, w: 1740, h: 804 };                      // 每一级都摆在这一块正中。下面留给字
  const ONE = 620, NEAR = [1560, 770], NUM = { x: 96, y: 958 };          // 第一拍那一块多大。中间几级最多占多大。大数的左边和基线
  const LEAST = 10;                                                      // 红的那一块最小画几个像素
  const AY = 474, F = 1500;                                              // 城的正中落在屏上多高。镜头的焦距
  const LAG = 1.6, FLY = 2200;                                           // 镜头比灯先到：灯亮到边上的时候，边已经在屏里了。散开以后一户飞多久
  const LOOP = 30000, BINS = 28;                                         // 停住以后那一圈亮从里往外走一趟多久。分几圈来算

  // ---------- 示例数据：每个数在哪一行，写在 nest.md ----------
  const sample = () => ({
    one: { name: 'GB200 芯片', unit: '块', cell: '1 GB 显存', cells: 372, from: '英伟达，GB200 NVL72 产品页，2026 年' },
    levels: [
      { n: 2, name: '机柜里的一层', cols: 2, from: '英伟达，DGX GB 机柜用户手册，2026 年' },
      { n: 36, name: '一整柜', cols: 2, from: '英伟达，GB200 NVL72 产品页，2026 年' },
      { n: 100000, name: '训练 GPT-6 Astra', pre: '至少', from: 'Epoch AI 估计，2026 年，CC BY 4.0' },
    ],
    into: { k: 6, unit: '户', via: '训练 GPT-6 Astra　约 23 万千瓦', name: '三口之家　同时在用的电', pre: '约', form: 'city', from: '推算：Epoch AI 估计的功率，除以一户平均用电（发改委、国家统计局，2025 年）' },
  });

  // ---------- 把数据理好，缺什么当场说 ----------
  function table(D) {
    if (!D || !Array.isArray(D.levels) || !D.levels.length) fail('没有数据。要给 one: { name } 和 levels: [{ name, n, unit }, …]'); if (D.levels.length > 4) fail(`有 ${D.levels.length} 级，最多四级`);
    const one = { unit: '个', name: '', ...(D.one || {}) }; let last = 1; const L = D.levels.map((l, i) => { if (!(Number.isInteger(l.n) && l.n > last)) fail(`第 ${i + 1} 级的 n 是 ${l.n}，要是整数，还要比前一级的 ${last} 大`); last = l.n; const g = l.gap == null ? null : Array.isArray(l.gap) ? [l.gap[0], l.gap[l.gap.length - 1]] : [l.gap, l.gap]; if (g && !g.every(v => v >= 0)) fail(`第 ${i + 1} 级的 gap 是 ${JSON.stringify(l.gap)}，要写成 [横着隔几格, 竖着隔几格]，写一个数也行`); return { unit: one.unit, name: '', ...l, gap: g }; });
    if (last > 300000) fail(`最后一级有 ${fmt(last)} 个，超过 300,000 个一屏就分不开了。先改成「一个点＝几个」`);
    // 一格是什么说得出来，才画格子。说不出来就画成一整块，cols 和 rows 只管它是方的还是长的
    let cc = one.cols || 0, cr = one.rows || 0, cn = one.cells || 0; if (one.cell) { if (!cn && !(cc && cr)) fail(`one.cell 写了「${one.cell}」，还要给一共几格：cells，或者 cols 和 rows`); if (!cn) cn = cc * cr; if (!cc) cc = cr ? Math.ceil(cn / cr) : Math.ceil(Math.sqrt(cn)); cr = Math.ceil(cn / cc); if (!(cn >= 1 && cn <= 20000)) fail(`一块里有 ${fmt(cn)} 格，要在 1 到 20,000 之间`); } else { const a = (cc || 1) / (cr || cc || 1); cc = Math.max(1, Math.round(a > 1 ? 120 : 120 * a)); cr = Math.max(1, Math.round(a > 1 ? 120 / a : 120)); cn = cc * cr; }
    let I = null; if (D.into) { I = { unit: '个', name: '', form: 'city', ...D.into }; const n = I.n || last * I.k; if (!(Number.isInteger(n) && n >= last)) fail(`into 要给 k（一个换几个）或 n（一共几个），一共不能少于 ${fmt(last)}`); if (n > 900000) fail(`into 一共 ${fmt(n)} 个，超过 900,000 个就画不动了`); if (I.form !== 'city') fail(`into.form 现在只会「city」，给的是 ${I.form}`); I.n = n; }
    return { one: { ...one, cc, cr, cn }, L, I, N: last };
  }

  // ---------- 排法：一层一层往外装。q＝相邻两块隔几个像素（退到底的时候），从大往小试，第一个放得下的就是它 ----------
  // 块小到 4 个像素以下，缝也取整块：每一块都落在同一张格子上，台子缩成几分之几也不会一道亮一道暗。实在放不下，缝自己收窄
  function pack(L, apart = 1, loud = true) {
    const J = L.length, tries = []; for (let q = 420; q > 4; q--) tries.push([q, 1]); for (const q of [4, 3]) { tries.push([q, 1]); if (apart <= 1) tries.push([q, .5]); } tries.push([2, 1], [2, .5], [2, 0]);
    const gapOf = (j, q, s) => { if (!j) return [0, 0]; const u = apart * s, end = j === J - 1, g = L[j].gap; if (q > 4) return (g || (j === 1 && J > 2 ? [.5, .5] : [1.34, 2.67])).map(v => Math.round(v * u * q)); return (g || (j === 1 && J > 2 ? [0, 0] : end ? (J > 3 ? [2, 3] : [1, 2]) : [1, 1])).map(v => Math.round(v * u) * q); };
    for (const [q, s] of tries) for (const asp of q > 4 ? [1.6, 1.1, 2.3, .7] : [1.6, 1.1, 2.3, .7, .45, 3.4, .3]) {                   // asp：中间几级排成多宽的长方形，哪一种能让每一块大一点就用哪一种
      let w = q, h = q, p = 1, ok = true; const lv = [];
      for (let j = 0; j < J; j++) {
        const m = Math.ceil(L[j].n / p), [gx, gy] = gapOf(j, q, s), cw = w + gx, ch = h + gy, end = j === J - 1; let c = L[j].cols || 0;
        if (!c && end) c = clamp(Math.floor((BOX.w + gx) / cw), 1, m);
        if (!c) { let best = 1e9; for (let k = 1; k <= Math.min(m, 160); k++) { const r = Math.ceil(m / k), v = Math.abs(Math.log(k * cw / (r * ch) / asp)) + .5 * (r * k - m) / m; if (v < best) { best = v; c = k; } } }
        c = Math.min(c, m); const r = Math.ceil(m / c); w = c * cw - gx; h = r * ch - gy; lv.push({ n: L[j].n, p, c, cw, ch, w, h }); p = L[j].n; if (w > BOX.w || h > BOX.h) { ok = false; break; }
      }
      if (ok) return { q, lv, w, h, at(i, o) { let x = 0, y = 0; for (let j = lv.length - 1; j >= 0; j--) { const v = lv[j], k = Math.floor(i / v.p); i -= k * v.p; x += k % v.c * v.cw; y += Math.floor(k / v.c) * v.ch; } o[0] = x; o[1] = y; return o; } };
    }
    if (!loud) return null; const l = L[J - 1], most = M => { let a = J > 1 ? L[J - 2].n : 1, b = l.n; while (b - a > 500) { const m = a + b >> 1; if (pack([...M.slice(0, -1), { ...M[J - 1], n: m }], apart, false)) a = m; else b = m; } return a; }, free = L.map(v => ({ ...v, cols: 0 })), has = L.some(v => v.cols);
    if (has && pack(free, apart, false)) return fail(`排不下：给的 cols（一排放几组）太大或者太小。去掉 cols，让它自己排就放得下`); const n = Math.floor(most(free) / 1000) * 1000; return fail(`排不下：「${l.name || `第 ${J} 级`}」有 ${fmt(l.n)} 个，照现在这样分组，这一级大约最多放 ${fmt(n)} 个。少放一些，或者改成「一个点＝几个」`);
  }

  // ---------- 一座城：N 个点落在哪。坐标以市中心为原点，单位＝镜头正中那里的一个像素 ----------
  // 河和左下角的水面按屏上的位置定（字写在水里），别的都在地面上算
  const RIVER = [[-200, 900, 0], [250, 850, 60], [380, 768, 82], [480, 706, 68], [600, 662, 56], [760, 647, 50], [960, 649, 48], [1160, 651, 47], [1360, 632, 45], [1500, 595, 40], [1700, 507, 32], [1920, 398, 25], [2200, 250, 18]];
  const RT = (() => { const R = RIVER, T = new Float32Array(1921 * 2); for (let x = 0, i = 0; x <= 1920; x++) { while (x > R[i + 1][0]) i++; const p = R[Math.max(0, i - 1)], a = R[i], b = R[i + 1], q = R[Math.min(R.length - 1, i + 2)], h = b[0] - a[0], u = (x - a[0]) / h, u2 = u * u, u3 = u2 * u; for (const k of [1, 2]) { const m = (b[k] - p[k]) / ((b[0] - p[0]) || 1), n = (q[k] - a[k]) / ((q[0] - a[0]) || 1); T[x * 2 + k - 1] = (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * m + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * h * n; } T[x * 2 + 1] += 3.5 * Math.sin(x * .023) + 2.2 * Math.sin(x * .061 + 1); } return T; })();
  const shore = ry => (x, y) => { const i = clamp(Math.round(x), 0, 1920) * 2, r = Math.abs(y - RT[i]) - RT[i + 1], a = Math.atan2(1150 - y, x - 140), b = (Math.hypot((x - 140) / 850, (y - 1150) / ry) - 1 - .03 * Math.sin(a * 7 + 1) - .018 * Math.sin(a * 17 + 2)) * 390; return Math.min(r, b); };      // 离水边几个像素，小于 0 是水里。ry：左下角那片水多高，字多就大一点
  const TO = [.35, 1.2, 1.95, 2.85, 3.75, 4.6, 5.5].map(a => [Math.cos(a), Math.sin(a)]);

  function city(M, { el, uneven, block, rng, keep, ry, lanes }) {                  // keep：{ at: 红的那几户在哪, r: 它们占多大一圈, n }，先把地留出来，lanes：最多分几条竖的
    const land = shore(ry);
    const sT = Math.sin(el * PI / 180), cT = Math.cos(el * PI / 180), R = rng, hyp = Math.hypot;
    const inv = (sx, sy) => { const v = sy - AY, Y = v / (cT + v * sT / F); return [(sx - 960) * (1 - sT * Y / F), Y]; }, proj = (X, Y, o) => { const z = 1 - sT * Y / F; o[0] = 960 + X / z; o[1] = AY + cT * Y / z; o[2] = 1 / z; return o; }, O = [0, 0, 0];
    let area = 0; for (let y = 10; y < 1080; y += 20) for (let x = 10; x < 1920; x += 20) if (land(x, y) > 0) { const Y = inv(x, y)[1], z = 1 - sT * Y / F; area += 400 * z * z * z / cT; }      // 露在屏上的地面有多大（像素平方）
    const pitch = Math.sqrt(area / M), f = clamp(Math.sqrt(pitch / 2.35), 1, 2.6), dens = (x, y) => 1 + (uneven - 1) * (Math.exp(-(((x - 960) / 400) ** 2) - ((y - AY + 40) / 190) ** 2) + .65 * Math.exp(-(((x - 470) / 280) ** 2) - ((y - 420) / 150) ** 2) + .48 * Math.exp(-(((x - 1420) / 300) ** 2) - ((y - 850) / 150) ** 2));
    // 区：错行的格子，心挪开一点。相邻两区正中间那条线是大路
    const C4 = [inv(0, 0), inv(1920, 1080)], XM = Math.max(Math.abs(C4[0][0]), Math.abs(C4[1][0])) + 40, Y0 = C4[0][1] - 40, Y1 = C4[1][1] + 40, DX = 312 * f, DY = 258 * f, SD = [];
    for (let j = 0, y = Y0 - DY * .5; y < Y1 + DY * .8; y += DY, j++) for (let x = -XM - DX * .6 + (j & 1) * DX * .5; x < XM + DX * .8; x += DX) { const px = x + (R() - .5) * DX * .67, py = y + (R() - .5) * DY * .65, [sx, sy] = proj(px, py, O), i = clamp(Math.round(sx), 20, 1900); let th = .3 + .6 * Math.sin(px * .00283 + 1.7) + .45 * Math.cos(py * .004 + px * .00133) + (R() - .5) * .4; if (Math.abs(sy - RT[i * 2]) < 150 && sx > 300) { const a = inv(i - 20, RT[(i - 20) * 2]), b = inv(i + 20, RT[(i + 20) * 2]); th = Math.atan2(b[1] - a[1], b[0] - a[0]); } SD.push({ x: px, y: py, co: Math.cos(th), si: Math.sin(th), bw: .67 + .67 * R(), bh: .42 + .32 * R(), den: .7 + .7 * R() }); }
    const wide = 1.2 * Math.min(f, 1.6), BL = [], bend = (X, Y) => [X + 27 * Math.sin(Y * .00567 + 1) + 15 * Math.sin(X * .007 + Y * .00433), Y + 24 * Math.sin(X * .00467 + 2) + 12 * Math.sin(Y * .009 - X * .003)];
    const roads = (X, Y) => { const r = hyp(X, Y); let m = Math.min(Math.abs(r - 66), Math.abs(r - 186), Math.abs(r - 426), Math.abs(r - 786)); if (r > 66) for (const [c, z] of TO) if (X * c + Y * z > 0) { const d = Math.abs(X * z - Y * c); if (d < m) m = d; } return m - 1.65 * wide / 1.2; };      // 离大路多远
    SD.forEach((s, a) => {
      let poly = [[-900, -900], [900, -900], [900, 900], [-900, 900]]; const nb = [];
      SD.forEach((q, b) => { const dx = q.x - s.x, dy = q.y - s.y, d = hyp(dx, dy); if (a === b || d > 760 * f) return; const nx = dx / d, ny = dy / d, h = d / 2, out = []; let cut = false; for (let i = 0; i < poly.length; i++) { const A = poly[i], B = poly[(i + 1) % poly.length], u = A[0] * nx + A[1] * ny - h, v = B[0] * nx + B[1] * ny - h; if (u <= 0) out.push(A); else cut = true; if ((u < 0 && v > 0) || (u > 0 && v < 0)) { const t = u / (u - v); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } if (cut) { poly = out; nb.push([nx, ny, h, ((a * b + a + b) % 4 === 0 ? 2.1 : 1.2) * wide / 1.2]); } });
      const E = nb.filter(n => poly.some(p => Math.abs(p[0] * n[0] + p[1] * n[1] - n[2]) < .5)); s.E = E; if (poly.length < 3) return; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, y] of poly) { const u = x * s.co + y * s.si, v = -x * s.si + y * s.co; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
      const slice = (z, p, q, a) => { const L = []; for (let u = p - z * R(), k = 0; u < q; k++) { const w = z * (.7 + .6 * R()); L.push([u, u + w]); u += w + (k % 4 === 3 ? 3.15 : 1.86) * a * wide / 1.2; } return L; }, B = block * pitch, U = slice(B * s.bw, u0, u1, 1), V = slice(B * s.bh, v0, v1, .9);
      for (const [a0, a1] of U) for (const [b0, b1] of V) {
        const cu = (a0 + a1) / 2, cv = (b0 + b1) / 2, lx = cu * s.co - cv * s.si, ly = cu * s.si + cv * s.co, r = hyp(a1 - a0, b1 - b0) / 2 * 1.15; let e = 1e9; for (const n of E) { const d = n[2] - lx * n[0] - ly * n[1] - n[3]; if (d < e) e = d; } if (e < -r) continue;
        const X0 = s.x + lx, Z0 = s.y + ly, [X, Y] = bend(X0, Z0), [x, y, k] = proj(X, Y, O), pr = r * k; if (x < -pr || x > 1920 + pr || y < -pr || y > 1080 + pr) continue; const w = land(x, y); if (w < -pr * 1.2) continue;
        const [ax, ay] = bend(X0 + s.co, Z0 + s.si), [bx, by] = bend(X0 - s.si, Z0 + s.co), z = R(), rd = hyp(X, Y);                     // 街区小，弯的那一点在街区里当成直的
        BL.push({ s, cu, cv, u0: a0, u1: a1, v0: b0, v1: b1, X, Y, ux: ax - X, uy: ay - Y, vx: bx - X, vy: by - Y, e: e < r + 1, r: roads(X, Y) < r + 6, w: w < pr * 1.3 + 12, m: x < pr + 2 || x > 1918 - pr || y < pr + 2 || y > 1078 - pr, c: rd < keep.r * 1.25 + 14 + r, dn: Math.sqrt(dens(x, y) * s.den * (z < .02 ? .25 : .78 + .44 * R())), kl: (.8 + .3 * R()) * (.74 + .42 * Math.exp(-((hyp(X, Y * 1.15) / 570) ** 2))), id: BL.length + 1 });
      }
    });
    // 街区排个队：先从左到右分成一条一条竖的，再从上往下。装的时候谁也排同样的队，飞过去就不会乱穿
    let tot = 0; for (const b of BL) { b.w0 = b.dn * b.dn * (b.u1 - b.u0) * (b.v1 - b.v0) * (b.w || b.m ? .5 : 1); tot += b.w0; } BL.sort((a, b) => a.X - b.X); const S = clamp(Math.round(Math.sqrt(M / 56)), 1, lanes); let acc = 0; for (const b of BL) { b.k = Math.floor(acc / tot * S); acc += b.w0; } BL.sort((a, b) => a.k - b.k || a.Y - b.Y);
    const near = 5 * wide / 1.2; let XY = new Float32Array(0), id = new Uint32Array(0); const few = keep.at.length <= 40, KP = few ? keep.at.map(p => proj(p[0], p[1], [0, 0, 0])) : [], K2 = (keep.r + 5) ** 2, free = (x, y) => { if (!few) return x * x + y * y / 1.5625 > K2; for (const p of KP) if (Math.abs(p[0] - O[0]) < 8 && Math.abs(p[1] - O[1]) < 8) return false; return true; };      // free：红的那几户边上空出一圈
    // 太少，切不出街区：匀着撒在地上
    const strew = () => { XY = new Float32Array(M * 3); const L = []; for (let i = 1; L.length < M && i < M * 60 + 4000; i++) { const [a, b] = GW.r2(i), [x, y] = inv(6 + a * 1908, 6 + b * 1068); proj(x, y, O); if (land(O[0], O[1]) < 4 || !free(x, y)) continue; L.push([x, y, .45 + .5 * hash(i + 3)]); } L.sort((a, b) => a[0] - b[0]); const n = Math.max(1, Math.min(S, Math.round(Math.sqrt(M / 4)))); L.forEach((p, i) => p.push(Math.floor(i * n / L.length))); L.sort((a, b) => a[3] - b[3] || a[1] - b[1]); L.forEach((p, i) => { XY[i * 3] = p[0]; XY[i * 3 + 1] = p[1]; XY[i * 3 + 2] = p[2]; }); return { pts: Uint32Array.from(L, (_, i) => i), XY, pitch, blocks: 0, S: n }; };
    const size = (b, g) => { const p = g * pitch / b.dn; b.nu = Math.max(1, Math.round((b.u1 - b.u0) / p)); b.nv = Math.max(1, Math.round((b.v1 - b.v0) / p)); return b.nu * b.nv; };
    const gen = g => {
      let all = 0; for (const b of BL) all += size(b, g); if (all * 3 > XY.length) { XY = new Float32Array(Math.ceil(all * 3.3)); id = Uint32Array.from({ length: Math.ceil(all * 1.1) }, (_, i) => i); } let n = 0;
      for (const b of BL) {
        const { s, nu, nv, cu, cv, u0, v0, X, Y, ux, uy, vx, vy, kl } = b, du = (b.u1 - u0) / nu, dv = (b.v1 - v0) / nv; let h = Math.imul(b.id, 0x9E3779B1) | 1; const q = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; }; q(); q();
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
          const u = u0 + du * (i + .15 + .7 * q()) - cu, v = v0 + dv * (j + .15 + .7 * q()) - cv, z = q(), x = X + u * ux + v * vx, y = Y + u * uy + v * vy; let B = i === 0 || j === 0 || i === nu - 1 || j === nv - 1 ? .4 + .55 * z : z < .82 ? .17 + .22 * z : .52 + 2.6 * (z - .82);
          if (b.e) { const lx = (u + cu) * s.co - (v + cv) * s.si, ly = (u + cu) * s.si + (v + cv) * s.co; let ok = true; for (const n of s.E) if (n[2] - lx * n[0] - ly * n[1] < n[3]) { ok = false; break; } if (!ok) continue; }
          if (b.r) { const e = roads(x, y); if (e < 0) continue; if (e < near) B = .95 + .15 * z; }
          if (b.w || b.m || b.c) { proj(x, y, O); if (O[0] < 2 || O[0] > 1918 || O[1] < 2 || O[1] > 1078) continue; if (b.w) { const w = land(O[0], O[1]); if (w < 0) continue; if (w < 6) B = .8 + .3 * z; } if (b.c && !free(x, y)) continue; }
          const o = n * 3; XY[o] = x; XY[o + 1] = y; XY[o + 2] = B * kl; n++;
        }
      } return id.subarray(0, n);
    };
    if (M < 1200) return strew();
    // 先不落点，只数格子，把疏密调到差不多。再真的落，落到比 M 多一点点，匀着剔掉。总数小的时候，疏密差一丝就差出好几户，凑不到就用多得最少的那一次
    let g = .72, best = 0, bn = 1e9; for (let k = 0; k < 7; k++) { let c = 0; for (const b of BL) c += size(b, g) * (b.w || b.m ? .55 : b.e || b.r ? .86 : 1); g *= Math.sqrt(c / (M * 1.004)); }
    for (let k = 0; k < 40; k++) { const n = gen(g).length; if (n >= M && n < bn) { bn = n; best = g; } if (bn < M * 1.01 + 1 || (best && k > 10)) break; g *= n < M && k > 5 ? .985 : clamp(Math.sqrt(Math.max(1, n) / (M * 1.004)), .5, 2); } if (!best) return strew();
    const all = gen(best), n = all.length, d = n - M; return { pts: all.filter((_, i) => Math.floor((i + 1) * d / n) === Math.floor(i * d / n)), XY, pitch, blocks: BL.length, S };
  }

  GW.field('nest', {
    zh: '层层装', en: 'Nested scales', face: 'black',
    says: '这一个，装在多少个这样的里面。每一个又换成多少个别的',
    mark: '一格＝一个。散开以后，一点＝换成的那种东西一个',
    data: '{ one: { name, unit, cell, cells 或 cols、rows, i }, levels: [{ name, n, unit, cols, gap, pre, from }, …], into: { k 或 n, name, unit, via, pre, form: \'city\', from }, from }　一到四级，n 是一共几个，一级比一级多。into 可以不给',
    nums: ['one.cells', 'one.cols', 'one.rows', 'one.i', 'levels.*.n', 'levels.*.cols', 'levels.*.gap', 'into.k', 'into.n'],
    params: {
      double: { v: 1500, min: 1000, max: 3000, step: 100, zh: '退远一倍用多久', u: '毫秒', kind: 'time' },
      rest: { v: 1200, min: 400, max: 3000, step: 100, zh: '每一级停稳多久', u: '毫秒', kind: 'time' },
      fill: { v: .78, min: .5, max: .94, step: .02, zh: '一块占它那一格多宽（1＝占满）', u: '', kind: 'look' },
      apart: { v: 1, min: 0, max: 3, step: .5, zh: '最外面一级，组和组隔几块宽', u: '块', kind: 'look' },
      vary: { v: 6, min: 1, max: 14, step: 1, zh: '最亮的一格是最暗的几倍', u: '倍', kind: 'look' },
      lift: { v: 110, min: 0, max: 240, step: 10, zh: '散开以后半路最多抬多高', u: '像素', kind: 'look', need: 'into' },
      tilt: { v: 43, min: 25, max: 52, step: 1, zh: '地面倒下去几度', u: '度', kind: 'look', need: 'into' },
      uneven: { v: 2.8, min: 1, max: 4.6, step: .1, zh: '市中心的密大约是城边的几倍', u: '倍', kind: 'look', need: 'into' },
      block: { v: 15, min: 8, max: 28, step: 1, zh: '街区长的那边大约几户', u: '户', kind: 'look', need: 'into' },
    },
    notData: ['一级里面排几列、组和组隔多开', '一块里面小格的明暗，没写一格是什么的时候一整块里的纹理，退远以后每一块的明暗', '哪一块先亮（离红的近的先亮）', '红的那一块退远以后画大到 10 像素，在十万块的那面墙上盖住它边上 8 块。它散成的那几户也画大，挤在正中一小片（只为找得到）', '城的样子：区、朝向、街区、路、河、疏密，哪一户亮一点。左下角那片水多大，照字的多少留', '哪一块散成哪几户、谁先飞、抬多高', '停住以后从里往外走的那一圈亮'],
    sample,
    build(S, P, D) {
      const { M, text, num, col } = S, A = table(D), { one, L, I, N } = A, J = L.length, K = pack(L, P.apart), { q, lv } = K, thin = Math.max(.3, P.fill - .08), CF = q <= 4 ? Math.max(1, Math.round(q * thin * 2) / 2) : Math.max(1, Math.round(q * thin)), CN = q * P.fill;
      const level = (u, e = 1) => Math.pow(P.vary, (clamp(u) - 1) * e);      // 明暗：u＝1 最亮，u＝0 暗到 vary 分之一。e 小就收着点

      // ---- 每一块在哪（退到底那一屏上的像素，再减去红的那一块的位置：离红的越近算得越准） ----
      const X0 = Math.round(BOX.x - (K.w - q + CF) / 2), Y0 = Math.round(BOX.y - (K.h - q + CF) / 2), px = new Float32Array(N), py = new Float32Array(N), o2 = [0, 0]; for (let i = 0; i < N; i++) { K.at(i, o2); px[i] = X0 + o2[0] + CF / 2; py[i] = Y0 + o2[1] + CF / 2; }
      // 红的那一块：每一级里都挑最靠正中的那一组
      let red = one.i; if (red == null) { red = 0; let cx = BOX.x, cy = BOX.y; for (let j = J - 1; j >= 0; j--) { const v = lv[j], m = j === J - 1 ? Math.floor(v.n / v.p) : Math.ceil(v.n / v.p); let best = 1e9, bi = red; const sz = j ? lv[j - 1] : { w: CF, h: CF }; for (let k = 0; k < m; k++) { const i = red + k * v.p; if (i >= N) break; const d = Math.hypot(px[i] - CF / 2 + sz.w / 2 - cx, (py[i] - CF / 2 + sz.h / 2 - cy) * 1.3); if (d < best - 1e-6) { best = d; bi = i; } } red = bi; cx = px[red] - CF / 2 + sz.w / 2; cy = py[red] - CF / 2 + sz.h / 2; } } if (!(Number.isInteger(red) && red >= 0 && red < N)) fail(`one.i 要是第几块（0 到 ${N - 1}），给的是 ${red}`);
      const RX = px[red], RY = py[red]; for (let i = 0; i < N; i++) { px[i] -= RX; py[i] -= RY; }

      // ---- 镜头：第 b 级整个放在正中 ----
      const GRP = []; for (let j = J - 1, s = 0, e = N; j >= 0; j--) { const v = lv[j]; s += Math.floor((red - s) / v.n) * v.n; e = Math.min(e, s + v.n); GRP[j] = { s, e, x0: px[s] - CF / 2, y0: py[s] - CF / 2, w: v.w - q + CF, h: v.h - q + CF }; }
      const V = [{ x: 0, y: 0, k: ONE / CN }]; for (let j = 0; j < J; j++) { const c = GRP[j]; V.push(j === J - 1 ? { x: BOX.x - RX, y: BOX.y - RY, k: 1 } : { x: c.x0 + c.w / 2, y: c.y0 + c.h / 2, k: Math.min(V[j].k / 1.2, NEAR[0] / (c.w + q * .1), NEAR[1] / (c.h + q * .1)) }); } const VW = V.map(v => ({ x: v.x, y: v.y + (540 - BOX.y) / v.k, w: 1920 / v.k })), ZM = V.slice(1).map((_, j) => GW.zoom(VW[j], VW[j + 1]));
      const cam = p => { const j = clamp(Math.floor(p), 0, J - 1); return p <= 0 ? VW[0] : p >= J ? VW[J] : ZM[j](1 - Math.pow(1 - p + j, LAG)); };

      // ---- 哪一块什么时候亮（用 P 记）：从上一级的那一组往四面铺，铺到的地方总在镜头里 ----
      const at = new Float32Array(N), far = new Float32Array(N), FADE = .05; at[red] = 0; let was = [red, red + 1], fx = 1, fy = 1; for (let i = 0; i < N; i++) { fx = Math.max(fx, Math.abs(px[i])); fy = Math.max(fy, Math.abs(py[i])); } const FM = Math.hypot(fx, fy); for (let i = 0; i < N; i++) far[i] = Math.hypot(px[i], py[i]) / FM;
      for (let j = 0; j < J; j++) {
        const c = GRP[j], pre = j ? GRP[j - 1] : { x0: -CF / 2, y0: -CF / 2, w: CF, h: CF }, ox = pre.x0 + pre.w / 2, oy = pre.y0 + pre.h / 2, sx = 960 + (ox - V[j + 1].x) * V[j + 1].k, sy = BOX.y + (oy - V[j + 1].y) * V[j + 1].k, l = (sx - 60) / V[j + 1].k, r = (1860 - sx) / V[j + 1].k, u = (sy - 14) / V[j + 1].k, d = (838 - sy) / V[j + 1].k, lk = Math.log(V[j].k / V[j + 1].k), sub = j ? lv[j - 1] : { n: 1, w: q, h: q }, out = i => i < was[0] || i >= was[1], want = [];      // want：这一级要亮的，一组一组记
        for (let s = c.s; s < c.e; s += sub.n) if (out(s)) { const x = px[s] - CF / 2 - ox, y = py[s] - CF / 2 - oy, w = sub.w - q + CF, h = sub.h - q + CF, e = Math.max((x + w) / r, -x / l, (y + h) / d, -y / u); want.push([s, Math.min(c.e, s + sub.n), e]); }
        if (c.e - c.s <= 40) {                                               // 不多，一块一块亮：排好先后，隔得一样开，但是要等镜头里看得见它
          const Q = []; for (const [s, e] of want) for (let i = s; i < e; i++) { let v = 0; for (; v < 1; v += .02) { const z = cam(j + v), k = 1920 / z.w, X = 960 + (px[i] - z.x) * k, Y = 540 + (py[i] - z.y) * k, h = CN * k / 2; if (X - h > 30 && X + h < 1890 && Y - h > 14 && Y + h < 860) break; } Q.push([i, v]); }
          Q.sort((a, b) => a[1] - b[1] || Math.hypot(px[a[0]], py[a[0]]) - Math.hypot(px[b[0]], py[b[0]])).forEach(([i, v], k) => { at[i] = j + Math.min(.985, Math.max(Q.length > 1 ? lerp(.3, .94, k / (Q.length - 1)) : .6, v + .04)); });
        } else { let top = 0; for (const w of want) top = Math.max(top, w[2]); for (const [s, e, m] of want) { const T = 1 - Math.pow(-Math.log(Math.max(m / top, 1e-4)) / lk, 1 / LAG) + FADE + .03 * hash(s + 3); for (let i = s; i < e; i++) at[i] = j + clamp(T + (sub.n > 1 ? .05 * hash(i + 9) : 0), .16, .985 - .02 * hash(i + 4)); } }      // 很多，一组一组往外铺：铺到的地方不出最后那一屏的边
        was = [c.s, c.e];
      }
      const lit = Float32Array.from(at).sort(), count = p => { let a = 0, b = N; const v = p + FADE * .3 + 1e-6; while (a < b) { const m = a + b >> 1; if (lit[m] <= v) a = m + 1; else b = m; } return p <= -1 ? 0 : Math.max(1, a); };

      // ---- 一块里面的小格。近的几块一格一格画。远一点两格并一格。再远整块一个点 ----
      const { cc, cr, cn } = one, big = Math.max(cc, cr), cs = CN / big, plain = !one.cell, two = cn > 5000 ? 2 : 1, mc = Math.ceil(cc / two), mr = Math.ceil(cr / two), n1 = Math.max(1, Math.floor(280000 / cn)), n2 = two > 1 ? Math.floor(330000 / (mc * mr)) : 0, thr = lit[Math.min(N - 1, Math.ceil(Math.max(n1, n2) * 1.2) + 2)];
      const near = []; for (let i = 0; i < N; i++) if (at[i] <= thr) near.push(i); near.sort((a, b) => at[a] - at[b] || far[a] - far[b]); const NF = Math.min(near.length, n1), NM = Math.min(near.length, n2), NN = Math.max(NF, NM);
      const r1 = GW.rng(20240101), GA = Float32Array.from({ length: 8192 }, () => Math.abs(GW.gauss(r1))), rowF = Float32Array.from({ length: cr }, () => .55 + .75 * Math.pow(r1(), 1.4) + (r1() < .06 ? .5 : 0)), colF = Float32Array.from({ length: cc }, (_, i) => .8 + .28 * Math.sin(i * .11 + 1) * Math.sin(i * .037) + .3 * r1()), body = c => .78 + .22 * hash(c + 5);
      const tone = (c, x, y) => { const g = GA[Math.imul(c * 20011 + y * cc + x + 1, 0x9E3779B1) >>> 19], a = rowF[(y + c * 37) % cr], b = colF[(x + c * 19) % cc]; return plain ? .3 * clamp(.16 + .5 * (a - .55) + .45 * (b - .7) + .14 * g) * (1 - level(0, .8)) : y * cc + x >= cn ? 0 : .97 * level(g * a * b * .74); };      // plain：没说一格是什么，只有一层很轻的纹理，盖在一整块上面
      const iris = lv[0].n <= 40, grid = (from, to, z) => { const w = Math.ceil(cc / z), h = Math.ceil(cr / z), m = z > 1 ? w * h : cn; return S.cloud((to - from) * m, (n, p) => {
        const c = near[from + Math.floor(n / m)], k = n % m, x = k % w, y = Math.floor(k / w); let v = 0; for (let a = 0; a < z; a++) for (let b = 0; b < z; b++) v += tone(c, Math.min(cc - 1, x * z + a), Math.min(cr - 1, y * z + b)); v /= z * z; const gx = (x + .5) * z - cc / 2, gy = (y + .5) * z - cr / 2;
        p[0] = p[2] = px[c] + gx * cs; p[1] = p[3] = py[c] + gy * cs; const d = Math.hypot(gx, gy) / Math.hypot(cc, cr) * 2, T = c === red ? -1000 + 820 * d + 100 * hash(k) : iris && at[c] < 1 ? at[c] * 1000 - 130 + 90 * d : (at[c] - FADE) * 1000; p[4] = T; p[5] = c === red || (iris && at[c] < 1) ? T + 40 : at[c] * 1000; p[6] = 0; p[7] = v * (c === red || plain ? 1 : body(c)) * (z > 1 && !plain ? .66 : 1); p[8] = p[9] = cs * z * (z > 1 || plain ? .5 : .405); }); };
      const fine = grid(0, NF, 1), midA = NM ? grid(0, Math.min(NF, NM), 2) : null, midB = NM > NF ? grid(NF, NM, 2) : null, shown = new Set(near.slice(0, NN));
      const cover = GRP.findIndex(c => c.e - c.s > NN), zf = cover < 0 ? 0 : CN * V[cover + 1].k, Z0 = Math.max(7, zf * 1.1), Z1 = Math.max(16, zf * 2.2), rackN = J > 1 ? lv[J - 2].n : 9, shade = i => .98 * level(hash(Math.floor(i / rackN) + 77), .24) * level(hash(i + 11), .1), dots = idx => S.cloud(idx.length, (n, p) => { const i = idx[n]; p[0] = p[2] = px[i]; p[1] = p[3] = py[i]; p[4] = (at[i] - FADE) * 1000; p[5] = at[i] * 1000; p[6] = 0; p[7] = shade(i); p[8] = p[9] = CF / 2; });      // shade：退远以后一块多亮。差别主要在柜和柜之间，一柜里头差得少
      const ring = (d, i) => clamp(Math.floor(d * BINS + (hash(i * 3 + 1) - .5) * 1.6), 0, BINS - 1), nd = [], fb = Array.from({ length: BINS }, () => []); for (let i = 0; i < N; i++) if (i !== red) shown.has(i) ? nd.push(i) : fb[ring(far[i], i)].push(i); const dotN = nd.length ? dots(nd) : null, dotF = fb.map(b => b.length ? dots(b) : null);      // 红的那一块自己画，不在这里

      // ---- 时间 ----
      const pull = V.slice(1).map((v, j) => Math.max(1.6, Math.log2(V[j].k / v.k)) * P.double), RED = [300, 1500, 110], GO = I ? RED[0] + RED[1] + 100 : 0, WAVE = 1700, JIT = 500, END = GO + WAVE + JIT + FLY, FIRST = RED[0] + RED[1];
      const beats = [{ ms: 2700 + P.rest, zh: `认住一${one.unit}` }, ...L.map((l, j) => ({ ms: Math.round(pull[j] + P.rest), zh: `${l.pre || ''}${l.pre ? ' ' : ''}${fmt(l.n)} ${l.unit}`, loop: j === J - 1 }))]; if (I) beats.push({ ms: Math.round(900 + END + P.rest), zh: `换成${I.pre ? I.pre + ' ' : ' '}${fmt(I.n)} ${I.unit}`, loop: true });
      const go = (b, t) => b === 0 ? run(seg(t, 200, 2700), .25) : run(seg(t, 0, pull[b - 1]), .32);

      // ---- 字：名字长了折成两行，还放不下才缩小 ----
      const wide = s => S.width(s, 40), fold = (s, max) => { s = String(s || ''); if (!s) return []; if (wide(s) <= max) return [s]; let best = null, bw = 1e9; for (let i = 2; i < s.length - 1; i++) { const at0 = /[　 ，、；：（]/.test(s[i]), mid = !at0 && !/[\w.,]/.test(s[i]) && !/[，、；：）。　 ]/.test(s[i]); if (!at0 && !mid) continue; const a = s.slice(0, i), b = s[i] === '（' || mid ? s.slice(i) : s.slice(i + 1), w = Math.max(wide(a), wide(b)) + (at0 ? 0 : 80); if (w < bw) { bw = w; best = [a.trim(), b.trim()]; } } return best || [s]; };
      const preW = l => l.pre ? wide(l.pre) + 14 : 0, side = [one, ...L].map((l, j) => { const room = 1824 - (NUM.x + preW(l) + S.width(fmt(j ? l.n : 1), 120, { f: 'serif', w: 300 }) + 17 + wide(l.unit) + 60); return { room, rows: [...fold(l.name, room), ...(!j && one.cell ? [`一格＝${one.cell}，${fmt(cn)} 格`] : [])], sub: !j && one.cell }; });
      // 城左下角的字写在水里：字有几行、多长，水就留多大
      const wet = { ry: 392, rows: [] }; if (I) { const fits = (rows, ry) => { const f = shore(ry); return rows.every((s, i) => { const y = NUM.y - 122 - 54 * (rows.length - 1 - i), w = wide(s) + 26; for (let x = NUM.x; x <= NUM.x + w; x += 12) if (f(x, y - 42) > -6 || f(x, y + 8) > -6) return false; return true; }); }; for (const max of [640, 560, 480]) { wet.rows = [...fold(I.via, max), ...fold(I.name, max)]; wet.via = fold(I.via, max).length; for (wet.ry = 392; wet.ry < 560 && !fits(wet.rows, wet.ry); wet.ry += 8); if (wet.ry < 560) break; } }

      // ---- 换成的那一种：落成一座城 ----
      let homes = null, tiled = false, RH = [], reds = null, landed = null, bells = [], hush = 1e9, pour = 0; if (I) {
        const H = I.n, kr = Math.max(1, Math.round(H / N)), few = kr <= 40, m = H - kr, B = N - 1, A0 = Math.max(LEAST, CF), kc = Math.ceil(Math.sqrt(kr)), kw = Math.ceil(kr / kc);
        // 红的那一块换成的 kr 户。四十户以内一户 10 像素。再多就挤在差不多大的一小片里，一户画小一点
        const RR = few ? 17 * Math.sqrt(kr) : clamp(Math.sqrt(kr / PI) * 1100 / Math.sqrt(m) * .9, 106, 132), rc = RR / Math.sqrt(kr), rs = few ? LEAST : Math.min(LEAST, rc * 1.1), pin = Array.from({ length: kr }, (_, i) => { const [a, b] = GW.disc(i, rc); return [a, b * 1.25]; });
        const { pts, XY, pitch, S: Ns } = city(m, { el: P.tilt, uneven: P.uneven, block: P.block, rng: S.rng, keep: { at: pin, r: RR }, ry: wet.ry, lanes: Math.max(1, Math.round(Math.sqrt(N * 1.6))) });
        // 哪一块散成哪几户：两边排同样的队（先左右分条，再从上往下），飞过去就不会乱穿
        const k1 = new Float64Array(N), Q = 262144 * 2; for (let i = 0; i < N; i++) k1[i] = Math.round((px[i] + 4000) * 8) * Q + i; k1.sort(); const k2 = new Float64Array(N); for (let r = 0; r < N; r++) { const i = k1[r] % Q; k2[r] = (Math.floor(r * Ns / N) * 65536 + Math.round((py[i] + 4000) * 8)) * Q + i; } k2.sort(); const ord = new Uint32Array(B); for (let r = 0, w = 0; r < N; r++) { const i = k2[r] % Q; if (i !== red) ord[w++] = i; }
        const own = j => ord[Math.min(B - 1, Math.floor(j * B / m))], rh = clamp(pitch * .285, .62, 5), kk = Math.ceil(m / B), cnt = new Uint32Array(N), nth = new Uint32Array(m); for (let j = 0; j < m; j++) nth[j] = cnt[own(j)]++;
        // 一块换成的几户，动身之前就把这一块拼满（tiled）。一户小到不够两个像素的，叠在一块上
        tiled = kk > 1 && (kk > 40 || CF / Math.ceil(Math.sqrt(kk)) >= 2); const o3 = [0, 0, 0], spot = (j, i) => { if (!tiled) { o3[0] = o3[1] = 0; o3[2] = CF / 2; return o3; } const n = cnt[i], c = Math.ceil(Math.sqrt(n)), w = Math.ceil(n / c); o3[0] = ((Math.floor(nth[j] / w) + .5) / c - .5) * CF; o3[1] = ((nth[j] % w + .5) / w - .5) * CF; o3[2] = CF / 2 / Math.sqrt(c * w); return o3; };
        const t0 = (j, i) => { const s = spot(j, i); return GO + WAVE * Math.min(1, tiled ? Math.hypot(px[i] + s[0], py[i] + s[1]) / FM : far[i]) + JIT * hash(j * 5 + 2); }, bin = Array.from({ length: BINS }, () => []); let md = 0; for (let j = 0; j < m; j++) { const o = pts[j] * 3, d = XY[o] * XY[o] + XY[o + 1] * XY[o + 1]; if (d > md) md = d; } md = Math.sqrt(md) || 1;
        landed = new Uint32Array(Math.ceil(END / 10) + 3); pour = 1e9; for (let j = 0; j < m; j++) { const o = pts[j] * 3, e = t0(j, own(j)) + FLY; if (e < pour) pour = e; bin[ring(Math.hypot(XY[o], XY[o + 1]) / md, j)].push(j); landed[Math.ceil(e / 10)]++; }
        homes = bin.map(b => b.length ? S.cloud(b.length, (n, p) => { const j = b[n], o = pts[j] * 3, i = own(j), T = t0(j, i), s = spot(j, i), a = shade(i); p[0] = px[i] + s[0]; p[1] = py[i] + s[1]; p[2] = XY[o]; p[3] = XY[o + 1]; p[4] = T; p[5] = T + FLY; p[6] = tiled ? a : 1 - Math.pow(1 - Math.min(.985, a), 1 / cnt[i]); p[7] = Math.min(1, .06 + 1.1 * XY[o + 2]); p[8] = s[2]; p[9] = rh * (1 + .32 * smooth(.62, .95, XY[o + 2])); p[10] = P.lift * (.45 + .55 * hash(j * 11 + 5)); }) : null);
        RH = pin.map(([x, y], i) => { const a = RED[0] + (few ? i * RED[2] * Math.min(1, 6 / kr) : RED[2] * 6 * hash(i + 2)), e = a + RED[1], solid = CF > LEAST; landed[Math.ceil(e / 10)]++; hush = Math.max(hush === 1e9 ? 0 : hush, e); return { x, y, a, e, h: P.lift * (.7 + .5 * hash(i + 9)), x0: solid ? ((i % kc + .5) / kc - .5) * A0 : 0, y0: solid ? ((Math.floor(i / kc) + .5) / kw - .5) * A0 : 0, s0: solid ? A0 / Math.sqrt(kc * kw) : A0, s1: rs }; });
        bells = RH.slice(0, 12).map(r => r.e); if (!few) { const R = RH; RH = []; reds = S.cloud(kr, (i, p) => { const r = R[i]; p[0] = r.x0; p[1] = r.y0; p[2] = r.x; p[3] = r.y; p[4] = r.a; p[5] = r.e; p[6] = p[7] = 1; p[8] = r.s0 / 2; p[9] = r.s1 / 2 * (.75 + .25 * hash(i + 6)); p[10] = r.h; }); }
        for (let i = 1; i < landed.length; i++) landed[i] += landed[i - 1];
      }

      // ---- 画 ----
      const ball = (w, j) => 1 + w.a * .75 * Math.exp(-((((j + .5) / BINS - w.f) / .085) ** 2)), calm = { a: 0, f: 0 }, wave = t => t <= 0 ? calm : { a: smooth(0, 1500, t), f: t % LOOP / LOOP * 1.4 - .2 };
      const zJ = CN * V[J].k, SET = smooth(Z0, Z1, zJ) > 0 || CF > LEAST || GRP.slice(0, -1).some(g => Math.min(g.w, g.h * .6) > 16) ? 800 : 200;      // 散开之前用多久把每一块收成一个实心的小方块。本来就是小方块的，一下就过
      function chips(p, w = calm, melt = 0) {                                // melt：0＝照常，1＝每一块都是实心小方块，红框也收实了，下一刻就可以散
        const c = cam(p), G = GW.flat(c), k = 1920 / c.w, z = k * CN, wm = smooth(Z0, Z1, z) * (1 - melt), wf = NM ? smooth(70, 150, z) * wm : wm, t = p * 1000, dim = lerp(lerp(.7, 1, smooth(16, 5, z)), 1, melt), up = plain ? 1 : lerp(1, cn > 2000 ? 1.75 : 1.15, smooth(300, 34, z)), opt = (a, min = 0) => ({ ...G, gate: [9, 1], low: a, square: true, min });
        if (plain && wm > .004) for (let n = 0; n < NN; n++) { const i = near[n], a = i === red ? smooth(-1, -.6, p) : smooth(at[i] - FADE, at[i], p); if (a <= 0) continue; const [x, y] = G.at(px[i], py[i]), W = z * cc / big, H = z * cr / big; M.rect(x - W / 2, y - H / 2, W, H, a * wm * .62 * (i === red ? 1 : level(hash(i + 11), .3)), col.fg); }
        if (wf > .004) fine.draw(t, col.fg, opt(wf * up)); if (midA && wm > .004 && wf < 1) midA.draw(t, col.fg, opt(wm * (1 - wf) * up)); if (midB && wm > .004) midB.draw(t, col.fg, opt(wm * up)); if (wm < 1 && dotN) dotN.draw(t, col.fg, opt((1 - wm) * dim, .5)); dotF.forEach((d, j) => { if (d) d.draw(t, col.fg, opt(dim * ball(w, j), .5)); });
        const [rx, ry] = G.at(0, 0); if (wm < 1 && p > 0) M.rect(rx - CF * k / 2, ry - CF * k / 2, CF * k, CF * k, shade(red) * (1 - wm) * dim * (1 - melt), col.fg);
        // 前几级的框：上一屏看见的那一整组，缩到这里来了。数据暗的时候框也跟着暗
        for (let j = 0; j < J - 1; j++) { const a = smooth(j + 1.02, j + 1.35, p) * (1 - melt); if (a <= 0) continue; const g = GRP[j], m = (q - CF) / 2 + (j ? 1 : 0), [x, y] = G.at(g.x0 - m, g.y0 - m), W = (g.w + 2 * m) * k, H = (g.h + 2 * m) * k, s = smooth(18, 60, Math.min(W, H * .6)); M.box(x, y, W, H, 2, a * s * lerp(.42, .8, smooth(5, 26, z)), col.sub); }
        const pad = 2 * lerp(1.5, 15, smooth(20, 320, z)), sd = Math.max(LEAST, z + pad), A0 = Math.max(LEAST, CF * k), fw = lerp(Math.max(LEAST, z * cc / big + pad), A0, melt), fh = lerp(Math.max(LEAST, z * cr / big + pad), A0, melt), lw = lerp(lerp(sd / 2 + 1, lerp(3.5, 5.5, smooth(30, 300, z)), smooth(LEAST + 1, LEAST + 9, sd)), A0 / 2 + 1, melt * melt); M.box(rx - fw / 2, ry - fh / 2, fw, fh, lw, smooth(-1, -.93, p), col.hot);
      }
      // 大数。「至少」「约」的位置一开拍就留出来，数到了才把字补上，数完以后不再挪
      const big1 = (v, l, x, a, u) => { if (l.pre) text(l.pre, NUM.x, NUM.y, 40, { a: a * u, c: S.c.sub }); num(fmt(v), l.unit, NUM.x + x, NUM.y, 120, { a }); };
      const names = (j, a) => { const s = side[j], n = s.rows.length; s.rows.forEach((v, i) => text(v, 1824, NUM.y - 54 * (n - 1 - i), 40, { al: 'right', a, max: s.room, c: s.sub && i === n - 1 ? S.c.sub : null })); S.source((j ? L[j - 1] : one).from || D.from, a); };

      return {
        beats,
        frame(b, t, from) {
          const fr = k => k === b ? from : S.froms[k] != null ? S.froms[k] : beats[k - 1].ms, prog = (k, s) => k === 0 ? go(0, s) - 1 : lerp(prog(k - 1, fr(k)), k, go(k, s)), room = (k, s) => k === 0 ? preW(one) : lerp(room(k - 1, fr(k)), preW(L[k - 1]), ease(seg(s, 0, 700)));
          if (b <= J) { const p = prog(b, t); chips(p, b === J ? wave(t - beats[b].ms) : calm); big1(count(p), b ? L[b - 1] : one, room(b, t), b ? 1 : smooth(200, 700, t), seg(p, b - .012, b)); names(b, b ? smooth(200, 800, t) : smooth(500, 1100, t)); return; }
          const p0 = prog(J, from), over = from - beats[J].ms, set = p0 < J ? 900 : Math.max(SET, over > 0 ? 700 : 0), p = lerp(p0, J, ease(seg(t, 0, set))), T = t - set, w = wave(over); if (T < 0) chips(p, { a: w.a * (1 - smooth(0, set, t)), f: wave(over + t).f }, smooth(0, set, t));
          else {
            const e = ease(seg(T, GO * .5, END - FLY * .3)), G = GW.tilt({ x: 0, y: 0, ax: lerp(RX, 960, e), ay: lerp(RY, AY, e), k: 1, el: P.tilt * e }), W2 = wave(t - beats[b].ms), v = tiled ? smooth(0, 600, T) : 1, o = { ...G, gate: [9, 1], square: true, min: .5 };
            if (v < 1) for (const d of [dotN, ...dotF]) if (d) d.draw(1e7, col.fg, { ...o, low: 1 - v }); homes.forEach((h, j) => { if (h) h.draw(T, col.fg, { ...o, low: v * ball(W2, j) }); });
            for (const r of RH) { const u = seg(T, r.a, r.e), z = ease(u), [x, y] = G.at(lerp(r.x0, r.x, z), lerp(r.y0, r.y, z)), s = lerp(r.s0, r.s1, z); M.rect(x - s / 2, y - r.h * 4 * u * (1 - u) - s / 2, s, s, 1, col.hot); } if (reds) reds.draw(T, col.hot, { ...G, square: true, min: .5 });
          }
          // 红的几户落定，数停一下就收起来。等别的开始落地，再接着数
          const n = landed[clamp(Math.floor(T / 10), 0, landed.length - 1)], gone = pour - hush > 1500 ? smooth(hush + 800, hush + 1100, T) * (1 - smooth(pour - 60, pour + 240, T)) : 0;
          big1(n, I, preW(I), smooth(FIRST - 60, FIRST + 260, T) * (1 - gone), seg(T, END - 300, END + 100)); const a = smooth(END - FLY * .45, END - FLY * .1, T), k = wet.rows.length; wet.rows.forEach((s, i) => text(s, NUM.x, NUM.y - 122 - 54 * (k - 1 - i), 40, { a, c: i < wet.via ? S.c.sub : null, max: 640 })); S.source(I.from || D.from, smooth(300, 900, t));
        },
        cues: b => {
          if (b === 0) return [[200, 'rain', { d: 2.2, n: 160, p0: 9, p1: 14, v: .22 }], [2600, 'bell', { p: 7, v: .28, d: 3 }]];
          if (b <= J) { const when = v => { let x = 0, y = pull[b - 1]; for (let k = 0; k < 24; k++) { const m = (x + y) / 2; if (go(b, m) < v) x = m; else y = m; } return x; }, g = GRP[b - 1], add = g.e - g.s - (b > 1 ? GRP[b - 2].e - GRP[b - 2].s : 1), out = [[60, 'whoosh', { d: pull[b - 1] / 1000 * .8, v: .22 }]]; if (add <= 40) for (let i = g.s; i < g.e && out.length < 42; i++) { if (at[i] > b - 1) out.push([Math.round(when(at[i] - b + 1)), 'dot', { p: 7 + i % 5, v: .32, pan: clamp(px[i] / q / 3, -.6, .6) }]); } else out.push([Math.round(pull[b - 1] * .3), 'rain', { d: pull[b - 1] / 1000 * .62, n: Math.min(300, add), p0: 12, p1: 6, v: .3 }]); out.push([Math.round(pull[b - 1]), 'thud', { v: .3 }]); return out; }
          return [...bells.map((e, i) => [Math.round(SET + e), 'dot', { p: 9 + i % 5, v: .3 }]), [SET + GO, 'whoosh', { d: 2.4, v: .28 }], [Math.round(SET + pour), 'rain', { d: (END - pour) / 1000, n: 300, p0: 14, p1: 7, v: .32 }], [SET + END, 'bell', { p: 5, v: .3, d: 3.5 }]];
        },
        bed: b => b === J + 1 ? ['air', { v: .3 }] : null,
      };
    },
  });
})();
