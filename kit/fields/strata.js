/* 层河　十来行一起响，谁先热闹、谁后来才有。
   一行一根弦，一条记录一个小方块，按日期从左往右落，挤的时候往弦的上下叠。朱砂竖线是唱针：走到哪一天，那一天的方块才长出来，那根弦颤一下。
   前面几十年挤成一段，最近十几年拉开。换尺子的地方所有的弦都断开，底下画两道斜杠。
   五拍：第一个 → 前一段 → 后一段 → 点名一行（唱针回到它的第一个，再数一遍）→ 推近这一行，方块的缝裂开。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, out, run, fmt, zoom, view, mix } = GW, DAY = 864e5, TAU = Math.PI * 2;

  // ---------- 版面（像素） ----------
  const XN = 96, XL = 372, XR = 1824;                 // 行名从哪起。弦从哪到哪。372：六个字的行名写得下，还空出 70
  const YT = 216, YB = 938, YR = 984;                 // 弦最高、尺子、尺子上的字。216：让开右上角 200 号的年份。984：出处单独占最底下一行，写多长都碰不到尺子上的字
  const BREAK = 26;                                   // 断口多宽：要比一个方块宽好几倍，才看得出是断开
  const ROW = 42, PAD = 5;                            // 弦和弦至少隔多少（34 号行名不挤）。上下两行的方块至少空几像素
  const NAME = 34, BIG = 200, LABEL = 48;             // 全场只用三档字（出处另算）
  // ---------- 时间（毫秒） ----------
  const PULL = 2200, OLD = 5400, HOP = 420;           // 从一个退到全部。扫完前一段。跨过断口
  const POP = 520, RING = 430;                        // 方块长出来多久。弦的颤动多久小到四成
  const BACK = [500, 2000], COUNT = [3300, 5200];     // 点名：唱针几时往回走、几时走到。几时开始数、数多久
  const PUSH = [350, 2950], CRACK = 700;              // 推近从几时到几时。最后多少毫秒里缝裂开
  const FADE = 340;                                   // 台子淡掉上一拍的字用多久（gw-stage.js 里的 FADE）
  const HURRY = 700;                                  // 半路按下一拍时，快进用多久
  const LOOP = 30000;                                 // 循环一圈
  // ---------- 浓淡（往底色里混，不用透明：弦不会从方块底下透出来） ----------
  const LIT = .86, FAINT = .6, DIM = .24, WIRE = .27, OPEN = .46; // 多亮：LIT 方块，FAINT 前一段的方块（尺子不一样，别拿来比高矮，所以退后），DIM 没点名的行，WIRE 弹过的弦，OPEN 还没弹的弦

  // GW.run 的反函数：走了几分路，是几分时间
  const nur = (y, a) => { const e = a / (2 * (1 - a)); return y < e ? Math.sqrt(2 * a * (1 - a) * y) : y > 1 - e ? 1 - Math.sqrt(2 * a * (1 - a) * (1 - y)) : y * (1 - a) + a / 2; };
  // 唱针走一段：头尾各慢 350 毫秒，中间匀速。x(t) 走到哪，t(x) 几时走到
  const leg = (t0, T, x0, x1) => { const a = Math.min(.4, 350 / T); return { t0, t1: t0 + T, x0, x1, x: t => lerp(x0, x1, run(seg(t, t0, t0 + T), a)), t: x => t0 + T * nur(clamp((x - x0) / (x1 - x0 || 1)), a) }; };

  const no = s => { throw new Error('层河（strata）：' + s); };                              // 画不好的数据在这里拦下，说清楚怎么改

  // ---------- 一行方块怎么排 ----------
  // n 列，每列 per 天。先各归各列。比旁边那列高出两个以上，就把日期最靠边的那个让过去，一个方块最多让 slip 列
  function columns(days, d0, per, n, slip) {
    const C = Array.from({ length: n }, () => []); for (const d of days) { const q = (d - d0) / per, k = clamp(Math.floor(q), 0, n - 1); C[k].push({ d, f: q - k, mv: 0 }); }
    for (let go = slip > 0, w = 0; go && w < 14 * slip; w++) { go = false; for (let u = 0; u < n; u++) { const k = w % 2 ? n - 1 - u : u, A = C[k]; for (const s of w % 2 ? [1, -1] : [-1, 1]) { const B = C[k + s]; if (!B || B.length + 1 >= A.length) continue; let m = -1; for (let i = 0; i < A.length; i++) { const e = A[i]; if (Math.abs(e.mv + s) > slip || e.mv * s < 0 || (!e.mv && (s < 0 ? e.f >= .5 : e.f < .5))) continue; if (m < 0 || (s < 0 ? e.d < A[m].d : e.d >= A[m].d)) m = i; } if (m >= 0) { const e = A.splice(m, 1)[0]; e.mv += s; B.push(e); go = true; } } } }
    C.forEach(A => A.sort((a, b) => a.d - b.d)); return C;
  }
  const slot = m => (m % 2 ? -1 : 1) * Math.ceil(m / 2), up = n => n ? Math.floor(n / 2) + .5 : 0, down = n => n ? Math.floor((n - 1) / 2) + .5 : 0;      // 一列里第 m 个坐第几格：先坐弦上，再一上一下往外叠

  // ---------- 整张排好 ----------
  function plan(P, D) {
    let days = false; const isDay = v => typeof v === 'number' || /^\s*\d{1,5}\s*$/.test(v), isYear = v => v > 1000 && v < 2200, O = Date.parse(D.origin || '1970-01-01'), day = (v, who) => { const s = typeof v === 'string' ? v.trim() : '', n = !s ? v : days && isDay(s) && !(who === 'end ' && isYear(s)) ? +s : /^\d+$/.test(s) && s.length !== 4 ? NaN : Math.round((Date.parse(s) - O) / DAY); if (typeof n !== 'number' || !isFinite(n)) no(`${who}有一个日期认不出来：${v == null || v === '' || (typeof v === 'string' && !s) ? '空着的一格' : v}。写成 "2014-06-10"，或从 origin 数起的第几天`); return n; }, yday = y => (Date.UTC(y, 0, 1) - O) / DAY, yearOf = d => new Date(O + Math.floor(d) * DAY).getUTCFullYear();
    if (!D || !Array.isArray(D.rows) || !D.rows.length) no('没有数据，rows 要是一组 { name, d }'); if (D.rows.length > 16) no(`有 ${D.rows.length} 行，行名排不下，最多 16 行，先合并几行`); if (!isFinite(O)) no(`origin 不是日期：${D.origin}`);
    { const V = D.rows.flatMap(r => Array.isArray(r.d) ? r.d : []), k = V.filter(v => typeof v === 'number').length, N = V.filter(isDay); days = D.origin != null && N.length > V.length / 2 && !N.every(isYear); if (!days && k && (k < V.length || (D.origin == null && V.every(isYear)))) no(`d 里有日期没有带引号，电脑会当成减法算。写成 '2014-06-10'${D.origin == null ? '。写的是第几天，就要给 origin' : ''}`); }          // days：写了 origin，又多半是一到五位的数，就是第几天，加了引号也一样。end 写四位的，还是年份
    D.rows.forEach((r, i) => { if (!r.name || !Array.isArray(r.d) || !r.d.length) no(`第 ${i + 1} 行「${r.name || ''}」缺行名或一条记录都没有，先拿掉这一行`); });
    const rows = D.rows.map(r => ({ name: String(r.name), first: r.first || '', d: r.d.map(v => day(v, `「${r.name}」`)).sort((a, b) => a - b) })), NR = rows.length, lo = Math.min(...rows.map(r => r.d[0])), last = Math.max(...rows.map(r => r.d[r.d.length - 1])), end = D.end != null ? day(D.end, 'end ') : last; if (last > end) no('有记录比 end 还晚，改 end 或查那条记录'); if (end - lo < 365) no('从头到尾不到一年，看不出谁先谁后，这种画法不合适');
    const y0 = yearOf(lo), start = yday(y0), cy = D.cut === undefined ? P.cut : D.cut, has = !!cy && cy > y0 + 1 && yday(cy) < end - 400, cut = has ? yday(cy) : start; let L;
    for (let c = P.cell; ; c -= .5) {                                                               // 排不下就把方块收小半个像素再排，所有的行永远一样大
      const nl = has ? Math.round(P.left / c) : 0, xb = XL + nl * c, x10 = has ? xb + BREAK : XL, nr = Math.floor((XR - x10) / c), xr = x10 + nr * c, pl = has ? (cut - start) / nl : 0, pr = (end + 1 - cut) / nr;
      const cols = rows.map(r => (has ? columns(r.d.filter(d => d < cut), start, pl, nl, 0) : []).concat(columns(r.d.filter(d => d >= cut), cut, pr, nr, P.slip))), N = nl + nr, cx = Array.from({ length: N }, (_, k) => k < nl ? XL + k * c : x10 + (k - nl) * c);
      const need = rows.slice(1).map((_, i) => { let m = ROW; return cols[i].map((A, k) => m = Math.max(m, A.length || cols[i + 1][k].length ? (down(A.length) + up(cols[i + 1][k].length)) * c + PAD : 0)); });   // 走到第 k 列时，这两根弦要隔多远：只增不减
      const top = YT + Math.max(12, ...cols[0].map(A => up(A.length) * c)), bot = YB - 14 - Math.max(10, ...cols[NR - 1].map(A => down(A.length) * c)), sum = need.reduce((s, a) => s + a[N - 1], 0);
      L = { rows, NR, c, nl, nr, N, xb, x10, xr, pl, pr, cols, cx, need, top, bot, start, cut, end, has, y0, cy, yday, yearOf, O }; if (sum <= bot - top) break; if (c < 2.5) no(`方块缩到 ${c} 像素还是叠不下（一共 ${fmt(rows.reduce((n, r) => n + r.d.length, 0))} 条）。把最挤的几行分细，或改成一个方块＝几条，并写进 mark`);
    }
    const { c, nl, x10, N, need, top, bot } = L;
    L.X = d => d < L.cut && L.has ? XL + (d - L.start) / L.pl * c : x10 + (d - L.cut) / L.pr * c; L.dayAt = x => L.has && x < L.xb ? L.start + (x - XL) / c * L.pl : x < x10 ? L.cut - 1 : L.cut + (x - x10) / c * L.pr;
    // 弦的高低：开头一样隔开。哪一行鼓起来，就提前一点把上下的行推开。lead 12 列抹匀，所以是慢慢让，不是一格一格跳。edge：不到 8 行时上下各留一点空，别贴着边
    const lead = need.map(a => { const o = new Float32Array(N + 1); for (let k = 0; k <= N; k++) { let s = 0; for (let j = 2; j < 26; j++) s += a[Math.min(N - 1, k + j)]; o[k] = s / 24; } return o; });
    L.ys = x => { const q = clamp(x < x10 ? Math.min((x - XL) / c, nl) : nl + (x - x10) / c, 0, N), k = Math.min(N - 1, Math.floor(q)), g = lead.map(a => lerp(a[k], a[k + 1], q - k)), edge = Math.max(0, 1 - L.NR / 8), slack = (bot - top - g.reduce((a, b) => a + b, 0)) / (L.NR - 1 + 2 * edge || 1), Y = [top + slack * edge]; for (const v of g) Y.push(Y[Y.length - 1] + v + slack); return L.NR > 1 ? Y : [(top + bot) / 2]; };
    L.q = L.cols.map(C => C.flatMap((A, k) => A.map((e, m) => ({ d: e.d, x: L.cx[k], e: L.cx[k] + c, o: slot(m), n: A.length - 1 + (C[k - 1] || '').length + (C[k + 1] || '').length, old: k < nl })))); return L;
  }

  GW.field('strata', {
    zh: '层河', en: 'Strata', face: 'black',
    says: '十来行放在同一条时间上，看得出哪一行先热闹、哪一行后来才有',
    mark: '一个小方块＝一条有日期的记录。上下叠几个＝那几天里有几条', data: '{ rows: [{ name 行名, d: [日期, …], first 这一行第一条叫什么 }], origin, end, unit, mark, from }　日期写 "2014-06-10"，或从 origin 数起的第几天。3—14 行，一共几百到五千条',
    params: {
      pick: { v: 5, min: 1, max: 11, step: 1, zh: '最后点名第几行', u: '行', kind: 'data' },
      cut: { v: 2010, min: 1990, max: 2016, step: 1, zh: '从哪一年起换尺子', u: '年', kind: 'data' },
      left: { v: 190, min: 100, max: 420, step: 10, zh: '前面那一段压到多宽', u: '像素', kind: 'look' },
      cell: { v: 4, min: 2.5, max: 4, step: .5, zh: '一个方块占多大（排不下会自己收小）', u: '像素', kind: 'look' },
      gap: { v: .8, min: 0, max: 1.6, step: .1, zh: '方块之间的缝', u: '像素', kind: 'look' },
      slip: { v: 1, min: 0, max: 3, step: 1, zh: '太挤时最多往旁边让几列', u: '列', kind: 'look' },
      ring: { v: 12, min: 0, max: 20, step: 1, zh: '弦颤多大', u: '像素', kind: 'look' },
      near: { v: 3, min: 2, max: 9, step: 1, zh: '最后推近到最近几年', u: '年', kind: 'look' },
      sweep: { v: 10500, min: 6000, max: 14000, step: 500, zh: '红线扫完后一段用多久', u: '毫秒', kind: 'time' },
    },
    notData: ['弦颤多大、波往哪边走（几时颤是数据）', '一列里谁在上谁在下', '太挤时往旁边让一列（示例里一列 20 天）', '弦和弦隔多远（给鼓起来的行让地方）', '前一段的方块暗一点', '循环时走过去的那道波'],
    sample: () => SAMPLE(),
    build(S, P, D) {
      const { M, text, col, g } = S, L = plan(P, D), { c, NR, rows, xb, x10, xr, has } = L, one = rows.reduce((b, r, i) => r.d[0] < rows[b].d[0] ? i : b, 0), pick = clamp(Math.round(P.pick) - 1, 0, NR - 1), sq = c - Math.min(P.gap, c * .4), unit = D.unit || '条';
      const SH = Array.from({ length: 65 }, (_, i) => mix(col.bg, col.fg, i / 64)), shade = a => SH[Math.round(clamp(a) * 64)];

      rows.forEach(r => { g.font = GW.font('serif', NAME, 500); if (g.measureText(r.name).width > XL - XN - 24) no(`行名「${r.name}」太长，会压到弦上，最多七个字`); g.font = GW.font('serif', LABEL, 500); if (g.measureText(r.first).width > 1250) no(`first「${r.first.slice(0, 20)}…」太长，换个短的叫法`); });
      // 推近停在最近几列：从想要的列数起往外找，找到「屏上看得见几个」正好等于「从那一天起有几条」的地方（让过一列的方块会差一两个），而且至少看得见一个
      const nearCols = want => { const dd = rows[pick].d, C = L.cols[pick], N = C.length, ok = n => { if (n < 4 || n > N || L.cx[N - n] < x10) return false; const from = L.dayAt(L.cx[N - n]); let a = 0, b = 0; for (let k = N - n; k < N; k++) a += C[k].length; for (const d of dd) if (d >= from - 1e-6) b++; return a > 0 && a === b; }; for (let j = 0; j < N; j++) { if (ok(want + j)) return want + j; if (j < 6 && ok(want - j)) return want - j; } return N + BREAK / c; };

      // ---------- 镜头。三个位置：第一个方块跟前、全部、点名那一行跟前 ----------
      const Q1 = L.q[one][0], x1 = Q1.e + .8, k1 = Math.min(60 / c, 700 / (Q1.e - XL)), Y0 = L.ys(x1), YE = L.ys(xr);                        // 把一个方块放大到 60 像素，一眼看见是一个。
      const FULL = { x: 960, y: 540, w: 1920 }, ONE = { x: XL + (960 - XL) / k1, y: Y0[one], w: 1920 / k1 };                              // 左端不动，往右退开
      const tall = c * Math.max(...L.cols[pick].map(A => A.length + 1)), span = (xr - XL) / c, nN = nearCols(Math.max(4, Math.round(P.near * 365.25 / L.pr), Math.ceil(span * tall / 620))), kN = Math.max(1, span / nN), since = L.dayAt(xr - (xr - XL) / kN), NEAR = { x: xr - (xr - 960) / kN, y: YE[pick], w: 1920 / kN };       // 右端（唱针）不动，往左推近，左边正好从一整列开始。太高的行少推一点，叠起来不超过 620 像素，别顶到右上角的数
      const pull = zoom(ONE, FULL), push = zoom(FULL, NEAR);

      // ---------- 几拍、唱针怎么走 ----------
      const KIND = has ? ['one', 'old', 'new', 'pick', 'near'] : ['one', 'new', 'pick', 'near'], at = k => KIND.indexOf(k), LEG = {};
      LEG.one = [leg(700, 1500, XL - 6 / k1, x1)];
      if (has) { LEG.old = [leg(PULL - 100, OLD, x1, xb + 3)]; const h = leg(300, HOP, xb + 3, x10); LEG.new = [h, leg(h.t1, P.sweep, x10, xr)]; } else LEG.new = [leg(PULL - 100, P.sweep, x1, xr)];
      const fin = k => LEG[k][LEG[k].length - 1].t1, needle = (k, t) => { let q = LEG[k][0]; for (const e of LEG[k]) if (t >= e.t0) q = e; return q.x(t); }, when = (k, x) => { const e = LEG[k].find(e => x <= e.x1 + 1e-6) || LEG[k][LEG[k].length - 1]; return e.t(x); };
      const F = L.q[pick][0], ret = leg(BACK[0], BACK[1] - BACK[0], xr, F.e), cnt = leg(COUNT[0], Math.max(2200, COUNT[1] * (xr - F.e) / (xr - x10)), F.e, xr);
      const MS = { one: fin('one') + 2300, old: has ? fin('old') + 1500 : 0, new: fin('new') + 1700, pick: cnt.t1 + 1300, near: PUSH[1] + 900 };
      const NAMES = { one: '第一个', old: '前面那一段', new: '最近这一段', pick: '点名一行，数一遍', near: '推近，看见一个一个' }, beats = KIND.map(k => ({ ms: Math.round(MS[k]), zh: NAMES[k], loop: k === 'new' || k === 'pick' || k === 'near' }));
      L.q.forEach(R => R.forEach(q => { q.b = q === Q1 ? at('one') : q.old ? at('old') : at('new'); q.t = when(KIND[q.b], q.e); }));                   // 唱针过了这一列的右边，方块才长：永远不会跑到唱针前头

      // ---------- 弦颤多大：碰到一个加一下，自己慢慢停。碰得多也有个顶 ----------
      const BIN = 20, AMP = {}; for (const k of ['one', 'old', 'new']) if (at(k) >= 0) { const n = Math.ceil(MS[k] / BIN) + 2; AMP[k] = L.q.map(R => { const u = new Float32Array(n); for (const q of R) if (KIND[q.b] === k) u[Math.floor(q.t / BIN)]++; let s = 0, m = 0; for (let i = 0; i < n; i++) { s = s * Math.exp(-BIN / RING) + u[i]; m += (1 - Math.exp(-s * (k === 'one' ? 1.6 : .5)) - m) * .45; u[i] = m; } return u; }); }
      const FAR = 420, SPEED = .62;                                                                  // 波传多远小到四成。一毫秒走几像素
      const wave = (i, k, t, X0) => { const A = AMP[k][i], calm = P.ring * (1 - smooth(MS[k] - 700, MS[k] - 60, t)), len = lerp(70, 150, i / Math.max(1, NR - 1)); return X => { const u = X - X0, j = (t - u / SPEED) / BIN; if (j < 0 || u < 0) return 0; const q = Math.min(A.length - 2, Math.floor(j)); return calm * lerp(A[q], A[q + 1], j - q) * (1 - Math.exp(-u / 24)) * Math.exp(-u / FAR) * Math.sin(TAU * (X - SPEED * t) / len); }; };   // 上面的行波短，下面的行波长，和声音一样：上高下低
      // 循环：一道波从最早走到最近，走到哪，哪里的弦带着方块起伏一下
      const swell = (u, a) => { if (u <= 0 || a < .01) return null; const h = lerp(XL - 60, XR + 620, (u % LOOP) / LOOP), A = P.ring * .55 * a * smooth(0, 900, u); return X => { const d = h - X; return d <= 0 || d > 700 ? 0 : A * smooth(0, 90, d) * Math.exp(-d / 150) * Math.sin(d / 26); }; };

      // ---------- 字 ----------
      let SW = 0; const digits = (s, x, a = 1) => { g.font = GW.font('serif', BIG, 300); SW = Math.max(...'0123456789'.split('').map(q => g.measureText(q).width)); let k = 0; for (const q of [...s].reverse()) { const w = q === ',' ? SW * .62 : SW; k += w; text(q, x - k + w / 2, 184, BIG, { f: 'serif', w: 300, al: 'mid', a }); } };        // 每个数字一样宽，翻的时候不左右晃
      const count = (n, a) => { g.font = GW.font('sans', NAME); const w = g.measureText(unit).width; text(unit, XR, 184, NAME, { al: 'right', a, c: S.c.sub }); digits(fmt(n), XR - w - 18, a); };
      g.font = GW.font('serif', BIG, 300); const CW = [...fmt(rows[pick].d.length)].reduce((n, q) => n + g.measureText('0').width * (q === ',' ? .62 : 1), 0) + 18 + (g.font = GW.font('sans', NAME), g.measureText(unit).width);                       // 右上角那个数一共多宽
      const iso = d => new Date(L.O + d * DAY).toISOString().slice(0, 10);
      const label = (q, i, X, Y, half, a, hit) => {                                                  // 一条记录的名字和日期。后面有地方就写在后面，不然写在前面，再不然写在上头
        const nm = rows[i].first, dt = iso(q.d), o = { f: 'serif', w: 500, halo: 7, a }; if (!nm || a <= 0) return; g.font = GW.font('serif', LABEL, 500); const w = g.measureText(nm).width, edge = X > x10 && has ? x10 + 20 : XL + 12;
        if (hit) { text(nm, X, Y - 18, LABEL, { ...o, max: XR - X }); text(dt, X, Y + 50, NAME, { a, c: S.c.sub }); }
        else if (X - half - 22 - w > edge) { text(nm, X - half - 22, Y - 14, LABEL, { ...o, al: 'right' }); text(dt, X - half - 22, Y + 42, NAME, { al: 'right', a, halo: 7, c: S.c.sub }); }
        else { let h = 0; L.cx.forEach((x, k) => { if (x > X - half - c && x < X + w + 40) h = Math.max(h, up(L.cols[i][k].length) * c); }); const y = Y - Math.max(h, half) - 14; g.font = GW.font('sans', NAME); const dw = g.measureText(dt).width + 22, m = Math.min(w, (y < 262 ? XR - CW - 40 : XR) - X - dw); text(nm, X - half, y, LABEL, { ...o, max: m }); text(dt, X - half + m + 22, y, NAME, { a, halo: 7, c: S.c.sub }); }
      };

      const lens = (b, t, z) => view(KIND[b] === 'one' ? ONE : b === 1 ? pull(run(seg(t, 0, PULL), .38)) : KIND[b] === 'near' ? push(z) : FULL);
      const rowsAt = (b, t) => { const V = lens(b, t, 0), Y = KIND[b] === 'pick' ? YE : L.ys(needle(KIND[b], t)); return Y.map(y => V.Y(y)); };      // 第 b 拍第 t 毫秒，各行在屏上多高（最后一拍用不到）
      function paint(b, t, from, rush = null) {                                                        // rush：半路按下一拍的快进里才有，{ t 快进了多久, y 按下去那一刻各行的高低 }
        const kind = KIND[b], ms = beats[b].ms, wide = b === 1, inN = kind === 'near', inP = kind === 'pick', live = kind === 'one' || kind === 'old' || kind === 'new';
        const hush = rush ? smooth(FADE, HURRY, rush.t) : 1;                                                  // 快进时先让台子把旧的数淡掉，新的数再出来，两个数不叠在一起
        // 镜头
        const z = inN ? run(seg(t, ...PUSH), .35) : 0, V = lens(b, t, z), k = V.k, still = 1 - clamp(Math.abs(k - 1) / .03);           // still：镜头快停稳时，弦慢慢对齐到整像素，方块的边才利
        // 唱针（没放大时的横坐标）
        const nx = live ? needle(kind, t) : inP ? (t < COUNT[0] ? ret.x(t) : cnt.x(t)) : xr, NX = V.X(nx), Y = live ? L.ys(nx) : YE, yy = i => { const v = V.Y(Y[i]); return lerp(v, Math.round(v), still); };
        const foc = inP ? smooth(0, 900, t) : inN ? 1 : 0, gone = inN ? smooth(PUSH[0] - 100, PUSH[0] + 700, t) : 0, rest = i => i === pick ? 1 : lerp(1, DIM / LIT, foc) * (1 - gone);
        const intro = kind === 'one' ? 0 : wide ? smooth(500, PULL, t) : 1, seen = i => i === one ? (kind === 'one' ? smooth(0, 500, t) : 1) : intro;
        // 循环的波：这一拍放完以后走。按下一拍时，上一拍走到哪就从哪淡掉
        const pm = b ? beats[b - 1].ms : 0, wv = t > ms ? swell(t - ms, 1) : b && from > pm && beats[b - 1].loop ? swell(from - pm + t, 1 - smooth(0, 700, t)) : null, dy = wv || (() => 0);
        const inside = y => smooth(YT - 26, YT + 4, y) * (1 - smooth(YB - 12, YB + 10, y));                    // 镜头推拉时，跑到年份和尺子上去的行先淡掉
        // 缝：推近时先合上，快停时再裂开
        const melt = inN ? smooth(0, PUSH[0], t) * (1 - smooth(PUSH[1] - CRACK, PUSH[1], t)) : 0, side = lerp(sq, c, melt) * k + (melt ? .3 * melt : 0), cell = c * k, LX = Math.min(XL, V.X(XL)) < XL ? XL : V.X(XL);

        // 弦
        for (let i = 0; i < NR; i++) {
          const y = yy(i), a = seen(i) * rest(i) * inside(y); if (a < .01) continue; const grow = kind === 'one' && i === one ? run(seg(t, 0, 1100), .3) : 1;
          const parts = has ? [[V.X(XL), V.X(xb)], [V.X(x10), V.X(xr)]] : [[V.X(XL), V.X(xr)]], ring = live && t > 0 && t < ms - 60 ? wave(i, kind, t, NX) : null, played = shade(WIRE * a), open = shade(OPEN * a);
          for (let [p, e] of parts) {
            p = Math.max(p, LX); e = Math.min(e, XR); e = p + (e - p) * grow; if (e - p < 1) continue; const m = clamp(NX, p, e), f = live ? m : e;
            if (f > p) { if (!wv) M.rect(p, y - .5, f - p, 1, 1, played); else { let flat = p; for (let x = p; x < f; x += 10) { const w = Math.min(10, f - x), u = dy(x), v = dy(x + w); if (!u && !v) continue; if (x > flat) M.rect(flat, y - .5, x - flat, 1, 1, played); M.line(x, y + u, x + w, y + v, 1, 1, played); flat = x + w; } if (f > flat) M.rect(flat, y - .5, f - flat, 1, 1, played); } }      // 波没到的地方还是原来那根直线：循环起步时不闪
            if (live && e > m) { if (!ring || P.ring === 0) M.rect(m, y - .75, e - m, 1.5, 1, open); else for (let x = m; x < e; x += 5) { const w = Math.min(5, e - x); M.line(x, y + ring(x), x + w, y + ring(x + w), 1.5, 1, open); } }
          }
        }

        // 方块
        let shown = 0; const fresh = [];
        for (let i = 0; i < NR; i++) {
          const y = yy(i), a = rest(i) * seen(i) * inside(y); if (a < .01) continue; const me = i === pick && (inP || inN), base = LIT * a, old = FAINT * a;
          for (const q of L.q[i]) {
            if (q.b > b) continue; const age = q.b < b ? 1e9 : t - q.t; if (age <= 0) continue; if (age < POP) { fresh.push([q, i, age, y]); continue; }
            let X = V.X(q.x), w = side; if (X + cell < XL + .6) continue; if (X < XL) { w -= XL - X; X = XL; if (w <= 0) continue; }
            let f = q.old ? old : base; if (me) { const hit = inN ? 1 : t < COUNT[0] ? (q === F && t >= BACK[1] ? 1 : 0) : q.e <= nx + .01 ? 1 : 0; shown += hit; f = lerp(q.old ? FAINT : LIT, hit ? 1 : .46, inN ? 1 : foc); }           // 点名的行：数过的全亮，没数到的半亮。所以右上角的数＝亮着的方块
            if (q === Q1 && b < 2) f = lerp(1, f, b ? smooth(300, PULL, t) : 0);
            M.rect(X, y + q.o * cell - cell / 2 + (cell - side) / 2 + dy(X), w, side, 1, shade(f));
          }
        }
        // 刚长出来的：从弦上冒出来，大一点、亮一点，再坐到自己那一格。旁边越挤，胀得越少，免得糊成一团白
        for (const [q, i, age, y] of fresh) { const u = smooth(0, 70, age) * (1 - out(seg(age, 70, POP))), s = Math.max(side * smooth(0, 60, age), lerp(side, k > 2 ? side * 1.4 : side + 9 * Math.exp(-.7 * q.n), u)), hx = V.X(q.x) + side / 2, x = kind === 'one' ? hx : Math.min(hx, NX - s / 2), h = q.o * cell * out(seg(age, 0, 380)); M.rect(x - s / 2, y + h - s / 2, s, s, 1, shade(lerp(1, q === Q1 ? 1 : q.old ? FAINT : LIT, seg(age, 180, POP)))); }

        // 底下的尺子：一年一小格，五年一大格。断口两道斜杠
        const ruler = kind === 'one' ? 0 : wide ? smooth(PULL - 500, PULL + 100, t) : 1, tick = shade(.42 * ruler), RX = (x, h, w = 1.5) => { const X = V.X(x); if (X >= XL - .5 && X <= XR + .5) M.rect(X - w / 2, YB, w, h, 1, tick); };
        if (ruler > .01) {
          const reach = live ? NX : 1e9; for (const [p, e] of has ? [[XL, xb], [x10, xr]] : [[XL, xr]]) { const a = Math.max(XL, V.X(p)), z1 = Math.min(V.X(e), XR); if (z1 > a) M.rect(a, YB, z1 - a, 1.5, 1, tick); }
          for (let y = L.y0; y <= L.yearOf(L.end); y++) { const old = has && y < L.cy; if (old && y % 10) continue; const x = L.X(L.yday(y)); if (V.X(x) > reach + 2) continue; RX(x, old ? 8 : y % 5 ? 8 : 16); }
          const cut = has ? (kind === 'old' ? smooth(fin('old') - 100, fin('old') + 300, t) : kind === 'one' ? 0 : 1) : 0, bx = V.X(xb + BREAK / 2); if (cut > .01 && bx > XL + 12) for (const j of [0, 1]) { const x = bx - 5 + j * 10; M.line(x - 6, YB + 17, x + 6, YB - 15, 2.4, 1, shade(.9 * cut)); }
        }
        // 唱针：一直是它，朱砂只用在这里
        const na = kind === 'one' ? smooth(500, 900, t) : 1; M.rect(NX - 1.5, YT - 12, 3, YB - YT + 12, na, col.hot);
        // 点名那一行的第一个：鼓起来，写上名字
        if (inP && t > BACK[1] - 60 || inN && t < 500) { const u = inP ? out(seg(t, BACK[1] - 60, BACK[1] + 420)) : 1 - smooth(0, 450, t), s = lerp(sq, 24, u), x = V.X(F.x) + sq * k / 2, y = yy(pick) + F.o * cell + dy(V.X(F.x)); if (x > XL) { M.rect(x - s / 2 - 2 * u, y - s / 2 - 2 * u, s + 4 * u, s + 4 * u, 1, col.bg); M.rect(x - s / 2, y - s / 2, s, s, 1, shade(1)); } }

        // ---------- 字 ----------
        for (let i = 0; i < NR; i++) { const y = yy(i), a = (rush && Math.abs(y - rush.y[i]) >= 3 ? smooth(0, FADE, rush.t) : 1) * seen(i) * (i === one && kind === 'one' ? smooth(300, 900, t) : 1) * (i === pick ? 1 : lerp(1, .42, foc) * (1 - gone)) * inside(y); text(rows[i].name, XN, y + 12, NAME, { f: 'serif', w: 500, a, c: mix(S.c.sub, S.c.fg, i === pick ? foc : kind === 'one' && i === one ? 1 : wide && i === one ? 1 - intro : 0) }); }
        if (kind === 'one') label(Q1, one, V.X(x1) + 28, yy(one), 0, smooth(LEG.one[0].t1 + 100, LEG.one[0].t1 + 700, t), true);
        if (inP) label(F, pick, V.X(F.x) + sq / 2, yy(pick), 12, smooth(BACK[1] + 200, BACK[1] + 700, t), false);
        if (kind === 'one' || kind === 'old' || (wide && !has)) text(D.mark || '', XN, 110, NAME, { c: S.c.sub, a: kind === 'one' ? smooth(LEG.one[0].t1 + 500, LEG.one[0].t1 + 1200, t) : 1 });
        if (live) digits(String(nx <= x1 + .05 ? L.yearOf(Q1.d) : L.yearOf(clamp(L.dayAt(nx - .3), L.start, L.end))), XR, (kind === 'one' ? 0 : b === 1 ? smooth(PULL - 900, PULL - 200, t) : 1) * (kind === 'new' ? lerp(1, .42, smooth(fin('new') + 200, fin('new') + 1300, t)) : 1) * hush);      // 第一拍只看那一个方块，年份等退开了再出。走到头以后年份退下去，让河站出来
        if (inP) { if (t >= BACK[1]) count(shown, smooth(BACK[1], BACK[1] + 400, t) * hush); }
        else if (inN) { const a = smooth(PUSH[1] - 200, PUSH[1] + 300, t); if (t < PUSH[0] + 350) count(rows[pick].d.length, 1 - smooth(PUSH[0] - 50, PUSH[0] + 350, t)); else { count(shown, a); text(`${iso(Math.ceil(since - 1e-6))} 起`, XN, 110, NAME, { c: S.c.sub, a }); } }          // 推的路上不数：数往下掉会被看成「变少了」
        // 尺子上的字
        const lab = (s, x, a, al = 'mid') => text(s, x, YR, NAME, { a, al, c: S.c.sub }), f1 = 1 - smooth(0, .12, z);
        if (kind !== 'one' && f1 > 0) {
          if (has) { lab(`${L.cy - L.y0} 年`, (XL + xb) / 2, f1 * (kind === 'old' ? smooth(fin('old') - 100, fin('old') + 500, t) : 1)); }
          if (kind !== 'old') { for (let y = has ? L.cy : Math.ceil(L.y0 / 5) * 5; y <= L.yearOf(L.end); y++) { if (y % 5 && y !== (has ? L.cy : 0)) continue; const X = L.X(L.yday(y)); if (X > xr - 260 || (y !== L.cy && X < x10 + 130)) continue; lab(String(y), X, f1 * (kind === 'new' ? smooth(X - 8, X + 30, nx) : 1), has && y === L.cy ? 'left' : 'mid'); } }
        }
        const endA = kind === 'new' ? smooth(fin('new') - 100, fin('new') + 500, t) : live ? 0 : 1; lab(iso(L.end), XR, endA, 'right');
        if (inN) { const f2 = smooth(.93, 1, z), Y1 = L.yearOf(L.end), st = kN * 365.25 / L.pr * c < 130 ? 5 : 1; for (let y = L.y0; y <= Y1; y++) { if (y % st) continue; const X = V.X(L.X(L.yday(y))); if (X < XL + 52 || X > XR - 245 || (has && y < L.cy)) continue; lab(String(y), X, f2); } }
        S.source(D.from, kind === 'one' ? smooth(600, 1300, t) : 1);
      }

      // 上一拍没放完就按了下一拍：先用 HURRY 毫秒把剩下的快进完，再放这一拍（后面稍微走快一点，结束的时刻不变）
      function frame(b, t, from) {
        const pm = b ? beats[b - 1].ms : 0, ms = beats[b].ms; if (!b || from == null || from >= pm - 20 || t >= ms) return paint(b, t, from);
        if (t < HURRY) return paint(b - 1, lerp(from, pm, ease(t / HURRY)), null, { t, y: rowsAt(b - 1, from) }); paint(b, (t - HURRY) * ms / (ms - HURRY), pm);
      }

      // ---------- 声音：唱针碰到一个响一颗。半秒里多过 3 颗就合成一阵。上面的行高，下面的行低 ----------
      const tone = i => 16 - Math.round(i * 10 / Math.max(1, NR - 1)), pan = x => +lerp(-.7, .7, seg(x, XL, XR)).toFixed(2);
      function cues(b) {
        const kind = KIND[b], C = [], hits = kind === 'pick' ? L.q[pick].slice(1).map(q => [cnt.t(q.e), pick, q.e]) : L.q.flatMap((R, i) => R.filter(q => q.b === b).map(q => [q.t, i, q.e])); hits.sort((a, z) => a[0] - z[0]);
        for (let j = 0; j < hits.length;) { const t0 = hits[j][0], G = []; while (j < hits.length && hits[j][0] < t0 + 500) G.push(hits[j++]); if (G.length <= 3) G.forEach(h => C.push([Math.round(h[0]), 'dot', { p: tone(h[1]), v: .34, pan: pan(h[2]) }])); else { const p = Math.round(G.reduce((s, h) => s + tone(h[1]), 0) / G.length); C.push([Math.round(t0), 'rain', { d: .5, n: Math.min(G.length, 11), p0: p, p1: p, v: +clamp(.14 * Math.pow(G.length, .33), .2, .6).toFixed(2), pan: pan(G[0][2]) }]); } }   // 一秒最多 22 颗，再多就变响，不变密
        if (kind === 'old') C.push([Math.round(fin('old')), 'wood', { p: 9, v: .25, pan: pan(xb) }]);
        if (kind === 'new') C.push([Math.round(fin('new')), 'drum', { v: .35 }]);
        if (kind === 'pick') C.push([BACK[1], 'pluck', { p: tone(pick) - 4, v: .42, pan: pan(F.x), d: 3 }]);
        if (kind === 'near') C.push([PUSH[0], 'whoosh', { d: 2.4, v: .22, up: true }], [PUSH[1], 'tick', { v: .3 }]);
        return C.sort((a, z) => a[0] - z[0]);
      }
      return { beats, frame, cues, plan: L };
    },
  });

  // ---------- 示例数据：Epoch AI 的 AI 模型库（CC BY 4.0，截到 2026-11-18）。3,530 个模型、十一种本事。一个模型会几样，就在几行里各有一个，所以方块一共 4,801 个 ----------
  // 每行：行名、这一行最早那个模型的名字、一串日期（第一个数是从 1950-01-01 数起的第几天，后面每个数是比前一个晚几天）。行的先后：谁先攒到第 10 个模型，谁在上
  const DATA = [
    ["看图", "Sequence-based pattern recognition", '1885 1736 120 92 915 2800 1157 973 1370 2405 792 168 162 4 304 0 0 791 244 120 0 368 0 273 87 189 15 15 212 137 167 204 131 242 153 363 124 251 389 168 49 68 140 92 26 33 124 0 201 5 163 0 59 135 0 0 31 0 106 30 3 224 69 71 203 149 50 90 67 78 1 82 0 0 40 59 73 31 0 0 2 0 82 10 0 208 2 16 60 18 64 0 15 34 99 111 0 0 39 80 64 0 44 33 43 71 50 52 50 1 23 11 4 1 162 17 3 2 22 22 29 0 13 1 5 48 4 14 1 19 4 0 10 36 5 78 18 17 3 1 7 34 7 12 82 26 0 0 9 6 2 0 0 51 24 0 1 6 11 5 13 39 39 1 4 6 24 22 10 3 1 22 0 0 0 2 18 1 28 1 1 4 5 0 0 1 3 1 11 3 0 8 0 2 8 2 13 25 31 11 13 2 18 10 18 10 16 7 16 7 11 0 17 0 8 2 19 1 46 4 0 1 6 29 1 0 38 19 8 0 2 8 9 25 18 6 18 44 3 9 3 8 2 0 53 76 18 31 7 43 57 5 6 0 20 6 0 1 0 5 11 3 17 13 51 8 18 37 3 2 12 9 20 0 46 5 74 2 27 22 0 29 11 87 0 1 3 71 0 10 45 0 0 0 4 8 47 19 8 5 8 1 2 0 12 36 8 5 41 17 13 5 16 4 3 1 3 2 17 0 0 3 17 7 13 42 0 7 18 32 24 14 7 1 3 66 23 1 56 2 2 70 7 0 1 10 3 16 5 9 12 0 0 5 4 9 2 1 3 15 4 2 7 5 6 8 7 2 11 2 9 2 2 8 27 7 0 2 14 0 1 12 5 1 3 1 1 10 6 0 3 0 5 2 9 1 0 1 0 0 6 0 0 9 2 12 0 0 6 2 1 4 0 22 5 0 0 0 2 6 0 1 1 5 7 0 9 0 0 12 2 1 0 0 3 0 1 3 0 0 3 2 1 1 3 1 9 4 8 0 2 1 3 0 2 1 4 1 6 2 2 0 3 0 2 2 0 3 1 1 0 0 1 0 7 7 11 2 0 1 1 1 2 0 1 2 4 0 0 1 0 0 3 6 0 1 1 4 5 1 2 0 1 3 1 1 1 2 2 0 0 0 3 0 1 0 4 0 0 0 2 5 0 1 1 1 5 10 4 1 6 2 2 1 1 1 0 0 1 0 3 2 0 0 1 9 4 3 3 3 4 0 1 0 0 0 1 1 7 2 3 6 2 2 3 0 2 1 5 7 0 0 0 0 0 1 1 0 1 0 0 3 2 0 5 3 0 0 1 3 2 3 10 0 0 7 6 1 1 1 3 1 0 2 7 2 0 6 1 1 2 1 1 0 0 0 0 1 4 1 2 0 4 0 0 3 4 2 0 0 0 0 4 1 1 0 7 0 1 0 0 1 0 1 3 3 2 0 0 2 2 3 2 0 0 1 0 0 1 0 1 1 0 0 0 3 1 1 7 6 1 2 2 7 1 0 1 0 1 1 0 1 1 5 0 0 6 0 1 5 1 0 0 0 0 0 4 0 0 8 3 0 3 10 0 0 12 2 5 3 0 1 3 0 1 2 0 0 6 2 0 0 0 5 8 3 17 1 4 0 1 2 0 1 3 0 0 0 5 2 1 0 8 0 0 6 0 9 14 0 1 3 1 2 4 8 7 2 7 11 38 9 0 0 1 2 2 14 0 11 2 11 0 7 3 6 0 2 6 0 1 0 5 7 14 1 9 3 2 7 2 11 0 0 9 0 7 0 0 6 1 3 2 0 0 3 6 12 1 2 6 12 2 5 1 9 4 0 0 0 1 5 1 2 5 1 5 0 1 2 0 0 8 3 10 4 0 0 1 2 4 1 0 1'],
    ["听、说", "LTE speaker verification system", '6148 3468 3537 517 0 422 214 269 186 549 274 1887 195 2635 328 921 633 0 0 616 183 109 65 0 196 68 128 288 136 110 195 80 4 0 206 239 18 203 497 1 60 109 9 157 2 80 30 168 11 4 12 15 69 66 82 118 37 7 75 31 11 50 25 26 0 12 6 3 4 36 12 37 7 28 30 18 1 1 1 0 5 6 6 5 0 7 38 0 16 34 4 20 5 9 3 0 3 0 0 11 14 0 2 0 0 0 17 5 6 36 1 13 5 3 3 1 17 6 6 0 1 27 2 5 3 11 10 11 4 17 4 3 1 4 0 2 21 2 9 1 2 7 5 4 4 0 0 8 5 4 3 1 1 0 5 0 8 1 0 1 4 8 7 2 15 4 3 3 8 4 5 5 0 0 0 1 1 10 11 19 0 30 0 12 2 0 7 18 0 3 6 0 6 23 154 50 11 0 30 0 21 6 0 0 36 20 8 0 0 13'],
    ["下棋、游戏", "Samuel Neural Checkers", '3468 1584 1461 243 0 1888 5440 161 1216 945 881 3315 1920 841 76 118 233 6 218 75 43 8 27 34 241 35 158 17 42 8 48 12 1 47 62 148 213 26 134 68 43 20 24 0 108 9 19 297 159 95 37 157 146 6 42 9 40 8 385 16 39 15 33 94 103 1 244'],
    ["语言", "Pandemonium (morse)", '3318 9282 551 823 1244 653 351 184 206 406 330 137 413 151 0 30 427 88 220 326 4 0 35 211 41 0 47 305 122 189 146 401 329 21 0 379 10 146 0 2 203 31 1 30 273 117 238 28 0 9 3 94 36 232 11 4 15 36 8 83 0 0 0 3 43 144 56 58 0 15 0 46 4 6 0 9 12 0 0 41 92 18 2 90 7 2 4 57 23 7 12 2 0 0 66 3 14 50 47 14 51 5 80 27 57 0 22 57 29 22 16 6 0 3 6 0 63 4 0 0 0 0 0 16 23 0 0 1 0 38 0 0 0 0 9 1 31 4 34 21 46 31 4 36 1 0 6 5 8 0 7 0 5 0 0 3 0 1 6 0 17 6 0 0 5 0 32 1 2 0 0 10 0 21 4 27 17 12 2 0 8 6 0 0 0 14 3 18 5 30 1 4 0 2 0 0 0 0 19 0 1 0 0 0 9 4 19 0 2 48 0 1 0 14 2 0 0 0 18 1 0 6 4 13 4 0 15 1 5 0 7 0 3 1 46 0 8 0 21 1 0 0 6 0 3 5 0 0 0 7 7 11 0 15 6 3 4 0 0 0 0 9 1 0 2 0 0 3 3 18 0 14 1 3 0 3 0 6 0 0 0 3 0 4 7 0 0 0 0 7 0 1 10 2 2 1 2 3 21 19 0 0 3 0 0 1 0 10 3 0 0 0 0 1 0 0 6 1 1 6 9 0 5 4 0 3 0 2 4 3 4 5 0 3 14 0 0 0 5 3 0 0 27 27 10 1 0 1 4 1 7 7 0 3 9 1 0 5 0 6 7 0 5 2 24 0 2 4 0 6 5 3 1 1 6 0 4 0 9 5 0 7 0 0 0 0 0 0 8 0 13 3 13 0 1 3 1 3 10 24 8 12 0 0 0 3 12 2 4 1 0 1 25 0 7 8 22 0 2 0 0 0 6 0 0 0 1 0 0 4 0 0 0 6 0 11 0 0 0 31 0 2 0 0 5 0 0 0 2 2 0 2 11 0 0 0 3 0 0 0 0 0 0 3 0 0 0 11 0 4 1 10 1 5 1 5 2 12 3 7 3 3 0 2 2 0 5 1 1 0 13 4 0 7 2 15 14 6 0 2 0 4 10 5 2 1 1 1 3 1 0 10 8 10 3 1 0 3 0 1 0 0 0 1 0 3 1 7 3 1 3 4 1 3 3 3 6 5 0 1 0 3 5 0 3 0 0 2 1 1 1 0 4 0 0 3 8 19 1 3 1 0 0 3 0 0 0 6 5 2 1 7 9 3 1 5 8 6 0 0 2 5 1 1 2 0 3 8 0 2 1 14 3 1 1 6 2 6 4 3 0 0 2 5 5 0 3 4 0 0 4 4 0 0 0 0 0 0 0 0 0 0 0 1 1 1 1 4 1 1 4 0 0 0 0 0 1 5 1 2 1 12 6 2 1 5 5 0 0 7 23 0 1 7 6 5 1 5 1 1 1 8 0 0 0 4 0 0 0 2 0 2 3 3 0 0 0 9 4 0 2 10 0 3 3 1 10 7 6 0 0 0 5 0 0 0 7 14 1 0 6 0 3 0 7 0 6 5 1 0 0 0 3 0 3 0 0 2 0 0 0 0 0 2 3 2 5 1 1 0 0 5 1 0 3 0 2 4 0 0 2 2 0 0 0 0 0 0 0 2 0 0 1 3 1 2 2 2 1 1 0 1 1 4 0 0 0 0 3 4 2 2 0 1 3 0 1 0 0 0 0 1 2 2 0 1 0 1 1 0 0 1 1 2 1 0 0 0 0 0 0 1 0 3 2 0 3 3 2 0 2 2 0 2 0 0 1 0 1 8 0 0 0 1 2 1 0 1 3 5 1 0 0 1 0 2 2 0 0 1 1 2 2 1 0 0 0 0 1 1 1 1 0 3 2 1 0 3 1 0 0 1 2 1 4 0 1 4 0 0 0 0 1 0 0 1 0 0 0 2 4 0 1 1 0 0 0 1 0 2 0 0 2 0 1 5 2 0 0 1 0 0 0 2 2 2 1 6 0 0 0 1 4 1 2 0 0 0 0 1 0 2 0 1 0 0 5 3 0 1 1 1 0 3 0 1 0 0 2 3 1 1 1 0 0 1 1 3 0 1 0 0 1 0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 1 1 0 0 0 1 1 0 0 1 0 0 1 0 0 0 0 5 0 0 0 1 1 0 1 0 4 1 0 1 0 1 0 1 0 1 2 0 0 2 0 0 0 1 0 0 1 0 0 0 0 0 0 0 1 3 1 0 0 1 0 1 0 3 0 0 0 1 0 1 0 1 0 0 1 0 4 0 2 0 1 1 0 2 2 1 0 1 0 3 0 3 1 0 0 0 4 1 1 1 3 0 0 0 0 2 0 0 1 3 2 0 1 1 0 0 1 0 3 0 1 0 1 1 0 3 0 0 1 0 1 0 0 0 0 0 0 1 5 2 1 0 5 0 1 0 2 0 0 1 2 1 0 0 2 0 0 0 0 1 0 0 3 0 0 0 1 2 1 0 3 3 0 1 4 0 1 5 2 1 0 0 0 1 3 0 0 0 0 1 0 0 0 0 2 0 0 4 0 0 0 0 1 0 1 1 0 0 1 0 3 0 0 0 0 2 0 0 0 0 0 0 1 0 0 0 0 5 0 0 0 0 0 1 0 0 1 2 2 0 0 0 1 0 0 1 1 0 0 0 1 0 0 0 0 3 1 0 0 1 1 1 0 0 2 1 0 0 0 0 0 0 0 1 1 0 0 0 0 0 0 1 0 4 1 0 0 0 1 2 1 1 0 1 0 1 1 0 2 0 0 3 0 0 4 0 0 0 0 4 1 0 1 1 0 0 1 2 0 1 2 0 2 2 0 0 0 0 0 3 0 1 0 3 2 0 1 0 2 4 0 0 5 0 1 0 0 0 0 0 0 2 0 0 0 0 1 1 0 3 0 0 0 1 0 0 1 3 1 0 1 2 4 1 0 0 0 1 2 0 0 0 0 3 0 1 0 1 0 0 0 1 1 3 0 2 1 0 1 3 0 1 0 1 1 0 1 2 2 2 0 1 0 0 1 4 0 1 0 0 4 1 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 3 1 0 0 0 1 1 0 4 0 8 1 2 1 2 2 0 0 0 1 1 3 0 0 0 0 1 0 0 0 0 0 2 0 0 0 0 0 4 2 2 1 2 0 0 2 1 1 0 4 2 0 1 0 0 0 0 1 2 0 0 2 0 1 0 0 1 3 1 1 2 0 0 0 0 0 3 0 1 0 0 1 0 1 0 0 0 0 1 0 0 0 3 0 0 2 0 0 0 0 1 1 0 0 0 0 2 1 1 1 0 1 0 0 0 0 0 0 0 0 0 0 1 4 1 0 2 3 1 0 2 4 1 6 1 0 0 0 0 1 0 5 0 0 1 0 1 0 0 0 0 0 0 0 0 1 2 1 1 0 1 1 0 1 0 1 0 0 1 4 5 0 4 0 0 0 1 2 0 1 0 0 0 0 1 0 0 0 0 0 5 1 0 0 0 0 1 0 0 0 1 0 0 4 0 0 0 3 0 0 0 4 0 0 0 1 1 0 0 0 1 0 0 0 0 1 0 0 2 0 0 0 0 1 1 0 0 0 1 0 5 1 1 0 0 1 1 0 1 4 0 3 0 0 3 0 0 0 0 0 1 1 2 2 0 0 0 0 0 0 0 0 0 1 1 0 0 1 0 1 0 0 0 3 0 0 2 2 0 3 0 1 0 0 0 0 0 0 0 1 0 0 0 0 0 5 0 1 0 0 1 0 2 0 2 1 2 1 0 1 0 2 1 0 0 1 0 0 1 0 0 1 0 0 1 0 1 0 3 1 0 0 1 6 0 0 1 0 0 0 0 0 4 1 0 0 1 0 0 1 1 0 2 0 0 1 1 0 6 3 0 3 0 0 0 7 3 1 1 3 1 0 0 1 1 1 3 1 1 0 1 0 0 1 0 2 0 1 0 1 0 2 1 0 0 0 0 0 3 0 1 0 0 2 0 0 5 2 1 0 0 0 3 0 2 1 0 0 0 4 3 0 4 1 0 3 0 4 1 0 0 5 1 1 1 0 0 0 0 0 1 3 0 0 1 2 0 0 4 0 0 0 1 2 0 0 2 2 1 0 3 0 1 4 0 0 0 6 0 0 0 2 0 2 2 0 0 1 1 0 1 0 7 1 0 0 5 0 1 0 4 0 1 0 1 0 0 1 0 0 0 4 2 1 5 0 0 0 0 0 0 7 0 0 2 0 4 0 1 0 2 0 4 1 6 1 0 1 0 19 6 2 6 0 0 3 0 4 3 0 0 2 0 0 0 1 2 0 2 0 1 4 0 0 0 0 0 0 5 2 0 2 0 6 5 1 0 1 0 0 1 10 0 1 2 0 1 0 0 3 2 0 0 1 1 5 0 0 2 1 3 1 0 1 0 1 0 0 0 1 0 4 1 0 0 6 4 2 3 4 1 0 1 8 1 0 3 1 0 0 1 0 1 5 0 0 1 2 4 7 0 0 5 1 1 2 0 4 2 0 1 0 0 0 6 1 3 2 0 0 3 3 2 1 1 0 5 0 2 1 2 1 0 0 1 1 0 0 1 0 5 1 8 4 1 0 1 0 0 0 0 0 5 1 1 0 5 0 3 3 1 0 0 0 0 0 0 1 5 1 0 1 1 4 1 0 1 5 0 1 1 1 0 0 1 4 1 1 1 3 1 0 1 7 0 1 4 0 0 1 2 4 1 0 1'],
    ["画图", "GANs", '23536 344 205 110 113 0 109 4 10 59 13 58 55 16 179 22 0 50 8 25 109 2 53 27 67 0 8 132 0 22 18 0 1 11 1 19 132 20 1 196 0 169 0 14 19 3 0 0 52 0 0 4 11 3 53 15 5 21 0 133 2 0 21 26 0 11 39 7 16 0 0 21 13 7 1 14 7 18 13 17 6 48 7 0 0 0 70 2 18 8 0 9 51 14 20 0 19 7 21 10 4 7 21 20 9 6 3 12 14 33 3 13 7 1 1 1 0 1 16 2 7 11 0 2 2 15 1 2 4 9 0 2 9 26 14 6 6 10 2 3 1 2 10 2 26 1 14 15 6 0 0 1 0 1 0 15 11 1 0 0 3 2 31 5 7 2 0 20 26 1 27 1 6 1 0 7 0 1 7 0 20 0 0 7 0 0 1 1 4 14 4 1 0 30 0 19 13 10 3 12 1 1 0 19 1 7 1 0 1 15 7 3 0 9 0 13 0 15 39 3 8 3 8 33 1 9 5 17 21 5 21 58 11 24 26 7 42 0 1 34 1 1 14 41 2 0 4 0 0 12 11 5 3 6 7 5'],
    ["机器人", "Theseus", '182 555 4162 853 6544 1949 6182 1130 2435 1022 35 71 251 118 65 196 397 275 7 96 119 49 34 51 55 38 9 24 13 31 21 31 31 1 55 11 2 51 17 0 24 35 9 11 32 4 5 21 2 21 68 0 0 13 19 12 1 19 0 6 0 34 1 26 1 0 21 2 0 0 40 29 37 4 36 13 71 21 47 9 2 105 20 34'],
    ["生物", "Genetic algorithm", '1643 13971 4586 4207 252 298 132 31 49 85 32 37 48 55 9 13 104 29 50 8 125 46 0 0 0 0 1 52 18 6 14 1 4 10 51 9 16 3 31 30 0 0 0 0 22 29 52 2 15 2 11 7 13 17 6 19 2 43 4 19 1 5 13 42 14 12 38 4 27 0 17 7 0 0 0 0 0 1 5 12 5 32 1 3 0 15 1 7 13 2 6 11 4 6 9 9 9 14 13 1 0 9 3 0 1 1 3 2 5 18 7 9 8 9 2 2 3 0 0 12 21 18 1 0 10 0 18 9 6 0 0 0 3 4 4 0 13 1 17 5 23 2 5 5 1 3 3 1 23 4 35 8 15 0 5 1 6 1 2 4 4 11 1 1 4 3 6 0 0 5 0 1 1 1 0 6 10 1 7 0 0 9 2 1 4 1 3 0 4 2 1 2 1 1 6 8 0 4 3 2 0 4 3 0 6 1 2 0 1 0 9 7 0 5 0 1 0 1 2 5 2 7 0 3 0 0 1 6 2 4 1 3 1 9 1 0 0 0 4 1 2 1 1 1 0 7 0 1 0 3 0 0 0 0 1 1 0 0 1 0 0 1 0 0 1 0 0 1 1 0 0 0 0 0 0 0 0 1 0 0 1 1 0 1 0 0 0 0 1 0 0 0 0 1 0 1 0 1 0 0 1 0 0 0 1 0 0 0 1 1 1 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 1 0 0 2 0 0 0 1 0 1 1 0 0 3 3 1 0 0 1 0 0 1 0 0 1 0 1 0 0 0 1 0 2 13 4 4 4 2 7 1 5 7 47 33 0 31 17 0 0 22 16 21 19 67 23 18 7 0 0'],
    ["视频", "FAST", '20580 2955 14 137 175 18 379 108 430 1141 0 55 262 6 82 74 30 123 6 0 118 6 42 9 3 17 41 121 2 1 17 8 13 18 16 10 25 0 2 6 23 0 8 4 7 6 2 33 0 2 0 1 9 4 2 11 1 0 0 26 2 1 4 0 17 0 11 9 1 4 8 0 0 8 1 4 12 11 4 2 2 3 2 0 10 4 0 0 3 0 3 1 5 1 0 1 0 9 13 20 0 0 0 1 1 0 4 2 0 2 0 0 2 1 3 4 5 0 2 8 0 0 8 8 3 10 2 0 3 3 2 9 1 2 4 0 2 1 4 2 4 2 4 3 0 1 0 0 5 3 4 2 2 1 2 0 0 1 2 4 9 5 1 5 1 1 1 5 0 2 8 6 0 1 5 1 0 0 0 0 4 0 3 8 3 29 0 3 1 4 9 1 0 0 11 15 5 7 0 1 3 3 0 0 0 1 0 4 3 1 7 0 0 6 9 21 11 1 16 56 2 0 0 32 27 8 6 13 8 13 22 0 0 22 4 11 6 8 1 19 20 9 11 0 3 0 8 4 13 3 4 2'],
    ["几样合在一起", "SC-NLM", '23689 1769 147 332 0 55 0 0 0 4 74 13 11 61 58 13 34 17 0 0 3 17 87 32 13 25 7 4 66 23 59 79 30 14 17 16 1 2 7 8 4 2 7 11 15 13 11 2 2 8 34 0 2 11 3 13 5 1 3 12 6 0 0 8 2 9 1 0 1 0 0 6 0 0 9 2 7 5 0 0 6 7 0 17 10 0 2 6 1 1 5 1 6 0 1 8 12 3 0 3 0 1 3 0 6 1 4 9 5 7 0 2 1 3 0 3 9 2 2 2 0 5 2 0 3 2 0 1 0 27 5 1 2 4 0 0 4 6 0 2 9 0 1 2 0 0 19 0 0 7 0 1 2 3 2 15 6 5 1 1 0 0 1 0 5 0 1 13 3 6 4 0 0 1 0 2 7 15 3 0 2 1 4 1 7 0 1 1 0 0 1 0 0 5 0 2 0 0 6 0 0 1 5 2 18 8 1 3 1 0 2 7 9 1 2 1 0 1 0 0 0 0 5 3 4 0 3 4 2 0 0 4 0 1 2 6 1 0 0 1 1 8 0 0 7 2 0 0 1 1 1 1 0 0 0 12 6 1 2 2 8 0 1 0 2 0 1 1 11 0 1 6 0 0 4 0 0 3 5 3 3 10 12 2 8 1 3 1 2 0 0 8 0 0 0 5 28 1 4 0 1 6 0 5 2 1 0 8 0 6 4 5 13 1 0 5 6 8 0 7 2 7 11 38 9 0 0 3 2 12 2 0 11 13 0 3 6 1 1 5 0 8 0 1 0 5 1 6 6 8 1 9 3 2 0 6 0 1 2 11 0 0 7 2 0 7 0 0 6 1 5 0 0 3 6 6 5 1 1 1 1 5 1 12 1 1 6 9 4 0 0 0 1 5 1 7 6 0 1 2 0 0 8 3 1 9 4 0 0 1 2 4 1 0 1'],
    ["声音、音乐", "RNN (SGD+CLR)", '22993 2323 1238 40 73 21 38 41 3 21 30 48 105 6 2 32 1 0 1 1 19 72 8 19 23 0 3 0 24 39 22 43 16 7 20 11 8 1 5 16 0 8 38 3 15 21 20 0 1 0 18 36 73 55 68 72 34 11 0 4 12 1 7 1 18 8 3 11 1 42 14 1 6 8 20 1 20 8 0 13 1 0 0 0 12 13 3 6'],
    ["三维", "3D city reconstruction", '21821 2621 181 6 583 318 1275 130 38 59 73 73 18 37 57 31 0 45 24 3 8 12 1 2 39 21 1 10 5 118 101 20 327'],
  ];
  const SAMPLE = () => ({ rows: DATA.map(([name, first, s]) => { let d = 0; return { name, first, d: s.split(' ').map(v => d += +v) }; }), origin: '1950-01-01', end: 28080, unit: '个模型', mark: '一个方块＝一个模型', from: 'Epoch AI，AI 模型数据库，2026 年，CC BY 4.0' });
})();
