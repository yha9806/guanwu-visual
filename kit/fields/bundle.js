/* 线束　很多条路从左走到右，挑一个终点，看哪几条通到它。
   一根线＝一条记录走过的整条路。每根占同样高的一格，所以一处有多高就是有几条经过，粗细不另外设。
   每根线从头到尾是一条顺的曲线，拆成许多短线画。画到哪、往回画到哪、亮点走到哪，都用「离起点多长」这一个数。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, few, fmt, run } = GW;

  // ---------- 版面 ----------
  const EDGE = [280, 1626], NAME = 26, WIDE = 400;                 // 第一层、最后一层在哪（名字长就往里让）。名字离布多远、最宽多少
  const Y0 = 72, Y1 = 826;                      // 整匹布的上下边：底下留给层名和大数
  const Y_LAYER = 878, Y_NUM = 1004;            // 层名、大数的基线
  // ---------- 粗细 ----------
  const PITCH = 4;                              // 线和线最多隔多开（像素）：线少的时候不至于摊成一片栅栏
  const THREAD = .78, THICK = 1.6;              // 一根线占自己那一格的几成（留一条缝，近看才数得出一根一根），最粗几像素（再粗就成了管子）
  const ONE_W = 3.4, HOT_W = 1.7;               // 开头那一条、后来挑出来的那些，各多粗（像素）
  const LONE = .6;                              // 单根最浓到几成：线少的时候也压不过朱砂
  const MOST = 200000;                          // 最多拆成几段短线：再多一帧就算不完，也看不清一根一根
  const TONES = [1, .55, .8, .4], tone = r => TONES[(r[0] + r[r.length - 1]) % 4];      // 起点、终点都一样的线同一种灰，别的换一种：挨在一起也分得出一股一股
  // ---------- 时间（毫秒） ----------
  const PEN = [700, 4300];                      // 第一拍：笔从几时走到几时。一层约 0.7 秒，眼睛跟得上
  const PACE = .56, LAST = 1.5;                 // 每织一层的时间是前一层的几成。最后一层放慢几倍收住
  const REST = 1400;                            // 每一拍最后停多久
  const DIM = [200, 1500], BACK = [2700, 6300]; // 第三拍：别的退下去。静一会儿。再从终点往回找
  const GHOST = .45;                             // 退成底以后还剩几成
  const CALM = .62;                             // 循环时布暗到几成，好看清亮点在走
  // ---------- 亮点 ----------
  const SPARKS = 150, TAIL = 46;                // 一共几点、尾巴多长（像素）

  // 示例数据：每一站都连着下一站的几处，近的走得多、远的走得少，有几处特别热闹
  function sample(P, GW, rng) {
    const K = P.layers, m = P.nodes, step = [], pick = w => { let s = rng() * w.reduce((a, b) => a + b, 0); for (let k = 0; k < w.length; k++) if ((s -= w[k]) <= 0) return k; return w.length - 1; };
    const hot = () => Array.from({ length: m }, () => Math.exp(.8 * GW.gauss(rng)));
    const first = hot();
    for (let c = 1; c < K; c++) { const h = hot(); step.push(Array.from({ length: m }, (_, j) => { const w = new Array(m).fill(0), go = (k, v) => { w[clamp(Math.round(k), 0, m - 1)] += v; }; go(j, .3); go(j + GW.gauss(rng) * m * .1, 1); go(j + GW.gauss(rng) * m * .16, .6); go(rng() * (m - 1), .28); return w.map((v, k) => v * h[k]); })); }
    const routes = Array.from({ length: P.n }, () => { const r = [pick(first)]; for (const s of step) r.push(pick(s[r[r.length - 1]])); return r; });
    return { routes, nodes: m, unit: '条路', from: '示例数据' };
  }

  GW.field('bundle', {
    zh: '线束', en: 'Edge bundle', face: 'black',
    says: '很多条路一层一层走过去。挑一个终点，看得见是哪几条通到它',
    mark: '一根线＝一条记录从头走到尾的路',
    data: '{ routes: [[第一层在第几处, 第二层在第几处, …], …], nodes 每层几处, layers: [层名], starts: [起点名], ends: [终点名], one 先画哪一条, per 一根线＝几条, unit, from }　几百到一千条',
    nums: ['routes.*.*', 'nodes', 'one', 'per'],
    params: {
      n: { v: 720, min: 120, max: 1000, step: 40, zh: '一共几条路', u: '条', kind: 'data' },
      layers: { v: 6, min: 3, max: 8, step: 1, zh: '走几层', u: '层', kind: 'data' },
      nodes: { v: 24, min: 6, max: 32, step: 1, zh: '一层有几处', u: '处', kind: 'data' },
      pick: { v: 12, min: 1, max: 24, step: 1, zh: '挑哪一个终点', u: '号', kind: 'data' },
      fill: { v: .62, min: .3, max: .9, step: .02, zh: '线占多宽，剩下是缝（0—1）', u: '', kind: 'look' },
      bend: { v: .5, min: .2, max: .8, step: .05, zh: '弯得多急', u: '', kind: 'look' },
      ink: { v: .94, min: .6, max: .99, step: .01, zh: '叠得最厚的地方多亮', u: '', kind: 'look' },
      weave: { v: 9000, min: 5000, max: 13000, step: 500, zh: '整匹多久织完', u: '毫秒', kind: 'time' },
      trip: { v: 24, min: 24, max: 60, step: 2, zh: '亮点一圈多久', u: '秒', kind: 'time' },
    },
    notData: ['线怎么弯', '同一层里谁先织', '灰的深浅（只为分得开一股一股）', '挑出来的那几条画得比别的粗', '亮点（只指方向：从左往右）', '每一处上下的先后（按编号排）'],
    sample,
    build(S, P, D) {
      const { M, text, num, col } = S, R = D.routes, no = s => { throw new Error('线束（bundle）：' + s); };
      if (!Array.isArray(R) || !R.length) no('routes 是空的，至少要有一条路');
      const n = R.length, K = R[0].length, G = K - 1, per = D.per || 1; let top = 0;
      if (K < 2) no('一条路至少走两层');
      R.forEach((r, i) => { if (r.length !== K) no(`每条路走的层数要一样多：第 1 条走 ${K} 层，第 ${i + 1} 条走 ${r.length} 层`); for (const v of r) { if (!(v >= 0) || v % 1) no(`第 ${i + 1} 条里有「${v}」：每一层落在第几处，要写从 0 数起的整数`); if (v > top) top = v; } });
      const m = Math.max(D.nodes || 0, top + 1);
      if (D.one != null && !R[D.one]) no(`one 写的是第 ${D.one} 条，一共只有 ${n} 条（从 0 数起）`);
      if (D.layers && D.layers.length !== K) no(`层名给了 ${D.layers.length} 个，路走 ${K} 层`);
      const many = q => { if (q > MOST) no(`${fmt(n)} 条路走 ${K} 层，画不下。先把每几条合成一根，再用 per 写明一根线＝几条`); }; many(n * G * 10);
      const HT = Y1 - Y0;
      // ---------- 每一条在每一层的高低 ----------
      const pitch = Math.min(PITCH, P.fill * HT / n), hole = (HT - pitch * n) / m, W = Math.min(pitch * THREAD, THICK);            // 一处有多高＝有几条经过。处和处之间的缝一样宽
      const Y = new Float32Array(n * K);
      for (let c = 0; c < K; c++) {
        const near = r => c === 0 ? r[1] : c === G ? r[c - 1] : r[c - 1] + r[c + 1];                               // 同一处里：来处、去处偏上的排上面，少打几个叉
        const ord = R.map((_, i) => i).sort((a, b) => R[a][c] - R[b][c] || near(R[a]) - near(R[b]) || (c ? R[a][c - 1] - R[b][c - 1] : 0) || a - b);
        ord.forEach((i, k) => { Y[i * K + c] = Y0 + hole * (R[i][c] + .5) + pitch * (k + .5); });
      }
      // ---------- 挑哪个终点、先画哪一条 ----------
      const count = new Array(m).fill(0); R.forEach(r => count[r[G]]++);
      let end = clamp(D.one != null ? R[D.one][G] : Math.round(P.pick) - 1, 0, m - 1); for (let d = 0; !count[end] && d < m; d++) end = count[end - d] ? end - d : count[end + d] ? end + d : end;            // 那个终点一条都没有，就换最近的
      const roam = i => { let s = Math.abs(Y[i * K] - Y[i * K + G]) * .5; for (let g = 0; g < G; g++) s += Math.min(170, Math.abs(Y[i * K + g + 1] - Y[i * K + g])); return s; };
      const mine = R.map((_, i) => i).filter(i => R[i][G] === end), one = D.one != null ? D.one : mine.reduce((a, b) => roam(b) > roam(a) ? b : a);            // 先画的那一条：层层都换地方的，一眼看出它在走
      const layer = c => D.layers ? D.layers[c] : `第 ${c + 1} 层`, startName = D.starts && D.starts[R[one][0]] || `起点 ${R[one][0] + 1}`, endName = D.ends && D.ends[end] || `终点 ${end + 1}`, mid = mine.reduce((s, i) => s + Y[i * K + G], 0) / mine.length;            // mid：红的那一束收拢在哪，名字最后停在它旁边
      // ---------- 左右：名字多长，布就往里让多少 ----------
      const wide = (s, f, z) => { S.g.font = GW.font(f, z); return S.g.measureText(s).width; }, size = [startName, endName].some(s => wide(s, 'serif', 48) > WIDE) ? 34 : 48, w0 = wide(startName, 'serif', size), w1 = wide(endName, 'serif', size);
      if (Math.max(w0, w1) > WIDE) no(`「${w0 > w1 ? startName : endName}」太长，起点名、终点名最多十一个字`);
      const X0 = Math.max(EDGE[0], GW.SAFE.left + w0 + NAME), X1 = Math.min(EDGE[1], GW.SAFE.right - w1 - NAME), X = c => lerp(X0, X1, c / G), LW = Array.from({ length: K }, (_, c) => wide(layer(c), 'sans', 28));
      LW.forEach((w, c) => { if (c ? (w + LW[c - 1]) / 2 + 20 > X(1) - X0 : w / 2 > X0 - GW.SAFE.left) no(`层名「${layer(c)}」放不下，写短一点，或者少走几层`); }); if (LW[G] / 2 > GW.SAFE.right - X1) no(`层名「${layer(G)}」放不下，写短一点`);
      // ---------- 拆成短线 ----------
      const cut = dy => Math.round(clamp(10 + Math.abs(dy) / 9, 10, 36));                                           // 三次曲线一层拆几段：陡的 36 段，快平的 10 段就看不出折
      const seg0 = new Int32Array(n + 1), sx = [], sy = [], ex = [], ey = [], s0 = [], thin = [], len = new Float32Array(n), stop = new Float32Array(n * K);
      for (let i = 0; i < n; i++) {
        let px = X0, py = Y[i * K], L = 0; seg0[i] = sx.length;
        for (let g = 0; g < G; g++) { const xa = X(g), xb = X(g + 1), ya = Y[i * K + g], yb = Y[i * K + g + 1], q = cut(yb - ya), b = P.bend * (xb - xa); for (let k = 1; k <= q; k++) { const u = k / q, v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, E = u * u * u, x = A * xa + B * (xa + b) + C * (xb - b) + E * xb, y = (A + B) * ya + (C + E) * yb; sx.push(px); sy.push(py); ex.push(x); ey.push(y); s0.push(L); const l = Math.hypot(x - px, y - py); thin.push(Math.sqrt((x - px) / l)); L += l; px = x; py = y; } stop[i * K + g + 1] = L; }
        len[i] = L;
      }
      seg0[n] = sx.length; many(sx.length); const SX = Float32Array.from(sx), SY = Float32Array.from(sy), EX = Float32Array.from(ex), EY = Float32Array.from(ey), S0 = Float32Array.from(s0), THIN = Float32Array.from(thin);                              // THIN：陡的地方线和线挤得紧，压淡一点，免得亮的地方只是因为陡
      // 画第 i 条从 a 到 b 的那一截（离起点多长，al0 是尾巴那头多浓，flat：陡的地方压淡）。短线的两头是圆的，接头会重叠成一串小珠子，所以每一段两头各让开一点，正好接上。几乎不透明的不用让。
      // 比屏上一个像素还细的线，照一个像素画，浓淡按比例减：小图、大屏、高清屏上一样亮。朱砂少减一点，缩得很小也找得到
      function piece(i, a, b, w, al, c, al0 = al, flat = false) {
        if (b <= a) return; const px = 1 / S.k; if (w < px) { const q = c === col.hot ? Math.sqrt(w / px) : w / px, same = al0 === al; al *= q; al0 = same ? al : al0 * q; w = px; } const off = al > .97 ? 0 : w * .36 + px * .14 * clamp(2 - w / px);
        for (let k = seg0[i], e = seg0[i + 1]; k < e; k++) {
          const s = S0[k]; if (s >= b) break; const x = SX[k], y = SY[k], dx = EX[k] - x, dy = EY[k] - y, l = Math.sqrt(dx * dx + dy * dy); if (s + l <= a) continue;
          const u = (Math.max(a - s, 0) + off) / l, v = (Math.min(b - s, l) - off) / l; if (v <= u) continue;
          if (al0 === al) M.line(x + dx * u, y + dy * u, x + dx * v, y + dy * v, w, flat ? al * THIN[k] : al, c); else M.line(x + dx * u, y + dy * u, x + dx * v, y + dy * v, w, lerp(al0, al, clamp((s + u * l - a) / (b - a))), c, w, lerp(al0, al, clamp((s + v * l - a) / (b - a))));
        }
      }
      // ---------- 单根多浓：先数最厚的那 3% 叠了几层，再倒过来算 ----------
      const BIN = 6, depth = (() => { const all = [], H = new Float32Array(Math.ceil(1080 / BIN)); for (let g = 0; g < G; g++) for (const u of [.25, .4, .5, .6, .75]) { H.fill(0); const f = u * u * (3 - 2 * u); for (let i = 0; i < n; i++) { const d = Y[i * K + g + 1] - Y[i * K + g], sl = d * 6 * u * (1 - u) / (X(1) - X0); H[Math.floor((Y[i * K + g] + d * f) / BIN)] += tone(R[i]) * W / BIN * Math.pow(1 + sl * sl, .25); } for (const v of H) if (v > 0) all.push(v); } return all.sort((a, b) => a - b)[Math.floor(all.length * .97)]; })();
      const A = Math.min(LONE, 1 - Math.pow(1 - P.ink, 1 / Math.max(1, depth)));
      // ---------- 几时织到哪 ----------
      const share = Array.from({ length: G }, (_, g) => Math.pow(PACE, g) * (g && g === G - 1 ? LAST : 1)), all = share.reduce((a, b) => a + b, 0), T0 = [600]; share.forEach((s, g) => T0.push(T0[g] + P.weave * s / all));
      const go = new Float32Array(n * G), fly = share.map((_, g) => (T0[g + 1] - T0[g]) * .42);                   // 一层的时间里，头六成陆续出发，一根飞四成
      for (let g = 0; g < G; g++) R.map((_, i) => i).sort((a, b) => Y[a * K + g] - Y[b * K + g]).forEach((i, k) => { go[i * G + g] = T0[g] + (T0[g + 1] - T0[g]) * .58 * (g ? k / n : few(k / n)); });            // 从上往下一根一根来。第一层先慢慢几根，再一大片
      const head = (i, t) => { let s = 0; for (let g = 0; g < G; g++) { const q = t - go[i * G + g]; if (q <= 0) break; const a = stop[i * K + g], b = stop[i * K + g + 1]; s = a + (b - a) * run(q / fly[g], .3); } return s; };
      const setOut = t => { if (t >= T0[1]) return n; let k = 1; for (let i = 0; i < n; i++) if (i !== one && head(i, t) > 1.05) k++; return k; };            // 露了头的才算，屏上的数和看得见的根数一样
      // ---------- 亮点：同一个快慢。一圈正好 trip 秒 ----------
      const LM = Math.max(...len), V = LM / P.trip;                                                                // 最长的那条正好走一圈
      function sparks(list, total, ms, a, c, w) { if (a <= 0) return; const t = ms / 1000; for (let k = 0; k < total; k++) { const i = list[Math.floor((k + .5) * list.length / total)], s = V * ((t + GW.gold(k + 1) * P.trip) % P.trip); piece(i, Math.max(0, s - TAIL), Math.min(s, len[i]), w, a * (1 - smooth(len[i] - TAIL, len[i] + TAIL, s)), c, 0); } }
      const every = R.map((_, i) => i).sort((a, b) => Y[a * K] - Y[b * K]), whites = Math.min(n, SPARKS), reds = Math.min(mine.length, 40);

      function cloth(t, a) { for (let i = 0; i < n; i++) if (i !== one) { const h = head(i, t); if (h > 0) piece(i, 0, h, W, a * tone(R[i]), col.fg, undefined, true); } }
      function names(t0) { for (let c = 0; c < K; c++) { const s = lerp(PEN[0], PEN[1], c / G); text(layer(c), X(c), Y_LAYER, 28, { al: 'mid', c: S.c.sub, a: smooth(s - 200, s + 400, t0) }); } }
      function first(t0, fold = 0) {                                                                                          // 第一条：笔走到哪，经过的那一层就落一个点
        const h = len[one] * run(seg(t0, PEN[0], PEN[1]), .2); piece(one, 0, h, lerp(ONE_W, HOT_W, fold), 1, col.hot);
        for (let c = 0; c < K; c++) M.dot(X(c), Y[one * K + c], 6.5 * (1 - fold) * (c ? smooth(-40, 0, h - stop[one * K + c]) : smooth(200, 600, t0)), 1, col.hot);
      }
      const origin = (t0, a = 1) => { text(startName, X0 - NAME, Y[one * K] + size * .35, size, { f: 'serif', al: 'right', a: a * smooth(100, 600, t0) }); };
      const goal = (a, u = 0) => text(endName, X1 + NAME, lerp(Y[one * K + G], mid, u) + size * .35, size, { f: 'serif', c: S.c.hot, a });
      const MS0 = PEN[1] + REST, MS1 = T0[G] + REST, MS2 = BACK[1] + REST;
      const big = (k, a) => num(fmt(k * per), D.unit || '条路', 1824, Y_NUM, 96, { al: 'right', a }), each = a => { if (per > 1) text(`一根线＝${fmt(per)} ${D.unit || '条路'}`, 96, 962, 28, { c: S.c.sub, a }); };

      return {
        beats: [{ ms: MS0, zh: '一条路，从哪到哪' }, { ms: MS1, zh: '一层一层织满', loop: true }, { ms: MS2, zh: '挑一个终点，往回找', loop: true }],
        frame(b, t, from) {
          const early = smooth(200, 900, b === 0 ? t : b === 1 ? from + t * 3 : 1e9); S.source(D.from, early); each(early);
          if (b === 0) { first(t); names(t); origin(t); goal(smooth(PEN[1] - 200, PEN[1] + 400, t)); big(1, smooth(PEN[1], PEN[1] + 600, t)); return; }
          if (b === 1) {
            const t0 = from + t * 3, on = Math.max(0, t - MS1), calm = smooth(0, 1800, on);                         // 半路按下来的：第一条用三倍快走完
            cloth(t, A * lerp(1, CALM, calm)); sparks(every, whites, on, calm, col.fg, 2); first(t0); names(t0); origin(t0); goal(smooth(PEN[1] - 200, PEN[1] + 400, t0)); big(setOut(t), smooth(PEN[1], PEN[1] + 600, t0)); return;
          }
          const t1 = from + t * (from < MS1 ? 5 : 1), on = Math.max(0, t1 - MS1), calm = smooth(0, 1800, on), away = smooth(DIM[0], DIM[1], t), q = run(seg(t, BACK[0], BACK[1]), .2), now = Math.max(0, t - MS2), lit = smooth(0, 1800, now);
          cloth(Math.min(t1, MS1), A * lerp(1, CALM, calm) * lerp(1, GHOST, away)); sparks(every, whites, on, calm * (1 - away), col.fg, 2);
          for (const i of mine) if (i !== one) piece(i, len[i] * (1 - q), len[i], HOT_W, 1, col.hot);
          first(1e9, smooth(BACK[1] - 900, BACK[1], t)); sparks(mine, reds, now, lit, col.fg, 2.4);
          names(1e9); origin(1e9, 1 - away); goal(1, ease(seg(t, BACK[0] - 600, BACK[0] + 600))); big(mine.length, smooth(BACK[1] - 300, BACK[1] + 400, t));
        },
        cues: b => b === 0 ? [[PEN[0], 'brush', { d: (PEN[1] - PEN[0]) / 1000, v: .35 }], [PEN[1], 'dot', { p: 10, v: .45 }]]
          : b === 1 ? share.map((_, g) => [T0[g] + fly[g], 'rain', { d: (T0[g + 1] - T0[g] - fly[g]) / 1000, n: Math.min(n, 400), p0: 6 + g, p1: 8 + g, v: .22 + .05 * g }]).concat([[T0[G], 'thud', { v: .4 }]])
            : [[DIM[0], 'whoosh', { d: 1.3, v: .25 }], [BACK[0], 'brush', { d: (BACK[1] - BACK[0]) / 1000, v: .35 }], [BACK[1], 'bell', { p: 7, v: .35, d: 4 }]],
      };
    },
  });
})();
