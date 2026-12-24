/* 散尘　把「有多说不准」画出来，替代误差棒。
   每一项是一小把点，从它自己的分布里按分位数取，不是随机撒：说得准的收成一根竖直的亮线，说不准的散成一片尘。每一项的点一样多，墨也一样多。
   左右＝这个数是多少（每一项都从自己那条零线量起，全屏同一个比例）。上下不是数据，只为把点错开，一行正好一个点。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, mid, fmt } = GW;

  // ---------- 取分位数 ----------
  // 标准正态：累积概率 p 的那一刀切在几个标准差的地方。Peter Acklam 的有理式近似（相对误差 1.15e-9 以内）：两头一套系数，中间一套。出处见 CREDITS.md
  const A = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239], B = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const C = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], E = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const TAIL = .02425, side = q => (((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) / ((((E[0] * q + E[1]) * q + E[2]) * q + E[3]) * q + 1);
  function probit(p) {
    if (p < TAIL) return side(Math.sqrt(-2 * Math.log(p))); if (p > 1 - TAIL) return -side(Math.sqrt(-2 * Math.log(1 - p)));
    const q = p - .5, r = q * q; return (((((A[0] * r + A[1]) * r + A[2]) * r + A[3]) * r + A[4]) * r + A[5]) * q / (((((B[0] * r + B[1]) * r + B[2]) * r + B[3]) * r + B[4]) * r + 1);
  }
  const Z95 = 1.959964;                                                                              // 95% 区间的一半有几个标准误
  // 一项数据 → 「给累积概率，还它的值」。三种给法：手里有一堆抽样就直接用抽样。有 95% 区间就两边各算各的宽。只有标准误就按正态
  function quantile(d) {
    if (d.draws) { const s = Float64Array.from(d.draws).sort(), m = s.length; return p => { const h = clamp(p * m - .5, 0, m - 1), i = Math.floor(h), j = Math.min(m - 1, i + 1); return lerp(s[i], s[j], h - i); }; }
    const lo = d.lo != null ? (d.est - d.lo) / Z95 : d.se, hi = d.hi != null ? (d.hi - d.est) / Z95 : d.se; return p => { const z = probit(p); return d.est + z * (z < 0 ? lo : hi); };
  }

  // ---------- 屏上的位置 ----------
  const LEFT = GW.SAFE.left, RIGHT = GW.SAFE.right, LOWEST = 880, TALL = 640;                        // 尘的底边最低到 880：下面留给名字（一行，排不下就两行）和出处。比 640 矮的，整块往上提，居中
  const MOST = 30, GAP = 26, FAR = 200, BROAD = 420;                                                            // 最多几项。相邻两把尘至少空 26 像素。项数少的时候最多空 200，免得散架。最宽的一把不过 420，再宽 200 粒就稀得不成一片
  const ORDER = [.1, .14, .19, .27, .37, .52, .72, 1, 1.4, 1.9, 2.4, 3.2];                           // 示例里 12 项的标准误：每一项约是前一项的 1.35 倍，头尾差 32 倍
  const NAMES = ['口径', '通高', '底径', '壁厚', '重量', '容积', '密度', '孔隙', '硬度', '釉厚', '光泽', '白度'];   // 前面的用卡尺和秤量，后面的靠眼睛和仪器读数，越往后越说不准

  GW.field('dust', {
    zh: '散尘', en: 'Quantile dust', face: 'black',
    says: '每个数有多说得准：准的是一根线，不准的是一片尘，压到零线的还不能算数',
    mark: '一粒＝这一项可能性的一小份（默认分成 200 粒，一粒占 0.5%）', data: '{ items: [{ name, est, se }] 或 [{ name, est, lo, hi }]（95% 区间）或 [{ name, draws: [抽样…] }], unit, title, zero: 跟谁比（默认 0）, one: 挑哪一项, from }　最多 30 项，3—14 项最好看',
    nums: ['items.*.est', 'items.*.se', 'items.*.lo', 'items.*.hi', 'items.*.draws.*', 'zero'],
    params: {
      n: { v: 200, min: 60, max: 400, step: 20, zh: '一项几粒', u: '粒', kind: 'data' },
      r: { v: 2.4, min: 1.4, max: 3.4, step: .1, zh: '一粒多大', u: '像素', kind: 'look' },
      tall: { v: 640, min: 360, max: 680, step: 20, zh: '一把尘多高', u: '像素', kind: 'look' },
      scale: { v: 1, min: .4, max: 1, step: .05, zh: '左右放多大（1＝排满左右边线）', u: '', kind: 'look' },
      dim: { v: .5, min: .2, max: .9, step: .02, zh: '挑出一项以后，别的留多亮（0—1）', u: '', kind: 'look' },
      spread: { v: 4600, min: 2400, max: 8000, step: 200, zh: '散开用多久', u: '毫秒', kind: 'time' },
      turn: { v: 48, min: 24, max: 60, step: 2, zh: '循环时换位一圈多久', u: '秒', kind: 'time' },
    },
    notData: ['一粒的上下位置（只为错开，一行一粒）', '落下的先后和换位的先后', '两条零线隔多远（由尘的宽窄排出来）', '挑出一项以后别的变暗', '循环时两粒互换左右的路线'],
    sample(P, GW, rng) {
      // 估计值是造的：只有白度那一项小到压着零线，别的都离零线三个标准误以上
      const est = [2.6, 1.9, 3.3, 2.2, 2.9, 3.6, 3.1, 4.4, 5.2, 6, 7.3, 3.7], items = NAMES.map((name, i) => ({ name, est: est[i], se: ORDER[i], k: rng() })).sort((a, b) => a.k - b.k).map(({ name, est, se }) => ({ name, est, se }));
      return { title: '第二批瓷碗比第一批大多少', unit: '%', items, from: '示例数据' };
    },
    build(S, P, D) {
      const { M, text, num, col } = S, n = Math.round(P.n), stop = s => { throw new Error('散尘（dust）：' + s); }, ok1 = Number.isFinite;
      if (!D || !Array.isArray(D.items) || !D.items.length) stop('items 是空的，至少给一项'); if (D.items.length > MOST) stop(`给了 ${D.items.length} 项，最多 ${MOST} 项，再多每把尘就窄得看不出松紧了。先挑出要讲的，或者分几张画`); if (D.zero != null && !ok1(D.zero)) stop('zero 要是一个数');
      D.items.forEach((d, i) => { const w = `第 ${i + 1} 项${d.name ? `「${d.name}」` : ''}`; if (d.draws) { if (d.draws.length < 20 || !Array.from(d.draws).every(ok1)) stop(w + '的 draws 至少要 20 个数，而且每个都是数'); return; } if (!ok1(d.est)) stop(w + '缺估计值 est'); if (d.lo != null || d.hi != null) { if (!ok1(d.lo) || !ok1(d.hi) || d.lo > d.est || d.hi < d.est) stop(w + '的 lo、hi 要成对给，而且 lo ≤ est ≤ hi'); } else if (!ok1(d.se) || d.se < 0) stop(w + '要给标准误 se（不小于 0），或者 lo 和 hi，或者 draws'); });
      const N = D.items.length, zero = D.zero || 0, plain = v => Number(v).toLocaleString('en-US', { maximumSignificantDigits: 6 }), FOOT = LOWEST - Math.max(0, TALL - P.tall) / 2, TOP = FOOT - P.tall, HALF = Math.floor(n / 2);
      // 第 i 粒取累积概率 (i＋½)/n 的那个值：把分布切成一样多的 n 份，每份正中取一粒
      const it = D.items.map((d, j) => { const Q = quantile(d), v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Q((i + .5) / n) - zero; return { d, j, v, mid: Q(.5) - zero, wide: Q(.975) - Q(.025), over: 0 }; });
      for (const a of it) { a.side = a.mid < 0 ? -1 : 1; let k = 0; for (const x of a.v) if (x * a.side < 0) k++; a.over = k; }                                    // 有几粒落在零线的另一边
      const byWide = it.slice().sort((a, b) => a.wide - b.wide || a.j - b.j); byWide.forEach((a, s) => { a.slot = s; });
      const pick = D.one != null ? it.find(a => a.j === D.one || a.d.name === D.one) : null, near = a => Math.abs(a.mid) / (a.wide || 1e-12), one = pick || it.slice().sort((a, b) => b.over - a.over || near(a) - near(b))[0];   // 没指定就挑压过零线最多的那一项。一样多就挑离零线最近的（拿它自己的宽去比）
      if (D.one != null && !pick) stop(`one 指的「${D.one}」不在 items 里（给第几项，从 0 数起，或者给名字）`); if (it.every(a => !a.v[0] && !a.v[n - 1])) stop('每一项都正好等于零线、也没有误差，没有东西可画');
      const MIX = it.some(a => a.mid > 0) && it.some(a => a.mid < 0);                                 // 有正有负：零线脚下才加一道横的，好认哪把尘归哪条零线
      // 左右比例：全屏同一个。每一项占多宽由它自己定（零线和最远的两粒都要装下，名字也要装下），一项挨一项排满左右边线，放到最大。名字先排一行。一行排不下（要占掉四分之三还多）就高低错开排两行。两行也排不下，只写挑出来那一项的
      const RD = P.r + 1, WID = RIGHT - LEFT, HALFNAME = it.map(a => { S.g.font = GW.font('sans', 28); return Math.min(WID, S.g.measureText(a.d.name || '').width) / 2; }), LONG = Math.max(...HALFNAME), ROWS = HALFNAME.reduce((w, h) => w + 2 * h + GAP, 0) < WID * .75 ? 1 : N * (LONG + GAP) < (WID - LONG) * .75 ? 2 : 0;
      const CH = it.map((a, j) => ROWS === 1 ? HALFNAME[j] : ROWS ? LONG / 2 : 9), ROOM = WID - (ROWS === 2 ? LONG : 0), L0 = (a, k) => Math.max(-Math.min(0, a.v[0]) * k + RD, CH[a.j]), R0 = (a, k) => Math.max(Math.max(0, a.v[n - 1]) * k + RD, CH[a.j]);   // 零线左边、右边各要多宽
      const all = k => it.reduce((w, a) => w + L0(a, k) + R0(a, k), 0), most = Math.max(...it.map(a => a.v[n - 1] - a.v[0]));
      let k0 = 0, k1 = 1; const ok = k => all(k) + (N - 1) * GAP <= ROOM && most * k <= BROAD; while (k1 < 1e12 && ok(k1)) k1 *= 2; for (let i = 0; i < 60; i++) { const k = (k0 + k1) / 2; ok(k) ? k0 = k : k1 = k; }
      const K = k0 * P.scale, free = N > 1 ? Math.min(FAR, (ROOM - all(K)) / (N - 1)) : 0, left = LEFT + (WID - all(K) - free * (N - 1)) / 2, line = L => { const z = []; let x = left; for (const a of L) { z[a.j] = x + L0(a, K); x += L0(a, K) + R0(a, K) + free; } return z; }, Z0 = line(it), Z1 = line(byWide);   // 每一项的零线在哪：原来的次序、排好的次序

      // 每一粒站在第几行：把一项从小到大分成十段，每一段的粒都从下到上匀着站，所以随便截一段高度，里面都差不多是同一个分布，不会歪成蛇形。一格之内再错开，看不出格子
      const row = it.map(() => { const key = Array.from({ length: n }), y = new Float32Array(n), rk = new Float32Array(n); for (let q = 0; q < 10; q++) { const i0 = Math.ceil(q * n / 10), m = Math.ceil((q + 1) * n / 10) - i0, o = Array.from({ length: m }, (_, i) => i); for (let i = m - 1; i > 0; i--) { const w = Math.floor(S.rng() * (i + 1)); [o[i], o[w]] = [o[w], o[i]]; } for (let i = 0; i < m; i++) key[i0 + i] = [(o[i] + S.rng()) / m, i0 + i]; } key.sort((a, b) => a[0] - b[0]).forEach(([, i], q) => { y[i] = FOOT - (q + .5) / n * P.tall; rk[i] = (q + .5) / n; }); return { y, rk }; });
      // 循环：两粒一对，互换左右，过一阵再换回来，所以每一刻的点数分布都还是那一个分布
      const LOOP = P.turn * 1000, SW = LOOP * .26, mate = it.map(() => { const o = Array.from({ length: n }, (_, i) => i), m = new Int32Array(n).fill(-1), g = new Float32Array(n), b = new Float32Array(n); for (let i = n - 1; i > 0; i--) { const q = Math.floor(S.rng() * (i + 1)); [o[i], o[q]] = [o[q], o[i]]; } for (let q = 0; q < HALF; q++) { const i = o[2 * q], w = o[2 * q + 1], t1 = S.rng() * (LOOP - 2 * SW), t2 = lerp(t1 + SW, LOOP - SW, S.rng()); m[i] = w; m[w] = i; g[i] = g[w] = t1; b[i] = b[w] = t2; } return { m, g, b }; });
      // 从 x 走到 y，走到一半的时候正好过零线：一对里一个过去、一个过来，同时过，所以过线的粒数从头到尾不变
      function cross(x, y, s) { if (x * y >= 0) return lerp(x, y, s); const f = -x / (y - x), g = Math.log(Math.max(1e-4, Math.min(f, 1 - f))) / Math.log(.5); return lerp(x, y, f < .5 ? Math.pow(s, g) : 1 - Math.pow(1 - s, g)); }
      function swap(a, i, c) { const q = mate[a.j]; if (q.m[i] < 0) return 0; c %= LOOP; return c < q.b[i] ? smooth(0, SW, c - q.g[i]) : 1 - smooth(0, SW, c - q.b[i]); }          // 换到哪儿了：0 在自己的位置，1 在对方的位置
      function drift(a, i, c) { const w = swap(a, i, c); return w ? cross(a.v[i], a.v[mate[a.j].m[i]], w) : a.v[i]; }
      // 上一拍没放完就按了：剩下的那一截接着放，起头还是原来的快慢，越放越快，最多 1.6 秒赶完
      const CATCH = 1600, rush = (from, end, t) => { const rest = end - from; if (!(rest > 0)) return end; const d = Math.min(rest, CATCH), w = clamp(t / d), a = d / rest; return from + rest * (a * w + (1 - a) * w * w); };

      // ---------- 第 0 拍：沙从上面落下来，堆成一根线 ----------
      const HIGH = TOP - 56, G = 5200, IN = 500, ONE = 1500, REST = 2700, LAG = 130, FILL = 1150;                      // 从多高掉下来（在标题下面，不从字上穿过去），往下掉的加速度，第一根几时开始、堆多久，其余的几时开始、一根比一根晚多少、堆多久
      const fall = y => Math.sqrt(2 * (y - HIGH) / G) * 1000, start = j => j ? REST + (j - 1) * LAG : IN, land = (j, u) => start(j) + fall(FOOT) + (j ? FILL : ONE) * mid(u), full = j => start(j) + fall(FOOT) + (j ? FILL : ONE), END0 = full(N - 1);
      // ---------- 第 1 拍：各照各的误差散开 ----------
      const GO = 500, END1 = GO + P.spread, MS0 = Math.round(END0 + 900), MS1 = Math.round(END1 + 900), open = t => GW.run(seg(t, GO, END1), .4);   // open：散开了几成
      // ---------- 第 2 拍：排队、停、点出一项 ----------
      const MV = 300, trip = a => { const d = Math.abs(Z1[a.j] - Z0[a.j]); return d < 1 && a.slot === a.j ? 0 : 1100 + 1.05 * d; }, leave = a => MV + a.slot * 150, SORTED = Math.max(...it.map(a => leave(a) + trip(a))), HOT = SORTED + 1200, CNT = HOT + 900, CD = one.over ? 500 + 60 * Math.min(30, one.over) : 0, END2 = CNT + CD, MS2 = Math.round(END2 + 900);
      const past = []; for (let i = 0; i < n; i++) if (one.v[i] * one.side < 0) past.push(i); past.sort((a, b) => row[one.j].y[b] - row[one.j].y[a]); const lit = new Float32Array(n).fill(1e9); past.forEach((i, q) => { lit[i] = CNT + CD * (q + 1) / past.length; }); const OVER = Uint8Array.from(one.v, x => x * one.side < 0 ? 1 : 0), DRAW = it.filter(q => q !== one).concat(one);   // 过线的从下往上一粒一粒数

      const base = (q, x, a, u = 1) => { if (u > 0) { const y = FOOT + 14; M.line(x, y, x, lerp(y, TOP - 14, u), 1.4, a, col.mute); if (MIX) M.line(x, y, x + q.mid * K * u, y, 1.4, a, col.mute); } };   // 零线
      const tag = (x, al) => text(plain(zero), x, TOP - 28, 28, { al: 'mid', a: al, c: S.c.sub });         // 零线头上的「0」：只写在第一根和红的那一根上，别的照着看
      const name = (a, x, al, c, low) => { if (ROWS || c) text(a.d.name, clamp(x, LEFT + HALFNAME[a.j], RIGHT - HALFNAME[a.j]), FOOT + (ROWS === 2 && low ? 98 : 58), 28, { al: 'mid', a: al, c, max: WID }); };
      const UNIT = 130 / K, TEN = Math.pow(10, Math.floor(Math.log10(UNIT) + 1e-9)), bar = [5, 2, 1].find(m => m * TEN <= UNIT * (1 + 1e-6)) * TEN, UN = D.unit ? (/^[%‰°]/.test(D.unit) ? '' : ' ') + D.unit : '';   // 比例尺：不超过 130 像素的整数（1、2、5 乘十的几次方）
      function around(a) { text(D.title || '', LEFT, 110, 40, { a }); S.source(D.from, a); const w = bar * K, y = GW.SAFE.base - 9; M.line(RIGHT - w, y, RIGHT, y, 2, a, col.sub); text(plain(bar) + UN, RIGHT - w - 14, GW.SAFE.base, 28, { al: 'right', a, c: S.c.sub }); }

      return {
        beats: [{ ms: MS0, zh: '每一项只有一条中间线' }, { ms: MS1, zh: '各照各的误差散开', loop: true }, { ms: MS2, zh: '按说得准的程度排，点出压过零线的一项', loop: true }],
        frame(b, t, from) {
          const fr = from == null ? (b === 1 ? MS0 : MS1) : from;
          if (b < 2) {
            const s = b ? rush(fr, MS0, t) : t, u = b ? open(t) : 0, c = b ? Math.max(0, t - MS1) : 0; around(smooth(150, 800, s));                  // s：沙落到第几毫秒了，u：散开了几成
            for (const a of it) {
              const j = a.j, R = row[j], s0 = start(j), x0 = Z0[j]; base(a, x0, .8, ease(seg(s, s0 - 300, s0 + 500))); name(a, x0, smooth(s0, s0 + 500, s), null, j % 2); if (!j) tag(x0, smooth(s0, s0 + 500, s));
              for (let i = 0; i < n; i++) {
                const x = x0 + (c ? drift(a, i, c) : lerp(a.mid, a.v[i], u)) * K, y = R.y[i]; if (s >= END0) { M.dot(x, y, P.r, .95, col.fg); continue; }
                const f = fall(y), q = s - land(j, R.rk[i]) + f; if (q <= 0) continue; if (q < f) { const p = w => HIGH + .5 * G * w * w / 1e6, o = smooth(0, 90, q); M.line(x, p(Math.max(0, q - 30)), x, p(q), 1, 0, col.fg, P.r * 1.6, .5 * o); M.dot(x, p(q), P.r, .95 * o, col.fg); } else M.dot(x, y, P.r, .95, col.fg);
              }
            }
            return;
          }
          around(1); const c = Math.max(0, t - MS2), c0 = Math.max(0, fr - MS1), u = open(rush(fr, END1, t)), back = c0 ? 1 - smooth(0, CATCH, t) : 0, h = smooth(HOT, HOT + 600, t), off = lerp(1, P.dim, h); let cnt = 0;   // c0：上一拍循环到哪儿了，back：还剩几成没收回来
          for (const a of DRAW) {
            const R = row[a.j], T = trip(a), w = T ? ease(seg(t, leave(a), leave(a) + T)) : 1, x = lerp(Z0[a.j], Z1[a.j], w), me = a === one, C = me ? GW.mix(S.c.fg, S.c.hot, h) : col.fg, show = T ? 1 - smooth(0, .02, w) + smooth(.98, 1, w) : 1;           // 名字一动就隐去，到位再出来，路上不和别人的叠
            base(a, x, me ? lerp(.8, 1, h) : .8 * lerp(1, .75, h)); name(a, x, (me ? 1 : off) * show, me && h > .5 ? S.c.hot : null, (w < .5 ? a.j : a.slot) % 2); if (me || !a.j) tag(x, (me ? (a.j ? h : 1) : off) * show);
            for (let i = 0; i < n; i++) {
              let v = lerp(a.mid, a.v[i], u), e = 0; if (c) v = drift(a, i, c); else if (back > 0) v = lerp(v, drift(a, i, c0 + t), back);
              if (me) { if (c) { const m = mate[a.j].m[i]; e = OVER[i]; if (m >= 0 && OVER[m] !== e) e = lerp(e, OVER[m], smooth(.4, .6, swap(a, i, c))); } else if (t >= lit[i]) { e = 1; cnt++; } }             // e：这一粒算不算过了零线。换位的那一对一个亮起来、一个暗下去，不闪
              M.dot(x + v * K, R.y[i], P.r * (1 + .5 * e), me ? lerp(.95, lerp(.78, 1, e), h) : .95 * off, C);
            }
          }
          if (c) cnt = one.over; num(fmt(cnt), `/ ${n} 粒过${zero ? ` ${plain(zero)} ` : '零'}线`, RIGHT, 130, 96, { al: 'right', a: smooth(CNT - 300, CNT + 200, t) });
        },
        cues: b => b === 0 ? [[IN + fall(FOOT), 'rain', { d: ONE / 1000, n, p0: 12, p1: 15, v: .3, pan: -.7 }], ...(N > 1 ? [[REST + fall(FOOT), 'rain', { d: (END0 - REST - fall(FOOT)) / 1000, n: Math.min(1600, n * (N - 1)), p0: 10, p1: 15, v: .32 }]] : [])] : b === 1 ? [[GO, 'whoosh', { d: P.spread / 1000, v: .32 }]] : [[MV, 'whoosh', { d: (SORTED - MV) / 1000, v: .2 }], [HOT, 'bell', { p: 7, v: .35, d: 4, pan: .5 }], ...(one.over ? [[CNT, 'rain', { d: CD / 1000, n: one.over, p0: 12, p1: 14, v: .3, pan: .5 }]] : [])],
        _: { it, one, K, Z0, Z1, drift, probit, bar, ROWS },                                                       // 检查用
      };
    },
  });
})();
