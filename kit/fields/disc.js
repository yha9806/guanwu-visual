/* 葵盘　两个量差多少倍，用地方的大小说话。
   一个点＝ per 个。点按葵花的排法坐成一盘，所以点数和面积成正比，不用量也看得出谁大。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, out, mid, disc, fmt } = GW;
  GW.field('disc', {
    zh: '葵盘', en: 'Sunflower discs', face: 'black',
    says: '两三个量差几倍：一个点代表同样多，盘的大小就是量的大小',
    mark: '一个点代表同样多个，几个写在画面上', data: '{ items: [{ name, v, unit }], from }　两到三项，小的在前。一个点代表几个，用参数 per',
    params: {
      per: { v: 100, min: 10, max: 1000, step: 10, zh: '一个点代表几个', u: '个', kind: 'data' },
      gap: { v: 11, min: 7, max: 16, step: .5, zh: '点和点隔多开', u: '像素', kind: 'look' },
      r: { v: 5.2, min: 2, max: 7, step: .2, zh: '点多大', u: '像素', kind: 'look' },
      g: { v: 5200, min: 2000, max: 9000, step: 200, zh: '往下掉得多快（数大就快）', u: '', kind: 'time' },
      spread: { v: 1700, min: 500, max: 3500, step: 100, zh: '最大的那一盘多久落完', u: '毫秒', kind: 'time' },
    },
    notData: ['点落下的先后和错开（只为看得清）', '点在盘里坐哪一格'],
    sample: () => ({ items: [{ name: '人问一次，平均约', v: 3500, unit: '个 token' }, { name: '智能体问一次，平均', v: 86200, unit: '个 token' }], from: 'OpenRouter，State of AI，2026 年 10 月' }),
    build(S, P, D) {
      const { M, text, num, col } = S, GROUND = 730, n = D.items.length, per = P.per, L = D.items.map(d => Math.max(1, Math.round(d.v / per))), big = Math.max(...L), C = Math.min(P.gap, 300 / Math.sqrt(big)), DR = P.r * C / P.gap, R = L.map(k => C * Math.sqrt(k));          // 最大的一盘直径不过 600：点多了就一起收密，各盘仍是同一个间距
      // 盘排在同一条看不见的地上。左右位置照盘的大小让开
      const tot = R.reduce((a, b) => a + 2 * b, 0), free = Math.max(90, (S.W - 240 - tot) / (n + 1)); let x = 120 + free; const cx = R.map(r => { const c = x + r; x += 2 * r + free; return c; });
      const heap = L.map((k, j) => {
        const cy = GROUND - R[j] - DR, d = Math.max(420, P.spread * Math.sqrt(k / big)), pts = [];
        for (let i = 0; i < k; i++) { const [a, b] = disc(i, C), y = cy + b; pts.push({ x: cx[j] + a, y, o: y - 70 * GW.hash(i + 7 * j), fall: Math.sqrt(2 * (y + 40) / P.g) * 1000 }); }
        pts.sort((a, b) => b.o - a.o).forEach((p, i) => { p.at = 620 + d * mid((i + .5) / k); }); return { pts, d };          // 底下的先落，上面的后落。开头稀、当中密、末尾稀
      });
      const one = (h, t, c, a) => { for (const p of h.pts) { const q = t - p.at + p.fall; if (q <= 0) continue; if (q < p.fall) { const f = s => -40 + .5 * P.g * s * s / 1e6, y = f(q); M.line(p.x, f(Math.max(0, q - 34)), p.x, y, 1, 0, c, DR * 1.6, .6 * a); M.dot(p.x, y, DR, a, c); } else M.dot(p.x, p.y, DR * (1 + .45 * Math.exp((p.fall - q) / 90)), a, c); } };
      const word = (j, a, t) => { const d = D.items[j], y = GROUND + 78; text(d.name, cx[j], y - 8, 40, { al: 'mid', a }); const up = clamp(t); num(fmt(Math.round(d.v * up)), d.unit, cx[j], y + 96, 96, { al: 'mid', a }); };
      const beats = D.items.map((d, j) => ({ ms: 620 + heap[j].d + 1500, zh: `${d.name} ${fmt(d.v)} ${d.unit || ''}`.trim() }));
      return {
        beats,
        frame(b, t, from) {
          const clock = j => j === b ? t : j === b - 1 ? from + t * 1.5 : 1e9;                          // 上一盘没落完就按下一拍：它接着落，快一半
          for (let j = 0; j <= b; j++) { const T = clock(j); one(heap[j], T, j === 0 ? col.hot : col.fg, j === 0 ? 1 : .9); const e = 620 + heap[j].d; word(j, smooth(e - 300, e + 400, T), ease(seg(T, 620, e + 200))); }
          text(`一个点＝${fmt(per)} ${D.items[0].unit || '个'}`, 96, 110, 34, { c: S.c.sub, a: smooth(200, 900, clock(0)) }); S.source(D.from, smooth(200, 900, clock(0)));
        },
        cues: b => [[620, 'rain', { d: heap[b].d / 1000, n: L[b], p0: 7 + 2 * b, p1: 12 + b, v: .35 + .2 * b, pan: b ? .4 : -.4 }], [620 + heap[b].d, 'thud', { v: .3 + .25 * b }]],
      };
    },
  });
})();
