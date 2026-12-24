/* 翻倍　每翻一倍，要等多久。
   横轴是日子，一条细线。从第一个量过的点出发，跳到「头一个翻了一倍的」那一天，再从那一天跳下一道：弧有多宽，就等了多少天。
   大小一样的弧＝匀着翻。弧越来越窄＝越来越快。弧脚下挂着一堆方块，真的画 1、2、4、8……块，块块一样大，所以面积就是倍数。
   实点＝真量过的那一条。空圈、虚线＝推算或拟合出来的。最后头一道弧和最近一道弧左脚对齐，比宽窄。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, mix, fmt } = GW;

  // ---------- 版面（都是 1920×1080 上的像素） ----------
  const AX0 = 150, AX1 = 1766;                  // 轴的左右两头：右边留 58，最末一堆方块有一半伸在轴外
  const AY = 630;                               // 轴的高低
  const UP = 420, DOWN = 190;                   // 弧最高、拟合的弧最深各到多少：再高碰到标题，再深碰到大数。超过就把所有的弧一起压扁
  const YEAR_Y = AY + 42;                       // 年份写在轴下面、方块上面
  const PILE_Y = AY + 72, PILE_H = 230;         // 方块从这里往下挂，最多挂这么高，不碰出处那一行
  const R0 = 9, R1 = 4;                         // 落脚的那几个点、其余量过的点，各多大
  const CMP = { y: 806, r: 590, h: 610 };       // 最后一拍：地面多高。大弧的半径最多多少（再大就顶到标题）
  const OPEN = 1500;                            // 开头画轴、放下第一块，用多少毫秒
  const SEEN = .45;                             // 看拟合的时候，量出来的那几道弧退到几成（最近那一道朱砂不退）
  const HOLD = 900, FAST = 3;                   // 拟合：头一道走完停多久（这时出数），后面几道快几倍（都一样宽，不用一道一道看）
  const TAIL = 1100;                            // 每一拍末尾停多久再让人往下按
  const CATCH = 450;                            // 半路按下一拍：最多用这么久把上一拍没走完的赶完
  const DAY = 864e5, day = s => Date.parse(s + 'T00:00:00Z') / DAY;

  // ---------- 示例数据：METR 任务时长 1.1 版（CC BY 4.0），从 GPT-4 起，照发布日期排 ----------
  // [发布日期, 名字, 分钟]。分钟＝这个模型有一半把握做完的软件任务，换成专家来做要多久。超过 16 小时的 METR 自己说测不准，不收（只有 1 条）
  const METR = [['2023-03-14', 'GPT-4', 3.987428], ['2023-11-06', 'GPT-4 1106', 4.044959], ['2024-03-04', 'Claude 3 Opus', 3.952262], ['2024-04-09', 'GPT-4 Turbo', 3.732787], ['2024-05-13', 'GPT-4o', 6.991195], ['2024-06-20', 'Claude 3.5 Sonnet', 11.395377], ['2024-09-12', 'o1-preview', 20.326586], ['2024-10-22', 'Claude 3.5 Sonnet 1022', 20.522872], ['2024-12-05', 'o1', 38.831588], ['2025-02-24', 'Claude 3.7 Sonnet', 60.388937], ['2025-04-16', 'o3', 119.732634], ['2025-05-22', 'Claude Opus 4', 100.366123], ['2025-08-05', 'Claude Opus 4.1', 100.472004], ['2025-08-07', 'GPT-5', 203.012577], ['2025-11-18', 'Gemini 3 Pro', 224.325884], ['2025-11-19', 'GPT-5.1 Codex Max', 223.714694], ['2025-11-24', 'Claude Opus 4.5', 292.994594], ['2025-12-11', 'GPT-5.2', 352.249302], ['2026-02-05', 'Claude Opus 4.6', 718.80683], ['2026-02-05', 'GPT-5.3 Codex', 349.530732], ['2026-02-19', 'Gemini 3.1 Pro', 384.147435], ['2026-03-05', 'GPT-5.4', 341.735276]];

  // ---------- 从量过的点里找出每一次翻倍 ----------
  // 起点的 f 倍、f² 倍、f³ 倍……各是哪一天头一回做到的。一个点一口气翻过好几道，中间那几道没有人量过：按匀着涨推算，记 real: false
  // P 里一天只有一条（同一天几条，取最大的），照日子排好
  function hops(P, f) {
    const v0 = P[0].v, L = [{ d: P[0].d, k: 0, p: P[0], real: true }]; let prev = P[0];
    for (const p of P) if (p.v > prev.v) {
      const k = Math.floor(Math.log(p.v / v0) / Math.log(f) + 1e-9);
      for (let j = L.length; j <= k; j++) { const real = j === k, u = Math.log(v0 * f ** j / prev.v) / Math.log(p.v / prev.v); L.push({ d: real ? p.d : lerp(prev.d, p.d, u), k: j, p, real }); }
      prev = p;
    }
    return L;
  }

  GW.field('hop', {
    zh: '翻倍', en: 'Doubling hops', face: 'paper',
    says: '每翻一倍要等多久：弧有多宽就等了多少天，弧变窄就是翻得越来越快',
    mark: '一道弧＝翻一倍等的那段日子。一个实点＝一条量过的记录。一块＝起点那么多', data: '{ points: [{ date: "2023-03-14", v, name }]（3 条以上，最早那条当起点，v 大于 0）, title, unit: "一块＝什么", fit: { days, lo, hi }（可省）, from }',
    nums: ['points.*.v', 'fit.days', 'fit.lo', 'fit.hi'],
    params: {
      fold: { v: 2, min: 2, max: 4, step: 1, zh: '翻到几倍算跳一次', u: '倍', kind: 'data' },
      merge: { v: 0, min: 0, max: 2, step: 1, zh: '块多的那几堆并几回大块', u: '回', kind: 'data' },
      walk: { v: 8.5, min: 4, max: 12, step: .5, zh: '从轴的左头走到右头一共多久', u: '秒', kind: 'time' },
      rest: { v: 620, min: 300, max: 1100, step: 20, zh: '落脚以后停多久', u: '毫秒', kind: 'time' },
      rise: { v: 1, min: .5, max: 1, step: .05, zh: '弧多高（1 是正半圆）', u: '', kind: 'look' },
      w: { v: 4, min: 2, max: 6, step: .5, zh: '弧线多粗', u: '像素', kind: 'look' },
      pit: { v: 12, min: 6, max: 12, step: .5, zh: '方块隔多开', u: '像素', kind: 'look' },
    },
    notData: ['弧有多高（跟着宽度走，不另外表示什么）', '点在弧上走到一半时不等于日子过了一半，只有落脚那一刻对得上', '方块怎么排成一堆。跟着点走的那一堆浅灰是搬运，不算数', '拟合的弧从起点那一天起步（拟合只给了多少天翻一倍）。头一道以后走得快', '最后一拍循环里走的快慢'],
    sample: () => ({ points: METR.map(([date, name, v]) => ({ date, name, v })), title: 'AI 有一半把握做完的软件任务', unit: '一块＝专家做约 4 分钟', fit: { days: 128.744, lo: 104.428, hi: 158.012 }, from: 'METR 任务时长 1.1 版，2026 年，CC BY 4.0　超过 16 小时的 1 条未收' }),
    build(S, P, D) {
      const { M, text, num, col, g } = S, f = Math.round(P.fold), stop = s => { throw new Error('翻倍（hop）：' + s); }, raw = (D && D.points) || [];

      // ---------- 数据：画不好的在这里拦下，说清楚怎么改 ----------
      if (raw.length < 2) stop(`points 只有 ${raw.length} 条，至少要两条`);
      raw.forEach((p, i) => { if (typeof p.date === 'number') stop(`第 ${i + 1} 条的 date 没有带引号，电脑会当成减法算。写成 '2023-03-14'，只知道年份的写 '2023'`); if (!Number.isFinite(day(p.date))) stop(`第 ${i + 1} 条的日期读不懂：${p.date}。要写成 '2023-03-14' 这样`); if (!(p.v > 0 && p.v < Infinity)) stop(`第 ${i + 1} 条（${p.name || p.date}）的 v 是 ${p.v}，要大于 0，不然算不出翻了几倍`); });
      const base = raw.reduce((m, p) => Math.min(m, day(p.date)), Infinity), PT = raw.map(p => ({ ...p, d: day(p.date) - base, land: false })).sort((a, b) => a.d - b.d), END = PT[PT.length - 1].d, PX = (AX1 - AX0) / END;
      if (!(END > 0)) stop('所有的记录都在同一天，没有等的日子可画');
      const best = []; for (const p of PT) { const q = best[best.length - 1]; if (!q || q.d < p.d) best.push(p); else if (p.v > q.v) best[best.length - 1] = p; }
      const L = hops(best, f), H = L.slice(1).map((b, i) => ({ a: L[i], b, days: b.d - L[i].d, solid: L[i].real && b.real })), nH = H.length, last = nH - 1;
      if (!nH) stop(`最高的一条只到起点的 ${(Math.max(...best.map(p => p.v)) / best[0].v).toFixed(1)} 倍，还没有到 ${f} 倍。直接写数，或用葵盘（disc）`);
      for (const l of L) if (l.real) l.p.land = true;
      const FIT = D.fit ? D.fit.days * Math.log2(f) : 0; if (D.fit && !(FIT > 0)) stop('fit.days 要大于 0'); if (D.fit && (D.fit.lo == null) !== (D.fit.hi == null)) stop('fit 的 lo 和 hi 要成对给'); const nF = FIT ? Math.floor(END / FIT + 1e-9) : 0;      // 拟合一倍的日子比整条轴还长，就没有整道的弧可画，不出那一拍

      // ---------- 字：太长的先缩，缩到 28 号还放不下就截断 ----------
      const wide = (s, size, fam = 'sans') => { g.font = GW.font(fam, size); return g.measureText(s).width; }, cut = (s, size, max) => { s = String(s || ''); if (wide(s, 28) <= max) return s; while (s && wide(s + '…', 28) > max) s = s.slice(0, -1); return s + '…'; };
      const WORD = f === 2 ? '翻一倍' : `到 ${f} 倍`, TIMES = f === 2 ? '翻倍' : `到 ${f} 倍`, TITLE = cut(D.title, 40, 940), NAME = L.map(l => cut(l.p.name, 40, 740)), WHO = L.map((l, k) => (k ? `头一个到 ${fmt(f ** k)} 倍　` : '起点　') + l.p.date);

      // ---------- 方块 ----------
      // 一格的边长：不超过参数给的，两堆不碰上，不挂太长，不出右边。各堆同一个边长，面积才能比。一排放几块，挑能画得最大的那种，一样大就挑最接近方的
      const top = f ** nH; let cols = f, cell = 0;
      for (let j = 1; j <= nH; j++) { const c = f ** j, W = k => Math.min(f ** k, c); let s = Math.min(P.pit, PILE_H / Math.ceil(top / c)); for (let i = 0; i < nH; i++) s = Math.min(s, H[i].days * PX * 1.84 / (W(i) + W(i + 1)), 2 * (GW.SAFE.right - AX0 - H[i].b.d * PX) / W(i + 1)); const flat = c => Math.abs(c - Math.sqrt(top)); if (s > cell + 1e-6 || (s > cell - 1e-6 && flat(c) < flat(cols))) { cell = s; cols = c; } }
      if (cell < 3) { const m = H.reduce((a, h, i) => h.days < H[a].days ? i : a, 0); stop(`一块画出来不到 3 像素，看不清：一共翻了 ${nH} 次，最后一堆 ${fmt(top)} 块，最近的两次只隔 ${Math.round(H[m].days)} 天。把 fold 调大，或把起点往后挪，或用尺阶（ladder）`); }
      const GAP = Math.max(.8, cell * .17), CAP = Math.min(128, top) / f ** (2 * Math.round(P.merge)); let q = 1; while (top / (q * q) > CAP && q * f <= cols) q *= f; const BIG = q * q;      // 大块＝q×q 个小块，占的地方正好是 q×q 格，所以并了以后面积还是对的
      const pile = L.map(l => { const n = f ** l.k, big = n > CAP && n >= BIG && q > 1, s = big ? q : 1, m = n / (s * s), c = Math.min(m, cols / s); return { n, m, s: s * cell, big, at: i => [(i % c - c / 2) * s * cell, Math.floor(i / c) * s * cell], h: Math.ceil(m / c) * s * cell }; });
      const block = (x, y, s, c) => M.rect(x + GAP / 2, PILE_Y + y + GAP / 2, s - GAP, s - GAP, 1, c);
      const pileAt = (k, x, c) => { const p = pile[k]; for (let i = 0; i < p.m; i++) { const [a, b] = p.at(i); block(x + a, b, p.s, c); } };
      // 一块变 f 块：新的一堆从旧的一堆里分出来，u 是分了几成
      const splitAt = (k, x, u, c) => { const p = pile[k], o = pile[k - 1]; for (let i = 0; i < p.m; i++) { const j = (p.big && !o.big ? i * BIG : i) % o.m, [a0, b0] = o.at(j), [a, b] = p.at(i); block(x + lerp(a0, a, u), lerp(b0, b, u), lerp(o.s, p.s, u), c); } };

      // ---------- 弧：许多小短线。要淡就往底色里调，不用透明，不然接头会露出珠子 ----------
      // V 是镜头：k 一天几像素，x 起点在哪，y 地面多高，r 弧压扁到几成。side：1 往上拱，-1 往下兜（拟合的画在下面，和量出来的不打架）
      const widest = Math.max(...H.map(h => h.days)), V0 = { k: PX, x: AX0, y: AY, r: Math.min(P.rise, UP / (widest * PX / 2), nF ? DOWN / (FIT * PX / 2) : 9) };
      const X = (V, d) => V.x + d * V.k, on = (V, a, b, u, side = 1) => { const r = (b - a) * V.k / 2, th = Math.PI * u; return [X(V, a) + r - r * Math.cos(th), V.y - side * r * V.r * Math.sin(th)]; };
      function arc(V, a, b, u, w, c, dash, side = 1) {
        const len = (b - a) * V.k * Math.PI / 2; if (u <= 0 || len < 1) return;
        if (dash) { const n = Math.max(3, Math.round(len / 13)); for (let i = 0; i < n; i++) { const p = i / n, q = Math.min(u, (i + .5) / n); if (p >= u) break; const A = on(V, a, b, p, side), B = on(V, a, b, q, side); M.line(A[0], A[1], B[0], B[1], w, 1, c); } return; }     // 13 像素一段，画一半空一半
        if (V.r === 1) { const r = (b - a) * V.k / 2, x = X(V, a) + r; if (u < .5) M.ring(x, V.y, r, w, 1, c, .75, .75 + u / 2); else { M.ring(x, V.y, r, w, 1, c, .75, 1.003); if (u > .5) M.ring(x, V.y, r, w, 1, c, -.003, (u - .5) / 2); } return; }     // 正半圆直接用圈来画，最光。左右两半在顶上搭着一点，不露缝
        const n = Math.max(12, Math.ceil(len / 9)), m = Math.ceil(n * u); let A = on(V, a, b, 0); for (let i = 1; i <= m; i++) { const B = on(V, a, b, Math.min(u, i / n)); M.line(A[0], A[1], B[0], B[1], w, 1, c); A = B; }
      }
      const dim = (c, a) => a >= 1 ? c : mix(S.col.bg, c, a), solid = (x, y, r, c) => M.dot(x, y, r, 1, c), hollow = (x, y, r, w, c) => { M.dot(x, y, r, 1, col.bg); M.ring(x, y, r, w, 1, c); };
      const hue = i => i === last ? col.hot : col.fg, foot = k => k === nH ? col.hot : col.fg;            // 朱砂只给最近的那一道弧，和它落脚的那个点

      // ---------- 时间：走多久＝等了多少天 × 一天几毫秒，一个快慢走到底。落了脚才停 ----------
      const PER = P.walk * 1000 / END, leg = i => H[i].days * PER, SPL = P.rest * .75, own = i => i ? 1 : 0, S0 = []; let c0 = OPEN, c1 = 300; for (let i = 0; i < nH; i++) { const c = own(i) ? c1 : c0; S0.push(c); const e = c + leg(i) + P.rest; if (own(i)) c1 = e; else c0 = e; }
      const F0 = 700, F1 = F0 + FIT * PER, FN = F1 + (nF > 1 ? HOLD + (nF - 1) * FIT * PER / FAST : 0), fitAt = t => t < F1 ? clamp((t - F0) / (F1 - F0)) : Math.min(nF, 1 + Math.max(0, t - F1 - HOLD) / ((F1 - F0) / FAST));      // 拟合走到第几道
      const beats = [{ ms: c0 + TAIL, zh: `头一次${TIMES}` }], B = { rest: -1, fit: -1, cmp: -1 };
      if (nH > 1) { B.rest = beats.length; beats.push({ ms: c1 + TAIL, zh: '接着翻' }); }
      if (nF) { B.fit = beats.length; beats.push({ ms: Math.max(FN, F1 + 600) + 500 + TAIL, zh: '拟合：匀着翻' }); }
      if (nH > 1) { B.cmp = beats.length; beats.push({ ms: 5600, zh: '头一次和最近一次', loop: true }); }
      const clock = (i, b, t) => b > own(i) ? 1e9 : b === own(i) ? t - S0[i] : -1;                      // 第 i 跳出发以后过了几毫秒

      // ---------- 前三拍共用的那张图 ----------
      // 轴上的日子：够长写年，不到一年半写月，再短只写两头。隔几格写一个，看放不放得下
      const marks = (() => {
        const a = new Date(base * DAY), out = [], yr = END > 548, unit = yr ? 365.25 : 30.44, st = (yr ? [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000] : [1, 2, 3, 6]).find(s => s * unit * PX >= (yr ? 150 : 220)) || (yr ? 5000 : 12), y0 = a.getUTCFullYear(), put = (s, d) => { if (d >= 0 && d <= END && X(V0, d) + 8 + wide(s, 28, 'mono') <= GW.SAFE.right) out.push([s, d, 8]); };
        if (yr) for (let y = Math.ceil((y0 + .001) / st) * st; ; y += st) { const s = new Date(0); s.setUTCFullYear(y, 0, 1); const d = s / DAY - base; if (d > END) break; put(String(y), d); }
        else for (let m = 1; m < 20; m++) { const s = new Date(Date.UTC(y0, a.getUTCMonth() + m, 1)); if (s.getUTCMonth() % st === 0) put(s.toISOString().slice(0, 7), s / DAY - base); }
        return out.length ? out : [[PT[0].date, 0, -9], [PT[PT.length - 1].date, END, 9 - wide(PT[PT.length - 1].date, 28, 'mono')]];
      })();
      const markText = a => { for (const [s, d, o] of marks) text(s, X(V0, d) + o, YEAR_Y, 28, { f: 'mono', c: S.c.sub, a: typeof a === 'function' ? a(d) : a }); };
      // 天数写在弧底下。弧里装不下，就一齐写到弧顶上，还碰着的再往上抬
      const TAG = H.map((h, i) => i ? fmt(Math.round(h.days)) : `${WORD} ${fmt(Math.round(h.days))} 天`), TW = TAG.map(s => wide(s, 34)), room1 = (h, w) => h.days * PX >= w + 36 && h.days * PX / 2 * V0.r >= 50, inside = H.every((h, i) => !i || room1(h, TW[i])), TAGS = [];
      H.forEach((h, i) => { const under = room1(h, TW[i]) && (inside || !i), x = Math.max(TW[i] / 2 + 96, X(V0, (h.a.d + h.b.d) / 2)); let y = under ? AY - 16 : AY - h.days * PX / 2 * V0.r - 14; const hit = o => Math.abs(o.x - x) < (o.w + TW[i]) / 2 + 10 && Math.abs(o.y - y) < 36; for (let n = 0; n < 12 && !under && TAGS.some(hit); n++) y = Math.min(...TAGS.filter(hit).map(o => o.y)) - 36; TAGS.push({ x, y, w: TW[i], under }); });
      const tagText = (i, a) => text(TAG[i], TAGS[i].x, TAGS[i].y, 34, { al: 'mid', c: i === last ? S.c.hot : S.c.fg, a, halo: TAGS[i].under ? 0 : 7 }), seen = (i, z) => i === last ? 1 : .4 + .6 * z;
      const pileText = (k, a) => text(fmt(pile[k].n), X(V0, L[k].d), PILE_Y + pile[k].h + 34, 28, { al: 'mid', a });
      function scene(b, t, z, pz) {                                                                    // z：弧退到几成，pz：方块和年份退到几成（1 是全亮）
        const T = b ? 1e9 : t, ax = ease(seg(T, 100, 1100)); let now = 0, dotAt = [X(V0, 0), AY], dc = col.fg, trip = 1, here = 0;
        M.line(AX0, AY, lerp(AX0, AX1, ax), AY, 2, ax > 0 ? 1 : 0, col.line);
        const shown = d => smooth(d / END * 1000 + 100, d / END * 1000 + 500, T) * pz; for (const [, d] of marks) M.line(X(V0, d), AY, X(V0, d), AY + 12, 1.5, shown(d), col.line); markText(shown);
        for (let i = 0; i < nH; i++) { const q = clock(i, b, t); if (q < 0) break; const u = run(q / leg(i), .2); here = lerp(H[i].a.d, H[i].b.d, clamp(q / leg(i))); if (u >= 1) now = i + 1; trip = u; dotAt = on(V0, H[i].a.d, H[i].b.d, u); dc = hue(i); }
        if (now === nH) here = b > own(last) ? END : lerp(here, END, seg(clock(last, b, t) - leg(last), 0, P.rest));
        for (const p of PT) { if (p.d > here) break; if (!p.land) solid(X(V0, p.d), AY, R1, col.mute); }              // 量过、但没有头一个翻倍的
        const g1 = smooth(900, 1400, T), ink = dim(col.fg, pz);
        // 方块：每一堆留在原地。跟着点搬走的那一堆是浅灰，垫在下面，落了脚才变黑、分开
        if (trip < 1) pileAt(now, dotAt[0], col.line);
        if (pz > .01) for (let k = 0; k <= now; k++) { const q = k ? clock(k - 1, b, t) - leg(k - 1) : 1e9, x = Math.round(X(V0, L[k].d)); if (k && q < SPL) splitAt(k, x, ease(q / SPL), mix(col.line, col.fg, smooth(0, .4, q / SPL))); else if (g1 > 0) pileAt(k, x, k ? ink : dim(col.fg, pz * g1)); pileText(k, pz * (k ? smooth(SPL * .5, SPL, q) : g1)); }
        // 弧和弧底下的天数
        const N = trip < 1 ? now + 1 : now; for (let i = 0; i < N; i++) { arc(V0, H[i].a.d, H[i].b.d, i === now ? trip : 1, P.w, i === last ? col.hot : dim(col.fg, z), !H[i].solid); tagText(i, seen(i, z) * smooth(0, 300, clock(i, b, t) - leg(i))); }
        for (let k = 0; k <= now; k++) L[k].real ? solid(X(V0, L[k].d), AY, R0 * (k ? 1 : g1), foot(k)) : hollow(X(V0, L[k].d), AY, R0 - 2, 2, col.fg);
        if (trip < 1) solid(dotAt[0], dotAt[1], R0, dc);
        return { now, g: g1 };
      }
      const UNIT = cut((D.unit || '') + (q > 1 ? `　大块＝${fmt(BIG)} 块` : '') + (H.some(h => !h.solid) ? '　虚线＝推算' : ''), 34, 940), LEGEND = `实点＝量过　空圈、虚线＝拟合${H.some(h => !h.solid) ? '、推算' : ''}`;
      const title = a => { text(TITLE, 96, 110, 40, { a, max: 940 }); S.source(D.from, a); }, line2 = (s, a) => text(s, 96, 162, 34, { c: S.c.sub, a, max: 940 });
      // 右上角：这一脚踩的是谁、哪一天、凭什么算它。旧的先淡掉，新的再出来，不叠
      const who = (k, a) => { if (!L[k].real) return; text(NAME[k], 1824, 110, 40, { al: 'right', a, max: 740 }); text(WHO[k], 1824, 162, 34, { al: 'right', c: S.c.sub, a, max: 740 }); };
      const FIT_Y = clamp(AY + FIT * PX / 2 * V0.r + 126, 900, 946), LO = D.fit && D.fit.lo ? `区间 ${fmt(Math.round(D.fit.lo * Math.log2(f)))}—${fmt(Math.round(D.fit.hi * Math.log2(f)))} 天` : '';      // 「拟合 多少天」这一行：在下兜的弧下面，在出处上面
      const fitText = a => { const w = num(fmt(Math.round(FIT)), '天', AX0, FIT_Y, 120, { a, pre: '拟合' }); text(LO, AX0 + w + 48, FIT_Y, 34, { c: S.c.sub, a }); };

      // ---------- 最后一拍：左脚对齐，放大到同一把尺子 ----------
      const A = H[0], Z = H[last], far = Math.max(A.days, Z.days), K1 = 2 * Math.min(CMP.r, CMP.h / P.rise) / far, V1 = { k: K1, x: 960 - far * K1 / 2, y: CMP.y, r: P.rise };
      const cam = u => { const k = Math.exp(lerp(Math.log(V0.k), Math.log(V1.k), u)), s = Math.abs(V1.k - V0.k) < 1e-6 ? u : (k - V0.k) / (V1.k - V0.k); return { k, x: lerp(V0.x, V1.x, s), y: lerp(V0.y, V1.y, s), r: u >= 1 ? V1.r : lerp(V0.r, V1.r, u) }; };
      const firstW = `头一次${TIMES}`, lastW = `最近一次${TIMES}`, on1 = h => h.b.real ? '　' + h.b.p.date : '';
      // 头一次那个大数写在大弧正中。里面的小弧够得着它，或者弧太扁、越翻越慢，就写到地面下的右边
      const NW = Math.max(num(fmt(Math.round(A.days)), '天', 0, 0, 200, { a: 0 }), wide(firstW + on1(A), 34)) / 2 + 24, NY = 210, NH = 160, wi = Math.max(nF ? FIT : 0, Z.days) * K1, ra = A.days * K1 / 2, room = A.days === far && ra > NW && wi < ra - NW && P.rise * Math.sqrt(ra * ra - NW * NW) >= NY + NH - 16;
      const SZ = [A, Z].reduce((n, h) => n + num(fmt(Math.round(h.days)), '天', 0, 0, 120, { a: 0 }) + 56, wide(firstW + lastW, 34)) > far * K1 && !room ? 96 : 120;      // 天数到五位的时候，左右两组挤不下，缩一档
      const LOOP = 30000, WALK = 24000;                                                                // 一圈 30 秒：24 秒走完，其余停一停、淡掉、回到起点

      // 第 b 拍第 t 毫秒，照上一拍已经走完来画
      function pic(b, t) {
        const bye = 1 - smooth(0, 300, t);                                                             // 上一拍的字，这一拍不要的，从这里淡掉
        if (b === 0 || b === B.rest) {
          const { now, g } = scene(b, t, 1, 1), q = now ? clock(now - 1, b, t) - leg(now - 1) : 1e9, a = b ? 1 : smooth(200, 900, t); title(a); line2(UNIT, a);
          if (now && q < 160) who(now - 1, 1 - q / 160); else who(now, now ? smooth(160, 460, q) : g);
        } else if (b === B.fit) {
          // 上面是量出来的，下面是拟合的。同一条轴
          const e = ease(seg(t, 0, 700)), n = fitAt(t); scene(b, t, lerp(1, SEEN, e), 1 - e); title(1); line2(UNIT, bye); who(nH, bye); line2(LEGEND, smooth(400, 1000, t));
          for (let i = 0; i < n; i++) arc(V0, i * FIT, (i + 1) * FIT, clamp(n - i), P.w, col.fg, true, -1);
          for (let i = 1; i <= n; i++) hollow(X(V0, i * FIT), AY, R0 - 2, 2, col.fg); if (n > 0 && n < nF) { const p = on(V0, Math.floor(n) * FIT, (Math.floor(n) + 1) * FIT, n % 1, -1); hollow(p[0], p[1], R0 - 2, 2, col.fg); }
          fitText(smooth(F1, F1 + 600, t));
        } else {
          const u = run(seg(t, 200, 2600), .35), V = cam(u), s = ease(seg(t, 200, 2600)), gone = 1 - smooth(0, 700, t), ms = beats[b].ms; title(1);
          if (bye > 0) { for (let i = 0; i < nH; i++) tagText(i, seen(i, nF ? SEEN : 1) * bye); if (nF) { line2(LEGEND, bye); fitText(bye); } else { line2(UNIT, bye); who(nH, bye); markText(bye); for (let k = 0; k <= nH; k++) pileText(k, bye); } }
          const sh = Z.a.d * (1 - s), x0 = X(V, 0), xe = X(V, lerp(END, far, s)); M.line(lerp(AX0, x0, s), V.y, xe, V.y, 2, 1, col.line); if (gone > 0) ghost(V, gone, 0);
          if (nF) arc(V, 0, FIT, 1, P.w * lerp(1, .8, s), mix(col.fg, col.mute, s), true, -Math.cos(Math.PI * s)); arc(V, 0, A.days, 1, P.w, dim(col.fg, lerp(nF ? SEEN : 1, 1, s)), !A.solid);      // 拟合那一道翻到上面来，三道弧左脚对齐
          // 循环：两边同一天出发，同一个快慢过日子。大的走完一道，小的走了好几道
          const lt = Math.max(0, t - ms) % LOOP, dn = run(clamp(lt / WALK), .12) * far, out = 1 - smooth(LOOP - 2000, LOOP - 600, lt), W = Z.days; if (lt > 0) for (let i = 1; i * W < dn; i++) arc(V, i * W, (i + 1) * W, clamp(dn / W - i), P.w * .6, dim(col.hot, .45 * out), false);
          arc(V, sh, sh + Z.days, 1, P.w * lerp(1, 1.5, s), col.hot, !Z.solid);
          if (gone > 0) ghost(V, gone, 1); solid(x0, V.y, R0, col.fg); A.b.real ? solid(X(V, A.days), V.y, R0, col.fg) : hollow(X(V, A.days), V.y, R0 - 2, 2, col.fg); if (nF) hollow(X(V, FIT), V.y, R0 - 2, 2, mix(col.fg, col.mute, s)); if (s < 1) M.dot(X(V, sh), V.y, R0, 1 - s, col.fg); solid(X(V, sh + Z.days), V.y, R0, col.hot);
          if (lt > 0) { const a = Math.min(smooth(0, 700, lt), out), p = on(V, 0, A.days, clamp(dn / A.days)), j = Math.floor(dn / W), r = on(V, j * W, (j + 1) * W, dn / W - j); M.dot(p[0], p[1], R0 * 1.2, a, col.fg); M.dot(r[0], r[1], R0 * 1.2, a, col.hot); }
          const a0 = smooth(3600, 4200, t), a1 = smooth(4300, 4900, t), mid = V1.x + A.days * V1.k / 2;
          if (room) { num(fmt(Math.round(A.days)), '天', mid, CMP.y - NY, 200, { al: 'mid', a: a0 }); text(firstW + on1(A), mid, CMP.y - NY + 80, 34, { al: 'mid', c: S.c.sub, a: a0 }); }
          else { const xr = V1.x + far * K1, wa = num(fmt(Math.round(A.days)), '天', xr, CMP.y + 140, SZ, { al: 'right', a: a0 }); text(firstW, xr - wa - 28, CMP.y + 140, 34, { al: 'right', c: S.c.sub, a: a0 }); }
          const wz = num(fmt(Math.round(Z.days)), '天', V1.x, CMP.y + 140, SZ, { a: a1, c: S.c.hot }); text(lastW + (room ? on1(Z) : ''), V1.x + wz + 28, CMP.y + 140, 34, { c: S.c.sub, a: a1 }); if (nF) { const wf = FIT * K1, low = FIT < Z.days && wf > 230; text(`拟合 ${fmt(Math.round(FIT))} 天`, X(V1, FIT / 2) - (low ? 0 : 10), low ? CMP.y - 24 : CMP.y - wf / 2 * P.rise - 18, 34, { al: low ? 'mid' : 'left', c: S.c.sub, a: a1 }); }      // 拟合那道在朱砂外面，字写在它顶上。在朱砂里面，就写在它肚子里，不压朱砂
        }
      }
      // 半路按下一拍：先用不到半秒把上一拍没走完的赶完，再把耽误的时间在第一次落脚以前补回来，所以声音还对得上
      const LEAD = b => b === B.fit ? 0 : b === B.cmp ? 200 : 300, FIRST = b => b === B.fit ? F1 : b === B.cmp ? 2600 : S0[1] + leg(1);      // 这一拍开头静着多久。头一样东西落地在什么时候

      return {
        beats, hops: H, lands: L,
        frame(b, t, from) {
          const ms = b ? beats[b - 1].ms : 0;
          if (b && from != null && from < ms) { const J = FIRST(b), C = Math.min(CATCH, J * .6); if (t < C) return pic(b - 1, lerp(from, ms, ease(t / C))); if (t < J) t = lerp(LEAD(b), J, (t - C) / (J - C)); }
          pic(b, t);
        },
        cues: b => b === 0 ? [[1200, 'dot', { p: 5, v: .35 }], [S0[0] + leg(0), nH > 1 ? 'pluck' : 'bell', { p: 5, v: .45 }]] : b === B.rest ? H.slice(1).map((h, i) => [S0[i + 1] + leg(i + 1), i + 1 === last ? 'bell' : 'pluck', { p: 6 + i, v: .42 }]) : b === B.fit ? Array.from({ length: Math.min(nF, 12) }, (_, i) => [i ? F1 + HOLD + i * (F1 - F0) / FAST : F1, 'tick', { v: .3 }]) : [[2600, 'wood', { p: 6, v: .35 }]],
      };
      // 上一拍那张图里、最后一拍用不着的东西：跟着镜头走，一边淡掉。dots 是 0 画弧和方块（垫在下面），是 1 画点和圈
      function ghost(V, a, dots) {
        if (!dots) {
          if (!nF) { for (let k = 0; k <= nH; k++) pileAt(k, V === V0 ? X(V, L[k].d) : X(V, L[k].d) - X(V0, L[k].d) + Math.round(X(V0, L[k].d)), dim(col.fg, a)); for (const [, d] of marks) M.line(X(V, d), V.y, X(V, d), V.y + 12, 1.5, a, col.line); }      // 有拟合那一拍的话，方块和年份在那里已经收走了
          for (let i = 1; i < last; i++) arc(V, H[i].a.d, H[i].b.d, 1, P.w, dim(col.fg, (nF ? SEEN : 1) * a), !H[i].solid); for (let i = 1; i < nF; i++) arc(V, i * FIT, (i + 1) * FIT, 1, P.w, dim(col.fg, a), true, -1);
        } else {
          const ring = d => { M.dot(X(V, d), V.y, R0 - 2, a, col.bg); M.ring(X(V, d), V.y, R0 - 2, 2, a, col.fg); };
          for (const p of PT) if (!p.land) M.dot(X(V, p.d), V.y, R1, a, col.mute); for (let k = 2; k < last; k++) L[k].real ? M.dot(X(V, L[k].d), V.y, R0, a, col.fg) : ring(L[k].d); for (let i = 2; i <= nF; i++) ring(i * FIT);
        }
      }
    },
  });
})();
