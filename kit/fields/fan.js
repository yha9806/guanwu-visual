/* 起手　很多条线，每一条有自己的起点。先看一条，再看全部各在各的地方。然后把所有的起点挪到同一处，往哪边偏就看出来了。
   一根线＝一条记录，全都画，一根不少。挪的时候只平移、一起放大同样的倍数，不转、不变形，所以方向和长短的比例都还是原来的。
   叠起来的亮度这样管：先量好每个地方叠了几层（一张 8 像素一格的表），再定这里叠完该多亮，反着算出一根画多淡。单独一根亮 ink，叠得最厚的那一小块亮 glow，中间按次方走。
   叠得厚的地方，长的画得亮一点、短的淡一点，加起来还是那么亮：这样心里看得见丝，不是一块白。
   扇子多大、单独一根多浓，也看全部的线铺开以后占多少：铺得太满就自己收小、压淡，好让四周空着。
   后面几拍：按头尾连线分成几个方向数一遍。每一笔缩成一小段，照方向和长短码成一朵花。有两三类的，一类一朵。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, few, mid, zoom, fmt } = GW, TAU = Math.PI * 2;
  const fail = s => { throw new Error('起手：' + s); };

  // ---------- 版面（1920×1080 上的像素） ----------
  const SHEET = { x: 96, y: 56, w: 1290, h: 912 };                         // 全部的线各在各的地方，铺在这一块。右边留给数
  const FAN = { x: 110, y: 60, w: 1310, h: 950 }, ROSE = { x: 110, y: 70, w: 1360, h: 900 }, PAIR = { x: 110, y: 76, w: 1700, h: 664 };      // 扇子、一朵花、几朵花，各占哪一块
  const RX = 1824, NUMY = 880, SUBY = 950, KEYY = 1012;                    // 右边那一列字：大数、它下面一行、最底下一行
  const NEARX = 760;                                                       // 近看的时候，那一张摆在画面的哪里
  // ---------- 时间（毫秒） ----------
  const FOC = 3000, PULL = 5200, REST = 1300;                              // 近看那一张画多久。退远用多久。每一拍最后停多久
  const SWEEP = 5200, HUSH = 1200;                                         // 一个方向一个方向数过去用多久。揭晓之前停多久
  const BLOOM = 5200, PART = 3000;                                         // 收成一朵花用多久。分成两朵用多久
  const CATCH = 800;                                                       // 半路按下一拍：上一拍没走完的，这么久补完
  const WAVE = 15000, BEATS = 3, LIFE = 9000;                              // 停住以后的光：一圈多久，一圈里从起点出去几回，一回走多久
  // ---------- 粗细浓淡 ----------
  const FLAT = .6, NEEDLE = .86, SLOPE = .66;                              // 在原来地方时单独一根多浓。花瓣上一小段多浓。扇子从薄到厚亮得多陡
  const HALF = .5, ON = 1.2;                                               // 数方向的时候先压到几成。数到的那一边提到几倍
  const COVER = .14, BUDGET = .072, FAINT = .012;                           // 扇子最多盖住画面的几成。整个画面平均最亮到多少。一根最淡到多少（再淡，256 级灰里就不准了）：轮到比这还淡的，几根里挑一根照这么淡画，加起来一样亮。每一根的线头总是画的
  const CELL = 8, GC = 300, GR = 200, GX = -240, GY = -260;                // 量叠了几层的那张表：一格多大，多少列多少行，左上角在哪
  const MOST = 64000, LIMIT = 24000, BIG = 60;                             // 一帧最多几段。最多收几条。花里一小段最多占多大

  // ---------- 示例数据：用随机数造的起稿，一张 100 笔，画的是碗、罐、瓶、杯、盘、尊 ----------
  const KINDS = [[.4, .36, .345, .31, .235, .13], [.56, .15, .17, .29, .3, .16], [.7, .1, .065, .12, .24, .14], [.46, .2, .195, .19, .18, .15], [.17, .42, .39, .34, .27, .17], [.62, .28, .16, .19, .21, .19]];       // 高，再从口到底五处的半径（一张纸宽＝1）
  function sketches(P, G, rng) {
    const g = () => G.gauss(rng), lines = [], groups = [], sheets = [], NS = Math.max(1, Math.round(P.n / 100)), HOT = Math.floor(NS / 3); let one = 0;
    for (let s = 0; s < NS; s++) {
      const K = KINDS[s === HOT ? 0 : Math.floor(rng() * 6)].map((v, i) => v * (1 + (s === HOT ? .02 : .1) * g())), h = K[0], top = .8 - h, R = K.slice(1), AT = [0, .18, .4, .66, 1], start = lines.length;
      const MT = R.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(4, i + 1); return (R[b] - R[a]) / (AT[b] - AT[a]); }), r = v => { v = clamp(v); let i = 0; while (i < 3 && v > AT[i + 1]) i++; const h = AT[i + 1] - AT[i], u = (v - AT[i]) / h, q = u * u, c = q * u; return (2 * c - 3 * q + 1) * R[i] + (c - 2 * q + u) * h * MT[i] + (3 * q - 2 * c) * R[i + 1] + (c - q) * h * MT[i + 1]; };
      const put = (p, k, back) => { const q = p.map(v => v + .0028 * g()); if (rng() < back) { const w = []; for (let i = q.length - 2; i >= 0; i -= 2) w.push(q[i], q[i + 1]); lines.push({ p: w }); } else lines.push({ p: q }); groups.push(k); sheets.push(s); };
      const bar = (x0, y0, x1, y1, back = .03) => { const o = .05 * Math.abs(g()), e = .07 * Math.abs(g()), dx = x1 - x0, dy = y1 - y0, m = 2 + Math.floor(rng() * 3), p = []; for (let i = 0; i < m; i++) { const u = lerp(-o, 1 + e, i / (m - 1)); p.push(x0 + dx * u, y0 + dy * u); } put(p, 0, back); };
      const side = (d, a, b, m, back) => { const o = .006 * g(), p = []; for (let i = 0; i < m; i++) { const v = lerp(a, b, i / (m - 1)); p.push(.5 + d * (r(v) + o), top + h * v); } put(p, 0, back); };
      const oval = (v, a, b, m, back) => { const w = r(v) * (1 + .02 * g()), p = []; for (let i = 0; i < m; i++) { const q = lerp(a, b, i / (m - 1)) * Math.PI; p.push(.5 - w * Math.cos(q), top + h * v + w * .2 * Math.sin(q)); } put(p, 0, back); };
      // 起形：中轴、桌边、上下左右的边线，再用直线切出外形
      bar(.5, top - .05, .5 + .016 * g(), .82); bar(.12, .83, .88, .83 + .012 * g()); bar(.5 - R[0] - .04, top, .5 + R[0] + .04, top + .01 * g()); bar(.5 - R[4] - .05, .8, .5 + R[4] + .05, .8 + .008 * g());
      const wide = Math.max(...R); for (const d of [-1, 1]) if (rng() < .55) bar(.5 + d * wide, top - .03, .5 + d * wide + .024 * g(), .82, .06);
      if (s === HOT) { one = lines.length; side(-1, 0, .97, 8, 0); }
      for (const d of [-1, 1]) for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) if (rng() < .8) bar(.5 + d * r(AT[i]), top + h * AT[i], .5 + d * r(AT[i + 1]), top + h * AT[i + 1], .07);
      // 外形：口沿一圈，两边的轮廓，脚
      for (let k = 0; k < 6; k++) { const a = k ? rng() * .62 : .02, z = Math.min(1, a + (k ? .18 + .5 * rng() : .96)); oval(0, a, z, 4 + Math.floor(rng() * 5), .05); oval(0, -a, -z, 4 + Math.floor(rng() * 5), .06); }
      for (const d of [-1, 1]) for (let k = 0; k < 8; k++) { const a = Math.max(0, rng() * .8 - .1); side(d, a, Math.min(1, a + .2 + .6 * rng()), 4 + Math.floor(rng() * 5), d < 0 ? .1 : .06); }
      for (let k = 0; k < 2; k++) { oval(1, .05 + .3 * rng(), .7 + .28 * rng(), 5, .05); const a = .5 * rng(); oval(.18 + .5 * rng(), a, a + .15 + .35 * rng(), 5, .05); }
      // 排线：从左上往右下排，暗的那一边密
      const tilt = (45 + 10 * g()) * Math.PI / 180, need = 100 - (lines.length - start), H = [];
      for (let q = 0; H.length < need && q < 4000; q++) {
        const under = rng() < .16, v = .06 + .9 * rng(), x = under ? .5 + R[4] * (.2 + 1.6 * rng()) : .5 + r(v) * (1 - 1.5 * Math.pow(rng(), 1.3)), y = under ? .8 + .015 * rng() : top + h * v, cross = rng() < .1, a = (cross ? Math.PI - tilt : tilt) + .15 * g(), want = clamp(.17 * Math.exp(.6 * g()), .035, .6); let L = 0;
        for (; L < want; L += .008) { const X = x + L * Math.cos(a), Y = y + L * Math.sin(a), w = (Y - top) / h; if (under ? Y > .92 : w > .985 || Math.abs(X - .5) > r(w) * .97) break; } if (L < .03) continue; const c = .012 * g() * L, m = 2 + Math.floor(rng() * 2.4), p = []; for (let i = 0; i < m; i++) { const u = i / (m - 1), k = 4 * u * (1 - u) * c * 6; p.push(x + L * u * Math.cos(a) - k * Math.sin(a), y + L * u * Math.sin(a) + k * Math.cos(a)); } H.push([x * .6 + y, p]);
      }
      H.sort((a, b) => a[0] - b[0]).forEach(q => put(q[1], 1, .035));
    }
    return { lines, groups, names: ['起形', '排线'], sheets, sheetUnit: '张', one, unit: '笔', from: '示例数据' };
  }

  // ---------- 把数据理好，缺什么当场说 ----------
  // 类号、张号可以跳着写，也可以写成字：收成 0、1、2……数字照大小排，字照先后排
  const tidy = a => { const u = [...new Set(a)]; if (u.every(v => typeof v === 'number')) u.sort((x, y) => x - y); const m = new Map(u.map((v, i) => [v, i])); return { keys: u, of: a.map(v => m.get(v)) }; };
  // 经纬度：一经度比一纬度短，越往两极差得越多，直接放进去方向就偏了。用墨卡托（Mercator）铺平，往哪边走是对的。长短再照纬度缩回去
  function flat(L) {
    const R = Math.PI / 180, K = new Float32Array(L.length); return { K, L: L.map((p, i) => { const q = new Array(p.length); let x = +p[0]; for (let k = 0; k < p.length; k += 2) { const la = +p[k + 1]; if (Math.abs(la) > 85 || Math.abs(p[k]) > 360) fail(`geo 开着，第 ${i + 1} 条写的是 ${p[k]}, ${p[k + 1]}。要先写经度、再写纬度，纬度在 85 度以内`); let d = p[k] - x; d -= 360 * Math.round(d / 360); x += d; q[k] = x; q[k + 1] = Math.log(Math.tan(Math.PI / 4 + la * R / 2)) / R; } K[i] = Math.cos((+p[1] + +p[p.length - 1]) / 2 * R); return q; }) };
  }
  function table(D) {
    if (!D || !(Array.isArray(D.lines) || Array.isArray(D.vecs))) fail('没有数据。要给 lines: [{ p: [x, y, x, y, …] }] 或 vecs: [[dx, dy], …]');
    let L = D.lines ? D.lines.map(l => l.p || l) : D.vecs.map(v => [0, 0, v[0], v[1]]), K = null; const n = L.length; if (!n) fail('一条线也没有'); if (n > LIMIT) fail(`有 ${fmt(n)} 条，最多收 ${fmt(LIMIT)} 条。先抽一部分，并在 from 里写明抽了几成`);
    L.forEach((p, i) => { if (!p || p.length < 4 || p.length % 2) fail(`第 ${i + 1} 条的 p 要成对，至少两个点`); for (let k = 0; k < p.length; k++) if (!Number.isFinite(+p[k])) fail(`第 ${i + 1} 条的第 ${k + 1} 个数是 ${p[k]}`); });
    for (const k of ['groups', 'sheets']) if (D[k] && D[k].length !== n) fail(`${k} 有 ${D[k].length} 个，线有 ${n} 条，要一样多`);
    const one = D.one == null ? 0 : D.one; if (!L[one]) fail(`one 写的是第 ${one} 条，没有这一条（从 0 数，一共 ${n} 条）`);
    if (D.dirs && !(Array.isArray(D.dirs) && D.dirs.length >= 3 && D.dirs.length <= 16)) fail('dirs 要写成一串名字，3 到 16 个，从正右开始，顺着钟走');
    if (D.geo) { if (!D.lines) fail('geo 只管 lines。vecs 已经是方向和大小，不用再换'); ({ L, K } = flat(L)); }
    const sh = D.sheets ? tidy(D.sheets) : null, g = D.groups ? tidy(D.groups) : null, names = g ? g.keys.map(k => (D.names && D.names[k]) || String(k)) : null;
    if (names && names.length > 3) fail(`分了 ${names.length} 类，最后一拍最多并排三朵`);
    return { L, K, n, one, up: D.up || D.geo ? -1 : 1, sheets: sh ? sh.of : D.vecs ? L.map((_, i) => i) : null, NS: sh ? sh.keys.length : D.vecs ? n : 1, names: names && names.length > 1 ? names : null, of: g ? g.of : null };
  }
  const at = (a, q) => a[clamp(Math.round((a.length - 1) * q), 0, a.length - 1)], sorted = a => Float32Array.from(a).sort();
  // 占几成：不是全部就不写 100，不到 1 也不写 0，多写一位
  const share100 = (c, n) => { const v = c / n * 100, r = Math.round(v); return c < n && r > 99 ? (Math.floor(v * 10) / 10).toFixed(1) : c && r < 1 ? v.toFixed(1) : String(r); };
  // 方向怎么叫：从正右开始，顺着钟走
  const EIGHT = ['右', '右下', '下', '左下', '左', '左上', '上', '右上'], HALFS = ['右偏下', '下偏右', '下偏左', '左偏下', '左偏上', '上偏左', '上偏右', '右偏上'];
  const called = (N, k, own) => own ? own[k] : N === 4 ? '往' + EIGHT[k * 2] : N === 8 ? '往' + EIGHT[k] : N === 16 ? '往' + (k % 2 ? HALFS[(k - 1) / 2] : EIGHT[k / 2]) : `${(k + 2) % 12 + 1} 点方向`;

  // ---------- 量每个地方叠了几层：lay 把一小段记进表里，抹匀一格，再按位置取。a 是真的几层，b、c 是照长短加过权的（b 缓一点，c 只认最长的那几根） ----------
  function heat() {
    const [A, B, C] = [0, 0, 0].map(() => new Float32Array(GC * GR));
    const blur = a => { const b = new Float32Array(a.length); for (let j = 0; j < GR; j++) for (let i = 0; i < GC; i++) { const q = j * GC + i; b[q] = a[q] * .5 + (i ? a[q - 1] : 0) * .25 + (i < GC - 1 ? a[q + 1] : 0) * .25; } for (let j = 0; j < GR; j++) for (let i = 0; i < GC; i++) { const q = j * GC + i; a[q] = b[q] * .5 + (j ? b[q - GC] : 0) * .25 + (j < GR - 1 ? b[q + GC] : 0) * .25; } };
    return {
      A, lay(x0, y0, x1, y1, w, i, W3) { const dx = x1 - x0, dy = y1 - y0, l = Math.sqrt(dx * dx + dy * dy), m = Math.max(1, Math.ceil(l / 5)), s = l / m * w / (CELL * CELL); for (let k = 0; k < m; k++) { const u = (k + .5) / m, h = Math.floor((x0 + dx * u - GX) / CELL), j = Math.floor((y0 + dy * u - GY) / CELL); if (h >= 0 && j >= 0 && h < GC && j < GR) { const q = j * GC + h; A[q] += s; B[q] += s * W3[0][i]; C[q] += s * W3[1][i]; } } },
      done() { [A, B, C].forEach(blur); return this; },
      at(x, y, o) { const u = clamp((x - GX) / CELL - .5, 0, GC - 1.001), v = clamp((y - GY) / CELL - .5, 0, GR - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, q = j * GC + i, a = (1 - f) * (1 - g), b = f * (1 - g), c = (1 - f) * g, d = f * g; let n = 0; for (const Z of [A, B, C]) o[n++] = Z[q] * a + Z[q + 1] * b + Z[q + GC] * c + Z[q + GC + 1] * d; },
    };
  }
  // 弯的地方留点、直的地方不留：离得不到 tol 的点去掉
  function bends(X, Y, a, z, tol, keep) { if (z - a < 2) return; const dx = X[z] - X[a], dy = Y[z] - Y[a], l = dx * dx + dy * dy; let far = -1, w = -1; for (let q = a + 1; q < z; q++) { const ex = X[q] - X[a], ey = Y[q] - Y[a], u = l > 0 ? clamp((ex * dx + ey * dy) / l) : 0, d = Math.hypot(ex - dx * u, ey - dy * u); if (d > far) { far = d; w = q; } } if (far <= tol) return; keep[w] = 1; bends(X, Y, a, w, tol, keep); bends(X, Y, w, z, tol, keep); }

  GW.field('fan', {
    zh: '起手', en: 'Same origin', face: 'black',
    says: '很多条从各处来的线，挪到同一个起点，往哪边偏、偏多少就看出来了',
    mark: '一根线＝一条记录（一笔、一次迁徙、一阵风），从起点画到终点',
    data: '{ lines: [{ p: [x, y, x, y, …] }, …] 或 vecs: [[dx, dy], …], one 哪一条是红的, geo 是经纬度, up 纵轴往上为正, groups 每条属于哪一类, names 类名, sheets 每条在第几张上, sheetUnit, dirs 方向自己取名（几个名字就分几个方向）, unit, from }　几十到两万四千条',
    nums: ['lines.*.p.*', 'lines.*.*', 'vecs.*.*', 'one'],
    params: {
      n: { v: 2400, min: 600, max: 18000, step: 600, zh: '示例画几笔', u: '笔', kind: 'data' },
      dirs: { v: 8, min: 4, max: 16, step: 4, zh: '分几个方向数', u: '个', kind: 'data' },
      w: { v: 1.4, min: .7, max: 2.6, step: .1, zh: '一根多粗', u: '像素', kind: 'look' },
      ink: { v: .26, min: .12, max: .6, step: .02, zh: '单独一根多浓', u: '', kind: 'look' },
      glow: { v: .86, min: .4, max: .96, step: .02, zh: '叠得最厚的地方多亮', u: '', kind: 'look' },
      size: { v: 1, min: .6, max: 1.4, step: .05, zh: '扇子多大', u: '倍', kind: 'look' },
      dim: { v: .14, min: .04, max: .4, step: .02, zh: '没点到的留多亮（0—1）', u: '', kind: 'look' },
      gather: { v: 10000, min: 5000, max: 18000, step: 500, zh: '全部挪过去用多久', u: '毫秒', kind: 'time' },
    },
    notData: ['近看时先画哪几根', '飞过去走的路（直线）和一根飞多久（远的久一点）', '叠起来的亮度（叠得越厚，一根画得越淡，厚的地方长的亮一点、短的淡一点，只为看得见丝）', '扇子放多大（线铺得太满就收小）', '一个方向一个方向数过去的快慢，那道弧画在多远（刚好在线头外面）', '停住以后从起点出去的光（往哪头走是数据，几时走、走多快不是）', '转成一圈以后，一小段画多长（照长短开了方，长的没有真那么长）', '红的那一根画得粗一点，起点上一直有一个点（只为找得到）'],
    sample: sketches,
    build(S, P, D) {
      const { M, text, num, col } = S, A = table(D), { L, K, n, one, up, names, of, sheets, NS } = A, unit = D.unit || '条', SU = D.sheetUnit || '张', N = D.dirs ? D.dirs.length : P.dirs, DA = TAU / N, PD = GW.fields.fan.params, o2 = [0, 0, 0];

      // ---- 一、各在各的地方：一张一格，都用同一把尺子。plane＝退到底时屏上的像素 ----
      let x0 = 1e30, x1 = -1e30, y0 = 1e30, y1 = -1e30; const vec = !D.lines; for (const p of L) for (let k = 0; k < p.length; k += 2) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); y0 = Math.min(y0, p[k + 1] * up); y1 = Math.max(y1, p[k + 1] * up); }
      const bw = Math.max(x1 - x0, 1e-9), bh = Math.max(y1 - y0, 1e-9); let k1, OF;
      if (vec) { const g = GW.grid(n, { ...SHEET, aspect: 1 }), far = at(sorted(L.map(p => Math.hypot(p[2], p[3]))), .95) || 1; k1 = g.cw * 1.5 / far; const dy = (SHEET.h - g.H) / 2; OF = s => { const [a, b] = g.at(s); return [a + g.cw / 2, b + g.ch / 2 + dy, g.cw]; }; }
      else { const as = clamp(bw / bh, .25, 4), g = NS > 1 ? GW.grid(NS, { ...SHEET, aspect: as }) : { cw: SHEET.w, ch: SHEET.h, H: SHEET.h, at: () => [SHEET.x, SHEET.y] }; k1 = Math.min(g.cw / bw, g.ch / bh) * (NS > 1 ? .98 : 1); const dy = (SHEET.h - g.H) / 2; OF = s => { const [a, b] = g.at(s); return [a + g.cw / 2 - (x0 + x1) / 2 * k1, b + g.ch / 2 + dy - (y0 + y1) / 2 * k1, g.ch, a + g.cw / 2, b + g.ch / 2 + dy]; }; }
      const PO = new Int32Array(n + 1); for (let i = 0; i < n; i++) PO[i + 1] = PO[i] + L[i].length / 2;
      const F = m => new Float32Array(m), PX = F(PO[n]), PY = F(PO[n]), PU = F(PO[n]), KP = F(PO[n]), LEN = F(n), FIX = F(n).fill(1), SX = F(n), SY = F(n), ANG = F(n), CH = F(n), FAR = F(n), ex = [F(n), F(n), F(n), F(n)];      // PX PY：离自己的起点多远，PU：走到全长的几分，FIX：经纬度铺平以后要缩回去几倍，ex：往右左下上各伸出去多远
      for (let i = 0; i < n; i++) {
        const p = L[i], [ox, oy] = OF(sheets ? sheets[i] : 0), f = FIX[i] = K ? K[i] : 1; SX[i] = ox + p[0] * k1; SY[i] = oy + p[1] * up * k1; let l = 0, px = 0, py = 0, r = 0, a = 0, b = 0, c = 0, d = 0;
        for (let k = 0, q = PO[i]; k < p.length; k += 2, q++) { const x = (p[k] - p[0]) * k1, y = (p[k + 1] - p[1]) * up * k1; l += Math.hypot(x - px, y - py); PX[q] = px = x; PY[q] = py = y; PU[q] = l; r = Math.max(r, x * x + y * y); a = Math.max(a, x); b = Math.max(b, -x); c = Math.max(c, y); d = Math.max(d, -y); }
        for (let q = PO[i]; q < PO[i + 1]; q++) PU[q] /= l || 1; LEN[i] = l * f; CH[i] = Math.hypot(px, py) * f; ANG[i] = Math.atan2(py, px); FAR[i] = Math.sqrt(r) * f; ex[0][i] = a * f; ex[1][i] = b * f; ex[2][i] = c * f; ex[3][i] = d * f;
      }
      const byLen = Array.from({ length: n }, (_, i) => i).sort((a, b) => LEN[a] - LEN[b] || a - b), WT = [F(n), F(n)]; byLen.forEach((i, q) => { const r = (q + .5) / n; WT[0][i] = .06 + 3.76 * Math.pow(r, 3); WT[1][i] = .1 + 22.5 * Math.pow(r, 24); });       // WT：照长短排第几，长的分得多、短的分得少，平均 1 份。只在叠得厚的地方用：叠几十层用第一套，几百层用第二套
      const LOT = F(n), lot = (a, i, end) => a >= FAINT || end || LOT[i] < a / FAINT ? Math.max(a, FAINT) : 0; for (let i = 0; i < n; i++) LOT[i] = GW.hash(i * 7 + 3);
      const pull = (o, i) => { const L = o[0], h = L / (L + 8), z = smooth(15, 170, L), a = WT[0][i] * L / Math.max(o[1], 1e-6), b = WT[1][i] * L / Math.max(o[2], 1e-6); return 1 - h + h * lerp(a, Math.min(b, L), z); };

      // ---- 二、分方向：头尾连一条线，朝哪边算哪边。头尾碰在一起的不算方向 ----
      const SEC = new Int8Array(n), count = new Array(N).fill(0); let none = 0; for (let i = 0; i < n; i++) if (CH[i] < LEN[i] * .05 || !LEN[i]) { SEC[i] = -1; none++; } else { SEC[i] = Math.round(ANG[i] / DA + N) % N; count[SEC[i]]++; }
      if (none === n) fail('每一条都是头尾碰在一起，说不出往哪边走。这种画法不合适');
      const peak = c => { const m = Math.max(...c); return m ? c.map((v, s) => v === m ? s : -1).filter(s => s >= 0) : []; }, say = p => p.length > 2 ? `${p.length} 个方向一样多` : p.map(s => called(N, s, D.dirs)).join('、');       // 真有一样多的：并排第一，都点亮
      const TOP = peak(count), top = TOP[0], win = count.map((_, s) => TOP.includes(s)), title = `${say(TOP)}，${TOP.length > 1 ? '各 ' : ''}${fmt(count[top])} ${unit}`;

      // ---- 三、镜头 ----
      const mine = sheets ? sheets[one] : 0, same = []; for (let i = 0; i < n; i++) if (sheets && sheets[i] === mine) same.push(i); const paged = NS > 1 && same.length >= 8, box = OF(mine), FULL = { x: 960, y: 540, w: 1920 };
      const kn = paged ? Math.max(1, 880 / box[2]) : clamp(380 / Math.max(LEN[one] / FIX[one], 1), .3, 60), mx = (() => { let a = 0, b = 0; for (let q = PO[one]; q < PO[one + 1]; q++) { a += PX[q]; b += PY[q]; } const m = PO[one + 1] - PO[one]; return [SX[one] + a / m, SY[one] + b / m]; })(), cc = paged ? [box[3], box[4]] : mx, CAM = { x: cc[0] + (960 - NEARX) / kn, y: cc[1], w: 1920 / kn }, OUT = zoom(CAM, FULL);
      const wide = k => clamp(P.w * lerp(Math.min(1, Math.sqrt((paged ? box[2] : 230) / 230)), 1.9, smooth(Math.log(1), Math.log(Math.max(1.01, kn)), Math.log(k))), .55, 6), W1 = wide(1);
      // 在原来的地方也先量叠了几层：一张图上几千条压在一起，不减淡就是一块白
      { const T = heat(), f = -Math.log(1 - FLAT); for (let i = 0; i < n; i++) for (let q = PO[i]; q + 1 < PO[i + 1]; q++) T.lay(SX[i] + PX[q], SY[i] + PY[q], SX[i] + PX[q + 1], SY[i] + PY[q + 1], W1, i, WT); T.done(); for (let i = 0; i < n; i++) for (let q = PO[i]; q < PO[i + 1]; q++) { T.at(SX[i] + PX[q], SY[i] + PY[q], o2); KP[q] = lot(1 - Math.exp(-f / Math.sqrt(1 + o2[0] * o2[0] / 1.4) * pull(o2, i)), i, q === PO[i + 1] - 1); } }

      // ---- 四、同一个起点：平移，一起放大。先照 99.5% 的线定大小和位置，最长的几根放得下就往里挪一点。铺得太满再收小。红的那一根一定整根在屏里 ----
      const RMIN = 78 / (2 * Math.sin(Math.PI / Math.max(4, N))), EQ = ex.map(e => at(sorted(e), .995)), EM = ex.map(e => at(sorted(e), 1)), ER = ex.map(e => e[one]);      // RMIN：标的数离起点至少多远，旁边两个才不挤
      const inside = (v, lo, hi) => lo <= hi ? clamp(v, lo, hi) : v, place = s => [clamp(inside(FAN.x + FAN.w / 2 - (EQ[0] - EQ[1]) / 2 * s, 24 + EM[1] * s, 1896 - EM[0] * s), RMIN + 145, 1340), clamp(inside(FAN.y + FAN.h / 2 - (EQ[2] - EQ[3]) / 2 * s, 24 + EM[3] * s, 1056 - EM[2] * s), RMIN + 70, 950 - RMIN)], outside = (s, e, m) => { const [ox, oy] = place(s); return ox + e[0] * s > 1920 - m || ox - e[1] * s < m || oy + e[2] * s > 1080 - m || oy - e[3] * s < m; };
      const spread = (s, w, step) => { const T = heat(), [ox, oy] = place(s); for (let i = 0; i < n; i += step) { const k = s * FIX[i]; for (let q = PO[i]; q + 1 < PO[i + 1]; q++) T.lay(ox + PX[q] * k, oy + PY[q] * k, ox + PX[q + 1] * k, oy + PY[q + 1] * k, w * step, i, WT); } return T.done(); };
      const seenCells = (T, f) => { let s = 0; for (let j = 33; j < 167; j++) for (let i = 30; i < 270; i++) { const v = T.A[j * GC + i]; if (v > .004) s += f(v); } return s / (134 * 240); }, core = T => Math.max(1, sorted(T.A)[GC * GR - 40]), more = (ink, glow) => Math.max(0, Math.log(1 - glow) / Math.log(1 - ink) - 1), rich = (v, c) => Math.pow(Math.min(v / c, 1.2), SLOPE);      // core：最厚的 40 格（约一个半径 28 像素的圆）至少叠了几层
      let s2 = Math.min(FAN.w / Math.max(EQ[0] + EQ[1], 1e-6), FAN.h / Math.max(EQ[2] + EQ[3], 1e-6)), T2; const few1 = Math.max(1, Math.floor(n / 3000)), s9 = s2 * .55;
      for (let k = 0; k < 4; k++) { T2 = spread(s2, PD.w.v, few1); const c = seenCells(T2, v => 1 - Math.exp(-v)); if (c <= COVER * 1.03 || s2 <= s9) break; s2 = Math.max(s9, s2 * Math.max(.75, Math.pow(COVER / c, .7))); if (k === 3) T2 = spread(s2, PD.w.v, few1); }
      for (let f = 1; f > .7; f -= .02) if (!outside(s2 * f, EM, 23)) { s2 *= f; break; }          // 最长的几根也收进屏里。要收到七成还不行的，就让它伸出去，免得别的都看不清
      // 单独一根多浓：照默认的参数算，整个画面平均亮过 BUDGET 就一起压淡
      let gain = 1; { const c = core(T2), b = g => { const ink = 1 - Math.pow(1 - PD.ink.v, g), I = -Math.log(1 - ink), m = more(ink, PD.glow.v); return seenCells(T2, v => 1 - Math.exp(-I * (v < 1 ? v : 1 + m * rich(v, c)))); }; if (b(1) > BUDGET) { let a = .25, z = 1; for (let k = 0; k < 7; k++) { const g = (a + z) / 2; if (b(g) > BUDGET) z = g; else a = g; } gain = (a + z) / 2; } }
      s2 *= P.size; while (outside(s2, ER, 40)) s2 *= .97; const [OX, OY] = place(s2);
      // 把每一根切成小段，好让浓淡沿着线变：靠近起点切得细。弯的地方留点。根数多，切得粗一点，叠在一起看不出来
      let NEAR0, STEP, GAP, TOL; const keep = new Uint8Array(PO[n]), wake = i => {
        const a = PO[i], z = PO[i + 1] - 1, l = LEN[i] * s2 || 1, C = [], O = []; for (let q = a; q <= z; q++) keep[q] = 0; keep[a] = keep[z] = 1; bends(PX, PY, a, z, TOL / (s2 * FIX[i]), keep); const j = .7 + .6 * GW.hash(i); for (const d of NEAR0) if (d * j < l - GAP) C.push(d * j / l); for (let d = (112 + STEP) * j; d < l - STEP * .3; d += STEP) C.push(d / l);
        for (let q = a, c = 0, last = -1; q <= z; q++) { if (!keep[q]) continue; const u = q === z ? 1 : PU[q]; while (c < C.length && C[c] < u - GAP / l) { if (C[c] > last + GAP / l) { O.push(C[c]); last = C[c]; } c++; } O.push(u); last = u; } return O; };
      for (let k = 0, st = Math.max(1, Math.floor(n / 2500)); k < 7; k++) { NEAR0 = [[7, 16, 29, 48, 76, 112], [12, 28, 60, 112], [18, 56, 112], [40, 112], [84], [84], [84]][k]; GAP = [3, 6, 9, 14, 22, 30, 40][k]; STEP = [34, 50, 70, 120, 240, 600, 900][k]; TOL = [.3, .4, .6, .9, 1.4, 2.2, 3.5][k]; let sum = 0; for (let i = 0; i < n; i += st) sum += (wake(i).length - 1) * st; if (sum < MOST) break; }
      const VO = new Int32Array(n + 1), vx = [], vy = [], vu = [], vp = []; for (let i = 0; i < n; i++) { let q = PO[i]; for (const u of wake(i)) { while (q < PO[i + 1] - 2 && PU[q + 1] < u) q++; const f = clamp((u - PU[q]) / Math.max(1e-9, PU[q + 1] - PU[q])); vx.push(lerp(PX[q], PX[q + 1], f)); vy.push(lerp(PY[q], PY[q + 1], f)); vp.push(lerp(KP[q], KP[q + 1], f)); vu.push(u); } VO[i + 1] = vx.length; }
      const NV = vx.length, VX = Float32Array.from(vx), VY = Float32Array.from(vy), VU = Float32Array.from(vu), VP = Float32Array.from(vp), KA = F(NV), KB = F(NV);
      // 一根画多淡：叠 L 层，当成 1＋MORE·(L/CORE)^SLOPE 层来画
      T2 = spread(s2, P.w, 1); const ink = 1 - Math.pow(1 - P.ink, gain), INK = -Math.log(1 - ink), CORE = core(T2), MORE = more(ink, P.glow), LOW = FAINT / INK, share = (v, a, b, i, end) => { const z = KA[v] * a + KB[v] * b; return z > 1 ? 1 : z >= LOW ? z : end || LOT[i] * LOW < z ? LOW : 0; }, KF = F(NV);
      for (let i = 0; i < n; i++) { const k = s2 * FIX[i]; for (let v = VO[i]; v < VO[i + 1]; v++) { T2.at(OX + VX[v] * k, OY + VY[v] * k, o2); const l = Math.max(1, o2[0]), p = pull(o2, i); KA[v] = p / l; KB[v] = p * MORE * rich(l, CORE) / l; KF[v] = share(v, 1, 1, i, v === VO[i + 1] - 1); } }
      // 到位以后每一小段的两头在哪，先算好：几万段一帧要画完
      const GX0 = F(NV), GY0 = F(NV), CUT = F(NV); for (let i = 0; i < n; i++) { const k = s2 * FIX[i]; for (let v = VO[i]; v < VO[i + 1]; v++) { GX0[v] = OX + VX[v] * k; GY0[v] = OY + VY[v] * k; if (v > VO[i]) { const l = Math.hypot(GX0[v] - GX0[v - 1], GY0[v] - GY0[v - 1]); CUT[v] = l * l > 5.8 * P.w * P.w ? P.w * .42 / l : 0; } } }

      // ---- 五、每个方向的弧画在多远，数标在哪：都在线头外面，不压着亮的地方 ----
      const tw = Math.max(S.width(title, 40), 330), span = s => { const a = []; for (let i = 0; i < n; i++) if (SEC[i] === s) a.push(FAR[i]); return a.length ? at(sorted(a), .98) * s2 : 0; };
      const free = (c, d) => { let r = Math.min(c > .01 ? (1420 - OX) / c : 1e9, c < -.01 ? (OX - 142) / -c : 1e9, d > .01 ? (945 - OY) / d : 1e9, d < -.01 ? (OY - 62) / -d : 1e9); while (r > 90 && OX + c * r + 50 > RX - tw - 30 && OY + d * r > 670) r -= 6; return r; };
      const edge = f => { const c = Math.cos(f), d = Math.sin(f); return Math.min(c > .01 ? (1880 - OX) / c : 1e9, c < -.01 ? (OX - 40) / -c : 1e9, d > .01 ? (1040 - OY) / d : 1e9, d < -.01 ? (OY - 40) / -d : 1e9); };
      const RS = [], spot = []; for (let s = 0; s < N; s++) { const c = Math.cos(s * DA), d = Math.sin(s * DA), half = 14 + 34 * Math.abs(c), arc = Math.min(edge((s - .5) * DA), edge((s + .5) * DA)) - 12, r = clamp(span(s) + 30 + half, RMIN + half - 14, Math.max(RMIN, Math.min(free(c, d), arc + half + 14))); spot.push([OX + c * r, OY + d * r + 10]); RS.push(Math.max(40, r - half - 14)); }

      // ---- 六、收成花：一小段＝一笔。一个方向一瓣，短的在里、长的在外，同一圈里照角度排。瓣的面积＝笔数 ----
      const wrap = a => a - TAU * Math.round(a / TAU);
      function flower(list) {
        const X = F(list.length), Y = F(list.length), R = F(list.length), pet = Array.from({ length: N }, () => []), core = []; list.forEach((i, q) => (SEC[i] < 0 ? core : pet[SEC[i]]).push(q)); const r0 = Math.max(2.6, .56 * Math.sqrt(core.length) + 1.4), tip = new Array(N).fill(r0); core.forEach((q, k) => { [X[q], Y[q]] = GW.disc(k, .5); R[q] = Math.hypot(X[q], Y[q]); });
        pet.forEach((Q, s) => { for (let k = 0, a = 0; a < Q.length; k++) { const r = r0 + 1.34 * k, m = Math.max(1, Math.floor(r * DA * .95)), row = Q.slice(a, a + m).sort((u, v) => wrap(ANG[list[u]] - s * DA) - wrap(ANG[list[v]] - s * DA)); row.forEach((q, j) => { const f = s * DA + ((j + .5) / row.length - .5) * DA * .95 * (row.length === m ? 1 : row.length / m); X[q] = r * Math.cos(f); Y[q] = r * Math.sin(f); R[q] = r; }); a += m; tip[s] = r + .7; } });
        const lim = [0, 0, 0, 0]; for (let q = 0; q < X.length; q++) { lim[0] = Math.max(lim[0], X[q]); lim[1] = Math.max(lim[1], -X[q]); lim[2] = Math.max(lim[2], Y[q]); lim[3] = Math.max(lim[3], -Y[q]); } return { X, Y, R, tip, lim: lim.map(v => v + 1), far: Math.max(...tip) };
      }
      const F1 = flower(byLen), p1 = Math.min(BIG, (ROSE.w - 130) / (F1.lim[0] + F1.lim[1]), (ROSE.h - 90) / (F1.lim[2] + F1.lim[3])), C1 = [ROSE.x + ROSE.w / 2 - (F1.lim[0] - F1.lim[1]) / 2 * p1, ROSE.y + ROSE.h / 2 - (F1.lim[2] - F1.lim[3]) / 2 * p1];
      const AX = F(n), AY = F(n), AR = F(n), BX = F(n), BY = F(n), BR = F(n), RANK = F(n); byLen.forEach((i, q) => { AX[i] = C1[0] + F1.X[q] * p1; AY[i] = C1[1] + F1.Y[q] * p1; AR[i] = F1.R[q] / F1.far; RANK[i] = q / n; });
      let two = null, p2 = 1, nameSize = 40; if (names) {
        // 一朵占一栏，栏宽照花的大小分，最窄 440。放不下就几朵一起缩小
        const G = names.length, ls = names.map((_, k) => byLen.filter(i => of[i] === k)), fs = ls.map(flower), W = fs.map(f => f.lim[0] + f.lim[1]), U = Math.max(...fs.map(f => f.lim[3])), V = Math.max(...fs.map(f => f.lim[2])), far = Math.max(...fs.map(f => f.far)), slot = p => W.map(w => Math.max(w * p + 60, 440)), sum = a => a.reduce((x, y) => x + y, 0);
        p2 = Math.min(BIG, PAIR.h / (U + V)); while (sum(slot(p2)) > PAIR.w) p2 *= .97; const extra = (PAIR.w - sum(slot(p2))) / G, cw = slot(p2).map(v => v + extra), cy = PAIR.y + (PAIR.h - (U + V) * p2) / 2 + U * p2;
        // 类名照栏宽收小，收到 28 号还放不下就折成两行
        nameSize = [40, 34, 28].find(z => names.every((s, k) => S.width(s, z) <= cw[k] - 36)) || 28; const fold = (s, w) => { if (S.width(s, nameSize) <= w) return [s]; let j = s.length; while (j > 1 && S.width(s.slice(0, j), nameSize) > w) j--; const b = s.lastIndexOf(' ', j); if (b > j * .5) j = b; const r = s.slice(j).trim(); if (S.width(r, nameSize) > w) fail(`类名「${s}」太长，两行也放不下。${G} 类的时候，一个名字最多约 ${Math.floor(w / 28) * 2} 个汉字`); return [s.slice(0, j).trim(), r]; };
        let x = PAIR.x; two = fs.map((f, k) => { const m = x + cw[k] / 2, cx = m - (f.lim[0] - f.lim[1]) / 2 * p2; x += cw[k]; ls[k].forEach((i, q) => { BX[i] = cx + f.X[q] * p2; BY[i] = cy + f.Y[q] * p2; BR[i] = f.R[q] / far; }); const c = new Array(N).fill(0); ls[k].forEach(i => { if (SEC[i] >= 0) c[SEC[i]]++; }); const t = peak(c), nm = fold(names[k], cw[k] - 36), full = S.width(fmt(ls[k].length), 96, { f: 'serif', w: 300 }) + 14 + S.width(unit, 40) < cw[k] - 30; return { x: m, w: cw[k] - 36, n: ls[k].length, nm, unit: full ? unit : '', s: t.length ? `${say(t)} ${share100(c[t[0]], ls[k].length)}%` : '不分方向' }; });
      }

      // ---- 七、时间 ----
      const line = F(n), seen = new Map(), tot = new Map(); for (let i = 0; i < n; i++) { const s = sheets ? sheets[i] : 0; tot.set(s, (tot.get(s) || 0) + 1); } for (let i = 0; i < n; i++) { const s = sheets ? sheets[i] : 0, k = seen.get(s) || 0; seen.set(s, k + 1); line[i] = k / tot.get(s); }      // 在自己那一张里排第几：0—1
      const dist = i => Math.hypot(SX[i] - SX[one], SY[i] - SY[one]), nearby = paged ? same.filter(i => i !== one) : Array.from({ length: n }, (_, i) => i).filter(i => i !== one).sort((a, b) => dist(a) - dist(b)), first = paged ? nearby : nearby.slice(0, 60), rest = paged ? Array.from({ length: n }, (_, i) => i).filter(i => sheets[i] !== mine) : nearby.slice(60);
      const G0t = F(n), G1t = F(n), born = (i, t) => { G0t[i] = t; G1t[i] = t + 160 + Math.min(700, LEN[i] * 2.2); }; first.forEach((i, k) => born(i, 400 + FOC * few((k + .5) / first.length))); const P0 = 400 + FOC + 500, P1 = P0 + PULL, LAST = P1 - 760;
      // 镜头框到哪里，哪里才开始画：数和看得见的对得上
      const pan = Array.from({ length: 61 }, (_, j) => OUT(run(j / 60, .35))), enter = (x, y) => { let j = 0; while (j < 60 && (Math.abs(x - pan[j].x) > pan[j].w * .5 || Math.abs(y - pan[j].y) > pan[j].w * .28)) j++; return Math.min(LAST - 200, P0 + PULL * j / 60); }, gate = new Map(); rest.forEach((i, k) => { if (paged) { const s = sheets[i]; if (!gate.has(s)) { const b = OF(s); gate.set(s, enter(b[3], b[4])); } born(i, lerp(gate.get(s), LAST, mid(line[i] * .97 + .03 * GW.hash(i)))); } else born(i, Math.max(P0 + 200 + (PULL - 960) * mid(k / rest.length), enter(SX[i], SY[i]))); }); const births = Float32Array.from(G0t).sort(), alive = T => { let lo = 0, hi = n; while (lo < hi) { const m = lo + hi >> 1; if (births[m] <= T) lo = m + 1; else hi = m; } return Math.max(1, lo); };
      const B0 = 300 + clamp(LEN[one] / FIX[one] * kn * 3.4, 900, 2600), E0 = F(n), E1 = F(n), order = Array.from({ length: n }, (_, i) => i).filter(i => i !== one).sort((a, b) => line[a] - line[b] || a - b), far = i => Math.hypot(SX[i] - OX, SY[i] - OY), LAG = 1500, FLY = i => 850 + far(i) * .75; E0[one] = 250; E1[one] = 250 + FLY(one) * 1.15; const longest = 850 + 1920 * .75, SPAN = Math.max(1500, P.gather - LAG - longest * .8); order.forEach((i, k) => { E0[i] = LAG + SPAN * few((k + .5) / n); E1[i] = Math.min(P.gather, E0[i] + FLY(i)); });
      const R0 = F(n), LQ = at(sorted(LEN), .97) || 1, NX = F(n), NY = F(n); for (let i = 0; i < n; i++) { const l = SEC[i] < 0 ? .1 : .3 + .96 * Math.sqrt(Math.min(1, LEN[i] / LQ)); NX[i] = Math.cos(ANG[i]) * l; NY[i] = Math.sin(ANG[i]) * l; } for (let i = 0; i < n; i++) R0[i] = 200 + (BLOOM - 1700) * mid(RANK[i]); const RF = 1500, SW = SWEEP / N, LIT = 700 + SWEEP + HUSH;
      const beats = [{ ms: Math.round(B0 + 1100), zh: `一${unit}，从哪里起` }, { ms: P1 + REST, zh: '全部，各在各的地方' }, { ms: P.gather + REST, zh: '挪到同一个起点', loop: true }, { ms: LIT + 900 + REST, zh: '往哪边的最多', loop: true }, { ms: BLOOM + 300 + REST, zh: `一小段＝一${unit}，一个方向一瓣`, loop: true }]; if (two) beats.push({ ms: PART + 900 + REST, zh: '几类分开看', loop: true });

      // ---- 八、画 ----
      const RMAX = at(sorted(LEN), .998) * s2, soft = x => x / (1 + x * (.5 + x / 12));       // soft：1−e^(−x) 的快算法
      const cut = (x0, y0, x1, y1, w, a, b, c) => { const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, q = l > 5.8 * w * w && a + b > .07 ? w * .42 / Math.sqrt(l) : 0; M.line(x0 + dx * q, y0 + dy * q, x1 - dx * q, y1 - dy * q, w, a, c, w, b); };      // 半透明的线，两段接头的地方各缩一点，免得叠出一串珠子。红的不透明，不用缩
      const OA = [0, 0, 0], thin = p => clamp(p * .32, .8, 5.5), fat = p => clamp(p * .44, 3, 9);
      function stroke(i, Q, hot) {
        const g = hot ? Q.g0 : ease(seg(Q.T1, G0t[i], G1t[i])); if (g <= 0) return; const e = Q.T2 > 0 ? ease(seg(Q.T2, E0[i], E1[i])) : 0, C = hot ? col.hot : col.fg, pen = hot ? (x0, y0, x1, y1, w, a, b, c) => M.line(x0, y0, x1, y1, w, a, c, w, b) : cut, k = (e < 1 ? Math.exp(lerp(Q.lk, Q.ls, e)) : s2) * lerp(1, FIX[i], e), sx = lerp(Q.X(SX[i]), OX, e), sy = lerp(Q.Y(SY[i]), OY, e), m = Q.T4 > 0 ? ease(seg(Q.T4, R0[i], R0[i] + RF)) : 0, kz = Q.kz; let w = lerp(Q.w, P.w, e); if (hot) { w = Math.max(w * 1.9, 3); OA[0] = sx; OA[1] = sy; OA[2] = m; }
        if (e === 0) { const q1 = PO[i + 1] - 1, z = Math.max(sx, sx + PX[q1] * k), low = Math.max(sy, sy + PY[q1] * k), top = hot ? 1 : FLAT * (1 - smooth(1390, 1480, z) * smooth(640, 740, low)); if (top < .004 || z < -400) return; const on = top / FLAT; for (let q = PO[i], a = hot ? 1 : Math.min(FLAT, KP[q] * kz) * on; q + 1 < PO[i + 1]; q++) { if (PU[q] >= g) break; const u = PU[q + 1] <= g ? 1 : (g - PU[q]) / (PU[q + 1] - PU[q]), b = hot ? 1 : Math.min(FLAT, KP[q + 1] * kz) * on; pen(sx + PX[q] * k, sy + PY[q] * k, sx + lerp(PX[q], PX[q + 1], u) * k, sy + lerp(PY[q], PY[q + 1], u) * k, w, a, b, C); a = b; } return; }
        let nx = 0, ny = 0, cx = 0, cy = 0, na = 0; if (m > 0) {
          const h = Q.T5 > 0 && two ? ease(seg(Q.T5, 100 + 500 * AR[i], 100 + 500 * AR[i] + PART - 700)) : 0, p = lerp(p1, p2, h), r = lerp(AR[i], BR[i], h), nw = hot ? fat(p) : thin(p), nl = Math.hypot(NX[i], NY[i]) * p, c = hot ? Math.max(.05, 1 - (nw - thin(p)) / Math.max(nl, .01)) : 1; cx = lerp(AX[i], BX[i], h); cy = lerp(AY[i], BY[i], h); nx = NX[i] * p * c; ny = NY[i] * p * c; na = hot ? 1 : NEEDLE * (Q.ring ? 1 + Q.ring(r) : 1); w = lerp(w, nw, m);      // 红的粗一点，两头的圆帽多出来的那一截扣掉，长短还是照数据
          if (m === 1) { M.line(cx - nx / 2, cy - ny / 2, cx + nx / 2, cy + ny / 2, w, na, C); if (hot) { OA[0] = cx - nx / 2; OA[1] = cy - ny / 2; } return; }
        }
        const f = INK * (SEC[i] < 0 ? Q.F[N] : Q.F[SEC[i]]), ka = Q.ka, kb = Q.kb, full = ka === 1, room = m > 0 ? Math.max(1, Math.ceil(14 / Math.max(1, LEN[i] * s2 * (1 - m) / (VO[i + 1] - VO[i])))) : 1, end = VO[i + 1] - 1; let px = 0, py = 0, pa = 0;
        if (e === 1 && m === 0 && !hot) { for (let v = VO[i]; v <= end; v++) { const x = GX0[v], y = GY0[v], a = soft((full ? KF[v] : share(v, ka, kb, i, v === end)) * f); if (v > VO[i] && (a > .003 || pa > .003)) { const q = pa + a > .07 ? CUT[v] : 0, dx = (x - px) * q, dy = (y - py) * q; M.line(px + dx, py + dy, x - dx, y - dy, w, pa, C, w, a); } px = x; py = y; pa = a; } return; }
        for (let v = VO[i]; ; v = Math.min(end, v + room)) { let x = sx + VX[v] * k, y = sy + VY[v] * k, a = 1; if (!hot) { const z = soft((full ? KF[v] : share(v, ka, kb, i, v === end)) * f); a = e < 1 ? lerp(Math.min(FLAT, VP[v] * kz), z, e) : z; } if (m > 0) { x = lerp(x, cx + nx * (VU[v] - .5), m); y = lerp(y, cy + ny * (VU[v] - .5), m); a = lerp(a, na, m); } if (v > VO[i]) { if (a > .003 || pa > .003) pen(px, py, x, y, w, pa, a, C); } else if (hot) { OA[0] = x; OA[1] = y; } px = x; py = y; pa = a; if (v === end) break; }
      }
      // 停住以后：全部的笔同时从起点重新走一遍，短的先灭，长的走得远
      function pulse(w, amp, F) {
        const lap = w % WAVE, dots = n <= 9000; for (let j = -BEATS + 1; j < BEATS; j++) {
          const q = (lap - j * WAVE / BEATS) / LIFE; if (q <= 0 || q >= 1 || (j < 0 && w < WAVE)) continue; const d = RMAX * 1.02 * q, on = amp * smooth(0, .03, q), tail = 74;
          for (let i = 0; i < n; i++) {
            const l = LEN[i] * s2, k = s2 * FIX[i], f = SEC[i] < 0 ? F[N] : F[SEC[i]]; if (l + 60 < d || f < .5) continue; const g = Math.min(d, l), last = d > l ? 1 - (d - l) / 60 : 1; let v = VO[i]; const z = VO[i + 1] - 1; while (v < z - 1 && VU[v + 1] * l < g) v++; const u = clamp((g - VU[v] * l) / Math.max(1e-6, (VU[v + 1] - VU[v]) * l)), x = OX + lerp(VX[v], VX[v + 1], u) * k, y = OY + lerp(VY[v], VY[v + 1], u) * k, a = Math.min(.95, soft(lerp(KF[v], KF[v + 1], u) * INK * 2.8)) * on * last; if (a < .004) continue;
            const b = Math.max(0, g - tail), dx = VX[v + 1] - VX[v], dy = VY[v + 1] - VY[v], dl = Math.sqrt(dx * dx + dy * dy) || 1, back = Math.min(g - b, (g - VU[v] * l)); if (d <= l && back > 2) M.line(x - dx / dl * back, y - dy / dl * back, x, y, P.w, 0, col.fg, P.w * 1.3, a * .8); if (dots) M.dot(x, y, 1 + P.w * .55, a, col.fg);
          }
        }
      }
      // 分界画成一道道弧，刚好在线头外面：数到哪一格，那一格的弧亮。最后只留最多的那一格
      const dial = (T3, lit, a) => { if (a <= 0 || T3 <= 0) return; for (let s = 0; s < N; s++) { const p = (T3 - 700 - SW * (s + .5)) / (SW * .62), g = Math.max(Math.exp(-p * p * p * p), win[s] ? lit : 0) * smooth(200, 900, T3) * a; if (g < .004) continue; const R = RS[s], cw = (((s - .5) / N + .25) % 1 + 1) % 1, v = cw + 1 / N; M.ring(OX, OY, R, 1.8, g, col.fg, cw, Math.min(1, v)); if (v > 1) M.ring(OX, OY, R, 1.8, g, col.fg, 0, v - 1); for (const f of [(s - .5) * DA, (s + .5) * DA]) { const c = Math.cos(f), d = Math.sin(f); M.line(OX + c * (R - 9), OY + d * (R - 9), OX + c * (R + 9), OY + d * (R + 9), 1.6, g, col.fg); } } };

      const FL = F(N + 1), view = c => { const k = 1920 / c.w; return [x => 960 + (x - c.x) * k, y => 540 + (y - c.y) * k, k]; };
      return {
        beats,
        frame(b, t, from) {
          // 每一拍有自己的钟。没走完就按了下一拍：那一拍剩下的，CATCH 毫秒补完。连按几下也一样
          const got = q => S.froms[q + 1] != null ? S.froms[q + 1] : q === b - 1 && from != null ? from : beats[q].ms, since = q => { let s = t; for (let j = b; j > q + 1; j--) s += got(j - 1); return s; };
          const clock = q => { if (q > b || q >= beats.length) return 0; const ms = beats[q].ms; if (q === b) return Math.min(t, ms); const f = got(q); return f >= ms ? ms : f + (ms - f) * smooth(0, CATCH, since(q)); };
          const loop = q => { if (q > b || q >= beats.length) return [0, 0]; const ms = beats[q].ms; if (q === b) return [Math.max(0, t - ms), 1]; const f = got(q); return f > ms ? [f - ms + since(q), 1 - smooth(0, 450, since(q))] : [0, 0]; };
          const Q = { g0: ease(seg(clock(0), 300, B0)), T1: clock(1), T2: clock(2), T3: clock(3), T4: clock(4), T5: clock(5) }, cam = OUT(run(seg(Q.T1, P0, P1), .35)), here = Q.T1 >= P1 ? n : alive(Q.T1); [Q.X, Q.Y, Q.k] = view(cam); Q.lk = Math.log(Q.k); Q.ls = Math.log(s2); Q.w = wide(Q.k); Q.kz = Q.k * W1 / Q.w * n / here;      // kz：镜头近、画出来的少，叠得就薄，一根可以浓一点
          const f = Math.pow(clamp((Q.T2 - LAG - 700) / SPAN, .02, 1), 3); Q.ka = Q.kb = 1; if (Q.T2 < P.gather) { const z = Math.max(f, 1 / n); Q.ka = 1 / z; Q.kb = Math.pow(z, SLOPE - 1); }                      // 已经到了几成：到得越多，叠得越厚，一根画得越淡
          const T3 = Q.T3, down = smooth(0, 600, T3), lit = smooth(LIT, LIT + 800, T3); for (let s = 0; s <= N; s++) { const p = (T3 - 700 - SW * (s + .5)) / (SW * .62), on = s < N ? Math.exp(-p * p * p * p) : 0; FL[s] = lerp(lerp(1, HALF, down) + (ON - HALF) * on * down, win[s] ? 1 : P.dim, lit); } Q.F = FL;
          const [w4, a4] = loop(4), [w5, a5] = loop(5), wv = a5 > 0 ? [w5, a5] : [w4, a4]; if (wv[1] > 0 && wv[0] > 0) { const r = (wv[0] % 12000) / 12000 * 1.5 - .25, z = wv[1] * smooth(0, 2500, wv[0]); Q.ring = v => { const d = (v - r) / .13; return z * (.3 * Math.exp(-d * d) - .16 * smooth(0, 2500, wv[0])); }; }

          for (let i = 0; i < n; i++) if (i !== one) stroke(i, Q, false);
          const [w2, a2] = loop(2), [w3, a3] = loop(3); if (a2 > 0 && w2 > 0) { FL.fill(1); pulse(w2, a2, FL); } if (a3 > 0 && w3 > 0) { for (let s = 0; s <= N; s++) FL[s] = win[s] ? 1 : 0; pulse(w3, a3, FL); }
          const back = smooth(0, 700, Q.T4); dial(T3, lit, 1 - back);
          stroke(one, Q, true); const h5 = Q.T5 > 0 ? ease(seg(Q.T5, 0, PART)) : 0; M.dot(OA[0], OA[1], lerp(lerp(9, 6, smooth(P0, P1, Q.T1)), Math.max(4.5, fat(lerp(p1, p2, h5)) * .5 + 1.2), OA[2]), smooth(0, 260, clock(0)), col.hot);

          // ---- 字 ----
          const key = (s, a = 1) => text(s, RX, KEYY, 28, { al: 'right', c: S.c.sub, a: a * smooth(300, 900, clock(0)) }), late = (a, z) => smooth(a, z, t), one1 = smooth(B0 - 200, B0 + 400, clock(0));      // 同一个位置换字：旧的先淡掉（台子用 340 毫秒），新的再出来
          const total = () => num(fmt(here), unit, RX, NUMY, 120, { al: 'right', a: one1 });
          if (b === 0) { const [X, Y] = view(CAM), left = PX[PO[one + 1] - 1] >= 0; text('起点', X(SX[one]) + (left ? -26 : 26), Y(SY[one]) + 10, 28, { al: left ? 'right' : 'left', a: smooth(100, 600, t) }); num('1', unit, RX, NUMY, 120, { al: 'right', a: one1 }); key(`一根线＝一${unit}`); }
          if (b === 1) { total(); if (paged) text(`${fmt(NS)} ${SU}`, RX, SUBY, 40, { al: 'right', c: S.c.sub, a: smooth(P1 - 900, P1 - 200, Q.T1) }); key(`一根线＝一${unit}`); }
          if (b === 2) { total(); text('同一个起点', RX, SUBY, 40, { al: 'right', c: S.c.sub, a: smooth(E1[one] - 300, E1[one] + 400, Q.T2) }); key(`一根线＝一${unit}`); }
          const tips = (s, o) => text(fmt(count[s]), o[0], o[1], 28, { al: 'mid', halo: 5, a: smooth(700 + SW * s, 700 + SW * (s + .6), T3), c: GW.mix(S.c.sub, S.c.fg, win[s] ? lit : 0) });
          if (b === 3) { for (let s = 0; s < N; s++) if (count[s]) tips(s, spot[s]); num(share100(count[top], n), '%', RX, NUMY, 200, { al: 'right', a: smooth(LIT + 200, LIT + 900, t) }); text(title, RX, SUBY, 40, { al: 'right', a: smooth(LIT + 400, LIT + 1100, t) }); key(`${N} 个方向，每个 ${+(360 / N).toFixed(1)} 度${none ? `。${fmt(none)} ${unit}头尾相接，不算方向` : ''}`, late(360, 900)); }
          if (b === 4) { const u = ease(seg(Q.T4, 200, BLOOM)); for (let s = 0; s < N; s++) if (count[s]) { const c = Math.abs(Math.cos(s * DA)), r = Math.max(F1.tip[s] * p1, N * 11 - 24) + 24 + c * S.width(fmt(count[s]), 28) / 2 + (1 - c) * 6, x = C1[0] + Math.cos(s * DA) * r, y = C1[1] + Math.sin(s * DA) * r + 10; tips(s, [lerp(spot[s][0], x, u), lerp(spot[s][1], y, u)]); } text('里面短，外面长', RX, SUBY, 40, { al: 'right', c: S.c.sub, a: smooth(BLOOM * .7, BLOOM * .9, Q.T4) }); key(`一小段＝一${unit}`, late(360, 900)); }
          if (b === 5) { const rows = Math.max(...two.map(g => g.nm.length)), up1 = rows > 1 ? 34 : 0; two.forEach((g, k) => { const a = smooth(PART - 500 + 300 * k, PART + 200 + 300 * k, t); num(fmt(g.n), g.unit, g.x, 856 - up1, 96, { al: 'mid', a }); g.nm.forEach((s, j) => text(s, g.x, 918 - up1 + 36 * j, nameSize, { al: 'mid', a })); text(g.s, g.x, 968, nameSize, { al: 'mid', a, c: S.c.sub, max: g.w }); }); }
          S.source(D.from, smooth(300, 900, clock(0)));
        },
        cues: b => b === 0 ? [[300, 'brush', { d: (B0 - 300) / 1000, v: .4 }], [B0, 'bell', { p: 7, v: .26, d: 2.6 }]]
          : b === 1 ? [[400, 'rain', { d: FOC / 1000, n: Math.min(120, first.length), f0: .3, f1: 1, p0: 10, p1: 13, v: .28 }], [P0, 'whoosh', { d: PULL / 1000 * .7, v: .28 }], [P0 + 300, 'rain', { d: PULL / 1000 * .8, n: Math.min(260, n), p0: 13, p1: 9, v: .26 }]]
            : b === 2 ? [[E1[one], 'pluck', { p: 7, v: .4 }], ...order.slice(0, 7).map((i, k) => [E1[i], 'dot', { p: 9 + k % 5, v: .3 }]), [LAG + SPAN * .3, 'rain', { d: SPAN * .75 / 1000, n: Math.min(420, n), f0: .15, f1: 1, p0: 8, p1: 14, v: .32 }], [P.gather - 200, 'thud', { v: .3 }]]
              : b === 3 ? [...Array.from({ length: N }, (_, s) => [700 + SW * (s + .3), 'tick', { v: .3, p: 10 + s % 5 }]), [LIT + 200, 'drum', { v: .4 }], [LIT + 500, 'bell', { p: 7, v: .26, d: 3 }]]
                : b === 4 ? [[400, 'rain', { d: (BLOOM - 600) / 1000, n: Math.min(360, n), p0: 14, p1: 8, v: .3 }], [BLOOM, 'bell', { p: 5, v: .26, d: 3 }]]
                  : [[100, 'whoosh', { d: PART / 1000 * .8, v: .28 }], ...two.map((g, k) => [PART - 200 + 300 * k, 'bell', { p: 5 + 2 * k, v: .26, d: 3 }])],
      };
    },
  });
})();
