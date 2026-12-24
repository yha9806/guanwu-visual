/* 葵盘　两个量差多少倍，用地方的大小说话。
   一个点＝ per 个。点按葵花的排法坐成一盘，所以点数和面积成正比，不用量也看得出谁大。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, out, mid, disc, fmt } = GW;
  GW.field('disc', {
    zh: '葵盘', en: 'Sunflower discs', face: 'black',
    says: '两三个量差几倍：一个点代表同样多，盘的大小就是量的大小',
    mark: '一个点代表同样多个，几个写在画面上', data: '{ items: [{ name, v, unit }], from }　两到三项，小的在前。一个点代表几个，用参数 per',
    nums: ['items.*.v'],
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
      const { M, text, num, col } = S, stop = s => { throw new Error('葵盘（disc）：' + s); }, IT = (D && D.items) || [], per = P.per;
      if (!IT.length) stop("没有 items。写两到三项，例如 { name: '今年', v: 5400, unit: '份' }"); if (!(per > 0)) stop('per 是一个点代表几个，要写成大于 0 的数');
      IT.forEach((d, j) => { const who = `第 ${j + 1} 项${d && d.name ? `「${d.name}」` : ''}`; if (!d || !(+d.v > 0)) stop(`${who}的 v 要写成大于 0 的数，不带引号、逗号和单位，例如 5400`); });
      // 一个点代表几个，写多少合适：最小的那一盘要有十几个点才看得出形，几盘加起来不过四万个点
      const V = IT.map(d => +d.v), lo = Math.min(...V), sum = V.reduce((a, b) => a + b, 0), fit = Math.min(lo, Math.max(V.every(Number.isInteger) ? 1 : 0, GW.nice(lo / 12), GW.nice(sum / 4e4, true))), least = IT[V.indexOf(lo)]; if (sum / lo > 4e4) stop(`最大的是最小的 ${fmt(Math.max(...V) / lo)} 倍，差得太远，葵盘画不下。换尺阶（ladder）`);
      if (lo < per) stop(`第 ${V.indexOf(lo) + 1} 项${least.name ? `「${least.name}」` : ''}是 ${GW.asis(lo)}，一个点代表 ${GW.asis(per)} 个，连一个点都不到。在 params 里写 per: ${fit}`);
      const GROUND = 730, n = D.items.length, L = D.items.map(d => Math.max(1, Math.round(d.v / per))), big = Math.max(...L), C = Math.min(P.gap, 300 / Math.sqrt(big), (S.W - 330 - 90 * n) / 2 / L.reduce((a, k) => a + Math.sqrt(k), 0)), DR = P.r * C / P.gap, R = L.map(k => C * Math.sqrt(k));          // 最大的一盘直径不过 600，几盘加起来不过一屏宽：点多了就一起收密，各盘仍是同一个间距
      const all = L.reduce((x, y) => x + y, 0); if (all > 4e4) stop(`一共要画 ${fmt(all)} 个点，太多了，会卡住。在 params 里写 per: ${fit}`);
      // 盘排在同一条看不见的地上。左右位置照盘的大小让开。盘小字宽，字会碰到一起的，改成照字的宽度让开。还放不下，上千的数先不写小数，再不行，数和单位一起缩小一点
      let tail = V.map(v => GW.tail(v)), type = [96, 40], wide, cx; const say = (j, up = 1) => tail[j] ? fmt(V[j] * up, tail[j]) : fmt(Math.round(V[j] * up));          // tail 每个数写几位小数。type 数和单位各多大。wide 每一盘下面的字一半有多宽
      const row = (w, least) => { const free = Math.max(least, (S.W - 240 - w.reduce((a, b) => a + b, 0)) / (n + 1)); let x = 120 + free; return w.map(q => { const c = x + q / 2; x += q + free; return c; }); };
      const clash = x => x.some((c, j) => c - wide[j] < 60 || c + wide[j] > S.W - 60 || (j && c - wide[j] < x[j - 1] + wide[j - 1] + 40));
      const fits = () => { wide = D.items.map((d, j) => Math.max(S.width(d.name || '', 40), S.width(say(j), type[0], { f: 'serif', w: 300 }) + (d.unit ? 14 + S.width(d.unit, type[1]) : 0)) / 2); cx = row(R.map(r => 2 * r), 90); if (clash(cx)) cx = row(R.map((r, j) => 2 * Math.max(r, wide[j])), 40); return !clash(cx); };
      if (!fits()) { tail = tail.map((k, j) => V[j] < 1000 ? k : 0); if (![[96, 40], [84, 36], [72, 32], [64, 28]].some(z => { type = z; return fits(); })) stop(`一行放不下这 ${n} 盘和下面的字。少放一项，或者把名字、单位、小数写短`); }
      const heap = L.map((k, j) => {
        const cy = GROUND - R[j] - DR, d = Math.max(420, P.spread * Math.sqrt(k / big)), pts = [];
        for (let i = 0; i < k; i++) { const [a, b] = disc(i, C), y = cy + b; pts.push({ x: cx[j] + a, y, o: y - 70 * GW.hash(i + 7 * j), fall: Math.sqrt(2 * (y + 40) / P.g) * 1000 }); }
        pts.sort((a, b) => b.o - a.o).forEach((p, i) => { p.at = 620 + d * mid((i + .5) / k); }); return { pts, d };          // 底下的先落，上面的后落。开头稀、当中密、末尾稀
      });
      const one = (h, t, c, a) => { for (const p of h.pts) { const q = t - p.at + p.fall; if (q <= 0) continue; if (q < p.fall) { const f = s => -40 + .5 * P.g * s * s / 1e6, y = f(q); M.line(p.x, f(Math.max(0, q - 34)), p.x, y, 1, 0, c, DR * 1.6, .6 * a); M.dot(p.x, y, DR, a, c); } else M.dot(p.x, p.y, DR * (1 + .45 * Math.exp((p.fall - q) / 90)), a, c); } };
      const word = (j, a, t) => { const d = D.items[j], y = GROUND + 78; text(d.name, cx[j], y - 8, 40, { al: 'mid', a }); num(say(j, clamp(t)), d.unit, cx[j], y + 48 + type[0] / 2, type[0], { al: 'mid', a, unitSize: type[1] }); };
      const beats = D.items.map((d, j) => ({ ms: 620 + heap[j].d + 1500, zh: `${d.name} ${say(j)} ${d.unit || ''}`.trim() }));
      return {
        beats,
        frame(b, t, from) {
          const clock = j => j === b ? t : j === b - 1 ? from + t * 1.5 : 1e9;                          // 上一盘没落完就按下一拍：它接着落，快一半
          for (let j = 0; j <= b; j++) { const T = clock(j); one(heap[j], T, j === 0 ? col.hot : col.fg, j === 0 ? 1 : .9); const e = 620 + heap[j].d; word(j, smooth(e - 300, e + 400, T), ease(seg(T, 620, e + 200))); }
          text(`一个点＝${GW.asis(per)} ${D.items[0].unit || '个'}`, 96, 110, 34, { c: S.c.sub, a: smooth(200, 900, clock(0)) }); S.source(D.from, smooth(200, 900, clock(0)));
        },
        cues: b => [[620, 'rain', { d: heap[b].d / 1000, n: L[b], p0: 7 + 2 * b, p1: 12 + b, v: .35 + .2 * b, pan: b ? .4 : -.4 }], [620 + heap[b].d, 'thud', { v: .3 + .25 * b }]],
      };
    },
  });
})();
