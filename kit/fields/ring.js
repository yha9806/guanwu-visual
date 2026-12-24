/* 年轮　一圈是一年，圈有多宽就是那年有多少。红的那一圈剥下来、拉直、推近，一道一道数。
   真数据　圈的宽窄＝data.years 里那一年的数。半径＝到那一年为止一共多少。平均＝全部相加 ÷ 年数，当场算
   画法　　正圆、从正上方剪开、先数哪一道、快慢。圈里不分先后，因为数据里没有
   嘴上别说　「这一圈面积大，所以那年多」：同样多的两年，外面那圈面积更大。只比宽窄 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, fmt, zoom, view } = GW;
  const CX = 1230, CY = 540, FIRST = 300, UPY = 400, UPR = 330, STRIP = 860, LONG = 1600, ENDX = 820, FOOT = 730, CATCH = 900, LATE = 1800, MOST = 120, EDGE = 1824;      // 盘心，第一圈近看多大，剥的时候盘挪到哪、多大，拉直以后放在哪、最长多少，数的时候断口和底边在哪，按早了多久赶上，一圈最多数几道，右边收在哪
  GW.field('ring', {
    zh: '年轮', en: 'Tree rings', face: 'paper',
    says: '一年一圈往外长，哪年多哪年少看圈的宽窄。挑出一年剥下来拉直，数得清那年有多少',
    mark: '一圈＝一年。推近了，一道线代表同样多个，几个写在画面上', data: '{ years: [[年, 数], …], mark: 哪一年是红的, name: 那一年叫什么, unit, from }　年份要连着，从早到晚，12—120 年。数不小于 0，红的那一年要大于 0',
    nums: ['years.*.*', 'mark'],
    params: {
      per: { v: 1, min: 1, max: 10, step: 1, zh: '一道线代表几个', u: '个', kind: 'data' },
      dec: { v: 10, min: 5, max: 25, step: 5, zh: '隔几年一道粗线', u: '年', kind: 'data' },
      R: { v: 440, min: 300, max: 460, step: 10, zh: '整盘多大（半径）', u: '像素', kind: 'look' },
      edge: { v: 1.1, min: .6, max: 2, step: .1, zh: '年和年之间的线多粗', u: '像素', kind: 'look' },
      dim: { v: .35, min: .12, max: .7, step: .01, zh: '别的年压到多淡', u: '', kind: 'look' },
      thick: { v: 300, min: 200, max: 420, step: 10, zh: '数的时候那一圈多厚', u: '像素', kind: 'look' },
      pace: { v: 120, min: 60, max: 240, step: 10, zh: '长一年要多久', u: '毫秒', kind: 'time' },
      open: { v: 5000, min: 2500, max: 9000, step: 250, zh: '拉直要多久', u: '毫秒', kind: 'time' },
    },
    notData: ['圈是正圆（真的树不会这么圆）', '从正上方剪开', '一圈里哪道线在里、哪道在外，先数哪一道', '拉直以后里外一样长（照中线算，原来外沿比里沿长 2π × 圈宽）', '圈的面积（同样多的两年，外面那圈面积更大，只比宽窄）'],
    // 造的：七十六年，慢慢多起来，好年坏年连着来
    sample: (P, GW, rng) => { let z = 0; const years = []; for (let i = 0; i < 76; i++) { z = .62 * z + .34 * GW.gauss(rng); years.push([1950 + i, Math.max(6, Math.round((24 + i * .3) * Math.exp(z)))]); } return { years, mark: 1984, name: '出生那年', unit: '件', from: '示例数据' }; },
    build(S, P, D) {
      const { M, text, num, col } = S, Y = D.years, n = Y.length, m = Y.findIndex(y => y[0] === D.mark), unit = D.unit || '个';
      if (n < 12) throw new Error(`年轮（ring）要十二年以上，现在只有 ${n} 年。两三个数换葵盘（disc），再多几个就画折线`); Y.forEach((y, i) => { if (!Array.isArray(y) || y.length !== 2) throw new Error(`年轮（ring）：years 第 ${i + 1} 项要写成 [年, 数]，两个数。数里不写逗号，1,250 写成 1250`); if (!(y[1] >= 0)) throw new Error(`年轮（ring）：${y[0]} 年的数是 ${y[1]}，要写不小于 0 的数`); if (i && y[0] !== Y[i - 1][0] + 1) throw new Error(`年轮（ring）：${Y[i - 1][0]} 后面接的是 ${y[0]}，年份要连着。没有数的年不能跳过去`); }); if (m < 0) throw new Error(`年轮（ring）：${D.mark == null ? '没有写 mark。哪一年画成红的' : `years 里没有 ${D.mark} 年`}`); if (!(Y[m][1] > 0)) throw new Error('年轮（ring）：红的那一年是 0，没有圈可剥'); if (!(Y[0][1] > 0)) throw new Error('年轮（ring）：第一年是 0，正中没有东西，从有数的那年开始');
      // 尺子只有一把：半径上一个单位＝一个
      const cum = [0]; Y.forEach(y => cum.push(cum[cum.length - 1] + y[1])); let per = P.per, z = 0; while (Math.max(Y[m][1], Y[0][1]) / per > MOST) per = P.per * [2, 5, 10][z % 3] * Math.pow(10, Math.floor(z++ / 3));          // 一圈超过 120 道就数不清：一道线多代表几个，屏上跟着写
      const N = cum[n], L = Y.map(y => Math.ceil(y[1] / per - 1e-9)), w = Y[m][1], mid = (j, i) => (i * per + Math.min(Y[j][1], (i + 1) * per)) / 2, full = (j, i) => clamp(Y[j][1] / per - i) < .999 ? .45 : 1,          // 第 j 年第 i 道线在圈里多深。末了不满一道的，画淡
        r = (cum[m] + cum[m + 1]) / 2, LEN = 2 * Math.PI * r, mean = N / n;
      const cam = (k, X, Yy, x, y) => ({ x: x + (960 - X) / k, y: y + (540 - Yy) / k, w: 1920 / k });           // 每单位 k 像素，让 (x, y) 这一点落在屏上 (X, Yy)
      const K0 = FIRST / Y[0][1], K1 = P.R / N, K3 = Math.min(UPR / N, LONG / LEN), K4 = Math.min(P.thick / w, 610 / mean), C0 = cam(K0, CX, CY, 0, 0), C1 = cam(K1, CX, CY, 0, 0), C3 = cam(K3, CX, UPY, 0, 0), V3 = view(C3), SX = V3.x(960), SY = V3.y(STRIP), C4 = cam(K4, ENDX, FOOT, SX - LEN / 2, SY + w / 2);
      // 一道一道的线什么时候看得见：只看两道线在屏上隔几像素。交接的界线躲开三处停住的镜头，静帧不会停在两级当中
      const QE = Math.min(K0, K4) * per * .9, QB = Math.min(Math.max(6, K1 * per * 2), QE), QA = Math.min(QB * .6, Math.max(2, K1 * per * 1.2)), fine = q => smooth(QA, QB, q);
      // ---- 时间 ----
      const D0 = clamp(L[0] * 60, 900, 3000), BACK = Math.max(1200, Math.abs(Math.log10(K0 / K1)) / .6 * 1000), G0 = BACK + 400, GROW = P.pace * n, back = n - 1 - m, WALK = clamp(back * 55, 400, 3500), PEEL = 1300, PULL = PEEL + P.open + 1000, IN = Math.max(1500, Math.abs(Math.log10(K4 / K3)) / .6 * 1000), CNT = clamp(L[m] * 45, 900, 4500), T1 = IN + 500, T2 = T1 + CNT + 1200;
      const beats = [{ ms: 400 + D0 + 1200, zh: '第一年，一道一道' }, { ms: Math.round(G0 + GROW + 1100), zh: '一年一圈往外长' }, { ms: Math.round(WALK + 2700), zh: '从最外面往回找，红的那一年' }, { ms: Math.round(PULL + T2 + 1500), zh: '剥下来，拉直，推近了数' }];
      // 第 j 拍走到哪一刻了：正在放的照 t。放完的是它的 ms。没放完就被按走的，900 毫秒赶到头。第 1 拍路长（镜头要退近百倍），给 1.8 秒
      const clock = (b, t, j) => { if (j > b) return 0; if (j === b) return t; const f = S.froms[j + 1], E = beats[j].ms; if (f == null || f >= E) return E; let el = t; for (let i = j + 2; i <= b; i++) el += S.froms[i] || 0; if (j !== 1) return lerp(f, E, smooth(0, CATCH, el)); return f < G0 ? el < 1100 ? lerp(f, G0, smooth(0, 1100, el)) : lerp(G0, E, smooth(1100, LATE, el)) : lerp(f, E, smooth(0, LATE, el)); };
      // 往回找从什么时候开始：上一拍放完了就马上走。没放完，等树先长齐
      const walk0 = f => f != null && f < beats[1].ms ? LATE : 300;
      // 拉直：中线的长不变，弯度从 1/r 走到 0。底下那一点不离开。s 沿着走多远，d 往外多少
      const bend = (u, s, d, ax, ay) => { const q = (1 - u) / r; if (q * LEN < 1e-4) return [ax + s, ay + d]; const a = q * s; return [ax + Math.sin(a) * (1 / q + d), ay - (1 - Math.cos(a)) / q + Math.cos(a) * d]; };
      function disc(c, V, rho, a, whole, t0) {                                                        // 一盘年轮长到半径 rho。a 别的年多浓。whole 红的那圈还在不在盘里
        const k = V.k, X = V.X(0), Yy = V.Y(0), near = R => { const dx = Math.max(-X, 0, X - 1920), dy = Math.max(-Yy, 0, Yy - 1080), lo = Math.hypot(dx, dy), hi = Math.hypot(Math.max(X, 1920 - X), Math.max(Yy, 1080 - Yy)); return R > lo - 4 && R < hi + 4; };
        for (let j = 0; j < n && cum[j] < rho; j++) {
          const q = per * k, la = fine(q), out = Math.min(rho, cum[j + 1]), hot = j === m;
          if (la > .01 && (!hot || whole)) for (let i = 0; i < L[j]; i++) { const R = cum[j] + mid(j, i); if (R > out || !near(R * k)) continue; const u = t0 == null ? 1 : seg(t0, 400 + D0 * i / L[j], 400 + D0 * i / L[j] + 500); if (u > 0) M.ring(X, Yy, R * k, Math.min(1.8, q * .3), la * full(j, i) * (hot ? 1 : .8 * a), hot ? col.hot : col.fg, 0, u >= 1 ? 0 : u); }
          if (hot && whole && la < .99) { const R = (cum[j] + out) / 2 * k, b = (out - cum[j]) * k; if (near(R)) M.ring(X, Yy, R, b, 1 - la, col.hot); }
          if (j && near(cum[j] * k)) M.ring(X, Yy, cum[j] * k, P.edge * (Y[j][0] % P.dec ? 1 : 2), a * .9, col.fg);
        }
        if (near(rho * k)) M.ring(X, Yy, rho * k, P.edge, a * .9 * (1 - fine(per * k)), col.fg);                    // 近看时不画：那是边，不是一道，会被数进去
      }
      function strip(V, u, down, lit, zin) {                                                               // 剥下来的那一圈。lit 数到第几道，没开始数就是 null
        const k = V.k, ax = lerp(0, SX, down), ay = lerp(r, SY, down), q = per * k, la = fine(q), seg1 = (d, th, a) => { const g = Math.max(24, Math.ceil(LEN * k / 7)); let p = bend(u, -LEN / 2, d, ax, ay); for (let i = 1; i <= g; i++) { const z = bend(u, -LEN / 2 + LEN * i / g, d, ax, ay); M.line(V.X(p[0]), V.Y(p[1]), V.X(z[0]), V.Y(z[1]), th, a, col.hot); p = z; } };
        if (u >= 1) {
          const x0 = V.X(ax - LEN / 2), x1 = Math.min(lerp(1960, EDGE, smooth(0, IN, zin)), V.X(ax + LEN / 2)); if (la < .99) M.rect(x0, V.Y(ay - w / 2), x1 - x0, w * k, 1 - la, col.hot);
          if (la > .01) for (let i = 0; i < L[m]; i++) { const y = V.Y(ay + w / 2 - mid(m, i)), h = Math.min(2, q * .3); M.rect(x0, y - h / 2, x1 - x0, h, la * full(m, i) * (lit == null ? .4 : lerp(.4, 1, clamp(lit - i))), col.hot); }
        } else { const h = Math.max(1, Math.ceil(w * k / 3)); for (let i = 0; i < h; i++) seg1(((i + .5) / h - .5) * w, w * k / h + .3, 1); }
      }
      return {
        beats,
        frame(b, t) {
          const W0 = walk0(S.froms[2]), t0 = clock(b, t, 0), t1 = clock(b, t, 1), t2 = clock(b, t, 2), tt = clock(b, t, 3), t3 = Math.min(tt, PULL), t4 = Math.max(0, tt - PULL), near4 = b === 3 && tt > PULL;
          let c = zoom(C0, C1)(run(seg(t1, 0, BACK))); if (b >= 3) c = zoom(c, C3)(ease(seg(t3, 0, PEEL))); if (near4) c = zoom(c, C4)(run(seg(t4, 0, IN))); const V = view(c);
          const yr = clamp((t1 - G0) / P.pace, 1, n), j = Math.min(n - 1, Math.floor(yr)), rho = yr >= n ? N : cum[j] + (yr - j) * Y[j][1];           // 一年一样长的时间：宽的年长得快
          const pull = b >= 3 ? ease(seg(t3, PEEL, PEEL + P.open)) : 0;
          disc(c, V, rho, lerp(1, P.dim, b >= 2 ? smooth(W0 + WALK, W0 + WALK + 700, t2) : 0), pull <= 0, b === 0 ? t0 : t0 < beats[0].ms ? t0 : null);
          // 从最外面往回走，一年一年退到红的那一圈
          const at = b >= 2 ? lerp(n - 1, m, seg(t2, W0, W0 + WALK)) : n - 1, i = Math.round(at); if (b >= 2 && back) { const f = Math.floor(at), R = lerp(cum[f + 1], cum[Math.min(n, f + 2)], at - f), a = smooth(W0 - 300, W0, t2) * (1 - smooth(W0 + WALK, W0 + WALK + 500, t2)); M.ring(V.X(0), V.Y(0), R * V.k, 3.5, a, col.fg); }
          if (pull > 0) strip(V, pull, smooth(.12, .95, pull), near4 ? seg(t4, T1, T1 + CNT) * L[m] : null, t4);
          // 字：左边一组，底下出处
          const on = smooth(300, 900, t0), G = b >= 1 && t1 >= G0 - 400;
          num(String(b === 0 ? Y[0][0] : b === 1 || t2 < W0 ? Y[t1 < G0 ? 0 : Math.min(n - 1, Math.floor((t1 - G0) / P.pace))][0] : Y[i][0]), '年', 96, 530, 120, { a: on });
          if (b === 0) { num(fmt(Y[0][1]), unit, 96, 630, 64, { a: smooth(400 + D0, 900 + D0, t0) }); text(`一圈＝一年，一道线＝${fmt(per)} ${unit}`, 96, 710, 34, { c: S.c.sub, a: on }); }
          if (b === 1) { const a = 1 - smooth(BACK - 400, BACK, t1); if (!G) { num(fmt(Y[0][1]), unit, 96, 630, 64, { a: a * smooth(400 + D0, 900 + D0, t0) }); text(`一圈＝一年，一道线＝${fmt(per)} ${unit}`, 96, 710, 34, { c: S.c.sub, a: a * on }); } }
          if (b >= 1 && b <= 2 && G) num(fmt(Math.round(rho)), unit, 96, 630, 64, { pre: '共', a: smooth(G0 - 400, G0 + 200, t1) * (b === 2 ? lerp(1, .5, smooth(W0, W0 + 600, t2)) : 1) });
          if (b >= 1 && b <= 2 && G) { const a = smooth(G0 - 400, G0 + 200, t1); text('两道线之间＝一年，越宽越多', 96, 710, 34, { c: S.c.sub, a }); if (Y.some((y, k) => k && y[0] % P.dec === 0)) text(`粗线＝整 ${P.dec} 年`, 96, 762, 34, { c: S.c.sub, a }); }
          if (b >= 2) text(D.name || '', 96, 390, 48, { a: smooth(W0 + WALK, W0 + WALK + 600, t2) });
          if (near4) {
            const u = seg(t4, T1, T1 + CNT); num(fmt(u >= 1 ? w : Math.min(w, Math.floor(u * L[m]) * per)), unit, 96, 690, 120, { a: smooth(T1 - 300, T1 + 100, t4) }); text(`一道线＝${fmt(per)} ${unit}`, 96, 770, 34, { c: S.c.sub, a: smooth(T1 - 300, T1 + 100, t4) });
            const y = FOOT - mean * K4, e = ease(seg(t4, T2, T2 + 900)); if (e > 0) M.line(ENDX - 20, y, lerp(ENDX - 20, EDGE, e), y, 3, 1, col.fg); text(`平均 ${fmt(mean, mean < 100 ? 1 : 0)} ${unit}`, ENDX - 40, y + 12, 34, { al: 'right', a: smooth(T2, T2 + 600, t4) });
          }
          S.source(D.from, on);
        },
        cues: (b, from) => b === 0 ? [[400, 'rain', { d: (D0 + 400) / 1000, n: L[0], p0: 8, p1: 12, v: .3 }]] : b === 1 ? [[0, 'whoosh', { d: BACK / 1000, v: .3 }], [G0, 'rain', { d: GROW / 1000, n, p0: 5, p1: 10, v: .25 }], [G0 + P.pace * (m + 1), 'bell', { p: 7, v: .4, d: 3 }]] : b === 2 ? [[walk0(from) + WALK, 'pluck', { p: 7, v: .45 }]] : [[PEEL, 'brush', { d: P.open / 1000, v: .35 }], [PEEL + P.open, 'thud', { v: .35 }], [PULL, 'whoosh', { d: IN / 1000, v: .3 }], [PULL + T1, 'rain', { d: CNT / 1000, n: L[m], p0: 7, p1: 12, v: .35 }], [PULL + T2 + 900, 'dot', { p: 5, v: .35 }]],
      };
    },
  });
})();
