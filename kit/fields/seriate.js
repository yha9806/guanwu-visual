/* 重排　一张行 × 列的表，先看是乱的。把像的挪到一起，结构自己露出来。
   一个点＝一格（谁给哪一件打了几分），点的面积＝分数。行和列各排一遍，一次抽一条、插到它该在的地方，数一个也没改，只换了先后。
   红的是同一行，从第一拍走到最后一拍。
   怎么排（全在「二、排法」里）：
     像不像　两行的相关系数（谁打得严、谁打得松不算，只看高低走势）。
     先后　　way=1 一个接一个：每次接上还没排的里面最像的那一条，从每一条都起一次头、留总路程最短的，再来回掉头、挪位，直到改不动。way=2 谱排序：拿「像不像」当弹簧，算出每一条在一根线上该站哪（Fiedler 向量），照位置排。
     断开　　先后定了以后，切成几段由参数给，切在哪由算出来：让每一段里面最齐的那几刀。
   排的方法会影响看到的样子：换一种排法、换一个段数，图就不一样。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, few, fmt, zoom, view } = GW;

  // ---------- 一、示例数据 ----------
  // 三类人 × 四类作品，各给几分（满分 10）。故意配成：每一类作品的总分都差不多（按人数加权约 5.3），差别只在「谁给的」
  const TASTE = [[8.5, 2.5, 5, 6.5], [2.5, 8.5, 2.8, 6], [3.5, 5.9, 9, 2.3]];
  const PEOPLE = [.425, .75, 1], WORKS = [.32, .59, .82, 1];                                    // 每一类占几成（累计），故意不一样多
  const LEAN = .6, GOOD = .15;                                                                   // 有人松有人严、有的作品普遍好一点：上下差多少分
  function sample(P, GW, rng) {
    const n = P.rows, m = P.cols, cls = (k, cut) => Array.from({ length: k }, (_, i) => cut.findIndex(c => (i + .5) / k < c)), mixUp = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const r = mixUp(cls(n, PEOPLE)), c = mixUp(cls(m, WORKS)), lean = r.map(() => LEAN * GW.gauss(rng)), good = c.map(() => GOOD * GW.gauss(rng));
    const v = r.map((a, i) => c.map((b, j) => clamp(Math.round(TASTE[a][b] + lean[i] + good[j] + P.noise * GW.gauss(rng)), 1, 10)));
    return { v, max: 10, near: 1, row: { unit: '位', name: '评分人' }, col: { unit: '件', name: '作品' }, cell: '个分数', unit: '分', nearText: '相差 1 分以内的作品', sumText: '每件作品的总分', from: '示例数据', truth: { r, c } };   // truth 只给检查用，画和排都不看它
  }

  // ---------- 二、排法 ----------
  // 每一条先减掉自己的平均、除以自己的起伏：剩下的只有高低走势
  const shape = L => L.map(a => { const k = a.reduce((x, y) => x + y, 0) / a.length, s = Math.sqrt(a.reduce((x, y) => x + (y - k) * (y - k), 0)) || 1; return a.map(x => (x - k) / s); });
  const alike = Z => Z.map(a => Z.map(b => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }));   // 相关系数，−1 到 1
  function chain(R) {                                                                             // 排法一：一个接一个，再改到不能更短
    const n = R.length, d = (a, b) => a < 0 || b < 0 ? 0 : 1 - R[a][b]; let best = null, bl = Infinity;
    for (let s = 0; s < n; s++) { const used = new Uint8Array(n), p = [s]; used[s] = 1; let l = 0; while (p.length < n) { const a = p[p.length - 1]; let q = -1; for (let b = 0; b < n; b++) if (!used[b] && (q < 0 || R[a][b] > R[a][q])) q = b; l += d(a, q); used[q] = 1; p.push(q); } if (l < bl) { bl = l; best = p; } }
    let p = best; const at = i => i < 0 || i >= p.length ? -1 : p[i], E = 1e-9;
    for (let go = true, w = 0; go && w < 200; w++) {
      go = false;
      for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) if (d(at(i - 1), p[j]) + d(p[i], at(j + 1)) < d(at(i - 1), p[i]) + d(p[j], at(j + 1)) - E) { for (let a = i, b = j; a < b; a++, b--) [p[a], p[b]] = [p[b], p[a]]; go = true; }      // 掉个头更短就掉头
      for (let k = 1; k <= 3; k++) for (let i = 0; i + k <= n; i++) {                              // 一到三条一起挪到别处更短就挪
        const a = p[i], b = p[i + k - 1], cut = d(at(i - 1), a) + d(b, at(i + k)) - d(at(i - 1), at(i + k)), rest = p.slice(0, i).concat(p.slice(i + k)); let bj = -1, bg = E, rev = false;
        for (let j = 0; j <= rest.length; j++) { const x = j ? rest[j - 1] : -1, y = j < rest.length ? rest[j] : -1, o = d(x, y), g1 = cut - (d(x, a) + d(b, y) - o), g2 = cut - (d(x, b) + d(a, y) - o); if (g1 > bg) { bg = g1; bj = j; rev = false; } if (g2 > bg) { bg = g2; bj = j; rev = true; } }
        if (bj >= 0) { const s = p.slice(i, i + k); if (rev) s.reverse(); rest.splice(bj, 0, ...s); p = rest; go = true; }
      }
    }
    return p;
  }
  function fiedler(R) {                                                                           // 排法二：谱排序。反复乘同一张表，剩下的就是 Fiedler 向量。400 次够它稳住（查过 24—140 条）
    const n = R.length, W = R.map((a, i) => a.map((x, j) => i === j ? 0 : (1 + x) / 2)), deg = W.map(a => a.reduce((x, y) => x + y, 0)), c = 2 * Math.max(...deg); let v = deg.map((_, i) => GW.hash(i) - .5);
    for (let w = 0; w < 400; w++) { const k = v.reduce((a, b) => a + b, 0) / n; v = v.map(x => x - k); const u = v.map((x, i) => { let s = (c - deg[i]) * x; for (let j = 0; j < n; j++) s += W[i][j] * v[j]; return s; }), q = Math.hypot(...u) || 1; v = u.map(x => x / q); }
    return v.map((_, i) => i).sort((a, b) => v[a] - v[b] || a - b);
  }
  // 先后已定，切成 k 段：一刀一刀全试过，取「各段里面离自己的平均最近」的那一种。返回每一位在第几段
  function cuts(Z, ord, k) {
    const n = ord.length, m = Z[0].length, S = [new Float64Array(m)]; k = Math.min(k, n); for (const i of ord) { const a = S[S.length - 1].slice(); for (let j = 0; j < m; j++) a[j] += Z[i][j]; S.push(a); }
    const cost = (a, b) => { let s = 0; for (let j = 0; j < m; j++) { const x = S[b][j] - S[a][j]; s += x * x; } return (b - a) - s / (b - a); };
    const C = Array.from({ length: n }, (_, a) => Array.from({ length: n + 1 }, (_, b) => b > a ? cost(a, b) : 0)), F = [C[0].slice()], B = [];
    for (let q = 1; q < k; q++) { const f = new Array(n + 1).fill(Infinity), g = new Array(n + 1).fill(0); for (let b = q + 1; b <= n; b++) for (let a = q; a < b; a++) { const x = F[q - 1][a] + C[a][b]; if (x < f[b]) { f[b] = x; g[b] = a; } } F.push(f); B.push(g); }
    const at = []; let b = n; for (let q = k - 2; q >= 0; q--) { b = B[q][b]; at.unshift(b); } return ord.map((_, i) => at.filter(x => i >= x).length);
  }

  // ---------- 三、抽一条、插一条 ----------
  /* 第 k 步把排第 k 的那一条抽出来插到第 k 位，被它隔开的往后让一格。每一条在第 t 毫秒的位置＝起点＋走过的每一步，所以哪一刻都直接算得出。
     先几步慢，看得清。后面一大片。一步走多久看走多远。 */
  function moves(ord, t0, span, base, per) {
    const n = ord.length, cur = ord.map((_, i) => i), steps = [], shift = ord.map(() => []); let end = t0;
    ord.forEach((who, k) => { const from = cur.indexOf(who); cur.splice(from, 1); cur.splice(k, 0, who); const s = { who, at: t0 + span * few(k / n), d: base + per * (from - k), far: from - k }; end = Math.max(end, s.at + s.d); steps.push(s); if (from !== k) { shift[who].push([k, k - from]); for (let i = k + 1; i <= from; i++) shift[cur[i]].push([k, 1]); } });
    const when = new Array(n); ord.forEach((who, k) => { when[who] = k; });
    return { steps, end, when, pos(i, t) { let p = i; for (const [k, d] of shift[i]) { const s = steps[k]; if (t > s.at) p += d * ease(seg(t, s.at, s.at + s.d)); } return p; }, u: (i, t) => { const s = steps[when[i]]; return seg(t, s.at, s.at + s.d); } };
  }

  // ---------- 四、画面里的常数（1920×1080 的像素） ----------
  const TW = 1728, TH = 740, CY = 478;                                                           // 表最宽、最高、正中的高度。1728＝左右安全线之间，断开以后正好和下面的字左边对齐
  const GAP = 1.1;                                                                               // 段和段之间空几格：再小看不出断，再大散成几张表
  const EDGE0 = 164, EL = 64;                                                                     // 点名那一拍，表往左收一点，右边至少让出多宽（写得下最长的数）。全都对得上的那一行画多长
  const LIT = .92, WAIT = .36, OFF = .13;                                                        // 多亮：LIT 平常，WAIT 还没轮到的，OFF 对不上的
  const BASE = 848, BAR = 610, SKIN = .8, SEAM = 9, THIN = .62;                                 // 总分：底边在哪，最高的那一条多高，两截之间留的缝，两类人之间留的缝（从两边各吃一半，总高不变），一条占一格多宽
  const NEAR = 6.5;                                                                              // 开头推近几倍：一格约一百像素，点和分数对得上
  const CMAX = 80, CATCH = 900;                                                                  // 一格最大多大（行列很少时不撑成大圆点）。半路按下一拍，用多久把上一拍没走完的走完
  const WORD = 1000;                                                                             // 最下面那行字的基线

  // 画不了的数据在这里拦住，说清楚为什么
  const stop = s => { throw new Error('重排（seriate）：' + s); };
  function check(D) {
    const V = D && D.v; if (!Array.isArray(V) || !Array.isArray(V[0])) stop('data.v 要是一张表：[[第一行的数…], [第二行…], …]');
    const n = V.length, m = V[0].length; if (n < 3 || n > 60) stop(`有 ${n} 行，只画得下 3 到 60 行。太多就先合并，并在屏上写一个点＝几格`); if (m < 3 || m > 140) stop(`有 ${m} 列，只画得下 3 到 140 列。太多就先合并，并在屏上写一个点＝几格`);
    let hi = 0; V.forEach((a, i) => { if (!Array.isArray(a) || a.length !== m) stop(`第 ${i + 1} 行有 ${a && a.length} 个数，第 1 行有 ${m} 个，要一样多`); for (let j = 0; j < m; j++) { const x = a[j]; if (typeof x !== 'number' || !isFinite(x)) stop(`第 ${i + 1} 行第 ${j + 1} 列不是数`); if (x < 0) stop(`第 ${i + 1} 行第 ${j + 1} 列是负数，点的面积画不出负数（相关系数先加 1 再给）`); if (x > hi) hi = x; } });
    if (!hi) stop('全是 0，没有东西可画'); if (D.max != null && !(D.max >= hi)) stop(`max 给的是 ${D.max}，可表里最大有 ${hi}`);
    if (D.pick != null && !(Number.isInteger(D.pick) && D.pick >= 0 && D.pick < n)) stop(`pick 给的是 ${D.pick}，要是 0 到 ${n - 1}`); if (D.names && D.names.length !== n) stop(`names 有 ${D.names.length} 个，行有 ${n} 行`);
    return hi;
  }
  const short = (s, k) => { s = String(s == null ? '' : s); return s.length > k ? s.slice(0, k - 1) + '…' : s; };

  GW.field('seriate', {
    zh: '重排', en: 'Matrix seriation', face: 'black',
    says: '一张看着很乱的表，把像的行、像的列挪到一起，藏在里面的一块一块就看得出来',
    mark: '一个点＝表里的一格（一位给一件打的分），点的面积＝数值', data: '{ v: 行×列的数, max, near, row: {unit, name}, col: {unit, name}, cell, unit, names, pick, sum, from }　3—60 行、3—140 列，数都不小于 0',
    nums: ['v.*.*', 'max', 'near', 'pick'],
    params: {
      rows: { v: 40, min: 12, max: 60, step: 1, zh: '几位评分人（只管示例数据）', u: '位', kind: 'data' },
      cols: { v: 96, min: 24, max: 140, step: 1, zh: '几件作品（只管示例数据）', u: '件', kind: 'data' },
      noise: { v: 1, min: 0, max: 4, step: .1, zh: '同一类人打分多不齐（只管示例数据）', u: '分', kind: 'data' },
      way: { v: 1, min: 1, max: 2, step: 1, zh: '排法：1 每次接上最像的一条，2 先给每条算个位置，照位置站', kind: 'data' },
      kr: { v: 3, min: 1, max: 6, step: 1, zh: '行断成几段', u: '段', kind: 'data' },
      kc: { v: 4, min: 1, max: 6, step: 1, zh: '列断成几段', u: '段', kind: 'data' },
      dot: { v: .94, min: .6, max: 1, step: .02, zh: '满分的点占一格多宽', u: '格', kind: 'look' },
      span: { v: 6200, min: 3000, max: 9000, step: 200, zh: '一条一条抽出来，一共多久', u: '毫秒', kind: 'time' },
    },
    notData: ['一条一条挪的快慢（先几条慢，后面快）', '还没轮到的压暗', '段和段之间空多宽', '停着的时候一块一块亮过去的先后', '哪一头在上、哪一头在左（亮的靠左上）', '总分里两类人之间的细缝'],
    sample,
    build(S, P, D) {
      const most = check(D), tag = (o, unit) => ({ unit: short((o && o.unit) || unit, 3), name: short(o && o.name, 6) }); D = { unit: '', ...D, cell: short(D.cell || '格', 5), row: tag(D.row, '行'), col: tag(D.col, '列') };      // 只给一张表也画得出来。名字太长就截短
      const { M, text, num, col } = S, V = D.v, n = V.length, m = V[0].length, max = D.max || most, near = D.near == null ? max / 10 : D.near, dp = max <= 2 ? 2 : 1, turnV = V[0].map((_, j) => V.map(a => a[j]));
      // 排
      const ZR = shape(V), ZC = shape(turnV), by = P.way === 2 ? fiedler : chain, oR = by(alike(ZR)), oC = by(alike(ZC)), sum = a => a.reduce((x, y) => x + y, 0);
      // 一条线排好了，哪头在前是随便的：行让分多的一头在上，列让亮的落在左上到右下这条斜线上
      const half = L => { let s = 0; L.forEach((i, k) => { s += sum(V[i]) * (k - (n - 1) / 2); }); return s; }; if (half(oR) > 0) oR.reverse();
      let tilt = 0; oR.forEach((i, a) => oC.forEach((j, b) => { tilt += V[i][j] * (a / n - .5) * (b / m - .5); })); if (tilt < 0) oC.reverse();
      const kr = Math.min(P.kr, n), kc = Math.min(P.kc, m), gR = cuts(ZR, oR, kr), gC = cuts(ZC, oC, kc), sR = new Array(n), sC = new Array(m); oR.forEach((i, k) => { sR[i] = k; }); oC.forEach((j, k) => { sC[j] = k; });   // sR[i]：第 i 行最后站第几位。gR[k]：第 k 位在第几段
      // 红的那一行：没指定就取一步跳得最远的那一行（不要排第一的，免得贴着边），跟着它最看得出「真的走了」
      const mR = moves(oR, 900, P.span, 420, 1000 / n), pick = D.pick == null ? mR.steps.slice(1).reduce((a, b) => b.far > a.far ? b : a).who : D.pick;
      // 尺寸
      const c = Math.min(CMAX, TW / (m + GAP * (kc - 1)), TH / (n + GAP * (kr - 1))), rad = v => P.dot * c / 2 * Math.sqrt(Math.max(0, v) / max), wide = c * (m + GAP * (kc - 1));
      const yAt = (p, k, open) => CY + (p - (n - 1) / 2) * c + open * (gR[k] - (kr - 1) / 2) * GAP * c, xAt = (p, k, open) => 960 + (p - (m - 1) / 2) * c + open * (gC[k] - (kc - 1) / 2) * GAP * c;      // p：现在站第几位（可以是小数），k：最后站第几位，open：断开几分
      // 时刻
      const T0 = { one: 400, rest: 1400, restD: 1500, out: 3700, outD: 3000, rows: 3900, rowsD: 2300, sweep: 450, pop: 260 }, MS0 = 8000;
      const RO = mR.end + 1000, mC = moves(oC, 900, P.span + 800, 420, 1000 / m), CO = mC.end + 1000, OPEN = 1400;   // 排完停一秒，再断开
      const far = Math.max(sR[pick], n - 1 - sR[pick]) || 1, hit = V.map(a => a.reduce((q, x, j) => q + (Math.abs(x - V[pick][j]) <= near + 1e-9), 0)), others = V.map((_, i) => i).filter(i => i !== pick), top = others.reduce((a, b) => hit[b] > hit[a] ? b : a), low = others.reduce((a, b) => hit[b] < hit[a] ? b : a), like = i => 1300 + 2800 * Math.abs(sR[i] - sR[pick]) / far, LK = 1300 + 2800 + 500 + 1000;      // 从红的那一行往上往下，近的先比，远的后比
      const S1 = turnV.map(sum), hi = Math.max(...S1), K = BAR / hi, under = V.map(() => new Float64Array(m)); for (let j = 0; j < m; j++) { let q = 0; for (let k = n - 1; k >= 0; k--) { under[oR[k]][j] = q; q += V[oR[k]][j]; } }
      const drop = k => 1000 + 3800 * few(k / m), FALL = 900, STAG = 420, SE = 1000 + 3800 + STAG + FALL + 1000;      // 每一列从下往上一格一格落
      const jMax = S1.indexOf(hi), jMin = S1.indexOf(Math.min(...S1));
      // 字占多宽：点名那一拍右边留得下最长的数。底下那行字不碰右边的出处
      const wide_ = (s, z) => { S.g.font = GW.font('sans', z); return S.g.measureText(s).width; }, EDGE = Math.max(EDGE0, 28 + EL + Math.max(...others.map(i => wide_(`${hit[i]} ${D.col.unit}`, 28)))), SW = D.from ? wide_(D.from, 22) : 0; if (SW > 560) stop(`出处「${D.from}」太长，屏上最多约 25 个字，全称写进说明`); const RIGHT = 1824 - (SW ? SW + 48 : 0);
      const tips = [...new Set([top, low])], big = x => { x = +x.toFixed(dp); return fmt(x, x % 1 ? dp : 0); };
      // 最高、最低两个数写在各自那一条的正上方。挨得太近就左右推开，靠边就往里挪
      const flags = (jMax === jMin || hi === S1[jMin] ? [[jMax, '都是']] : [[jMax, '最高'], [jMin, '最低']]).map(([j, z]) => { const s = `${z} ${big(S1[j])} ${D.unit}`.trim(); return { j, s, w: wide_(s, 34), x: xAt(sC[j], sC[j], 1) }; }).sort((a, b) => a.x - b.x);
      { const [f, g] = flags, need = g ? (f.w + g.w) / 2 + 28 : 0, inside = o => { o.x = clamp(o.x, 96 + o.w / 2, 1824 - o.w / 2); }; if (g && g.x - f.x < need) { const k = (need - g.x + f.x) / 2; f.x -= k; g.x += k; } flags.forEach(inside); if (g && g.x - f.x < need) { if (f.x - f.w / 2 < 97) g.x = f.x + need; else f.x = g.x - need; } }
      const all = [{ ms: MS0, zh: '一行，然后是全部' }, { ms: RO + OPEN + 900, zh: `把像的${D.row.name}挪到一起` }, { ms: CO + OPEN + 1100, zh: `把像的${D.col.name}挪到一起`, loop: true }, { ms: LK + 1500, zh: '点名一行，看谁和它像' }, { ms: SE + 1600, zh: '每一列加起来' }], beats = D.sum === false ? all.slice(0, 4) : all;      // 加起来没有意思的表（相关系数）给 sum: false，停在点名

      const ys = new Float64Array(n), xs = new Float64Array(m), rowsNow = (t, open) => { for (let i = 0; i < n; i++) ys[i] = yAt(mR.pos(i, t), sR[i], open); }, colsNow = (t, open) => { for (let j = 0; j < m; j++) xs[j] = xAt(mC.pos(j, t), sC[j], open); };
      let Z = 1;                                                                                    // 表现在缩到几成：只有点名那一拍不是 1
      const put = (i, j, a) => M.dot(xs[j], ys[i], rad(V[i][j]) * Z, a, i === pick ? col.hot : col.fg);
      // 停着的时候：一块一块轮流亮，别的压暗。一圈 36 秒，头一秒半慢慢进来
      const NB = kr * kc, DW = 36000 / NB;
      const glow = (gr, gc, t) => { if (t <= 0 || NB < 2) return 1; const q = (t / DW + NB - .5) % NB, d = Math.abs(((q - (gr * kc + gc) + NB * 1.5) % NB) - NB / 2), w = 1 - smooth(.32, .68, Math.abs(d)); return lerp(1, lerp(.3, 1, w), smooth(0, 1500, t)); };

      function near0(t, dim = 0, words = true) {                                                     // 第 0 拍。dim、words 给「半路按下一拍」用：别的行压暗几分、写不写字
        Z = 1; rowsNow(0, 0); colsNow(0, 0); const k = 104 / c, a = { x: xs[0] + 812 / k, y: ys[pick], w: 1920 / k }, C = view(zoom(a, { x: 960, y: 540, w: 1920 })(GW.run(seg(t, T0.out, T0.out + T0.outD), .35))), seen = Math.ceil(1776 / 104) + 1, gone = 1 - smooth(T0.out, T0.out + 420, t);
        const reach = Math.max(pick, n - 1 - pick) || 1;
        for (let i = 0; i < n; i++) { const at = T0.rows + T0.rowsD * few(Math.abs(i - pick) / reach); if (i !== pick && t < at) continue; for (let j = 0; j < m; j++) { const go = i === pick ? (j === 0 ? T0.one : T0.rest + T0.restD * few(Math.min(j, seen) / seen)) : at + T0.sweep * j / m, u = ease(seg(t, go, go + T0.pop)); if (u <= 0) continue; const X = C.X(xs[j]), Y = C.Y(ys[i]); M.dot(X, Y, rad(V[i][j]) * C.k * u, i === pick ? 1 : lerp(LIT, WAIT, dim), i === pick ? col.hot : col.fg); if (words && i === pick && gone > 0 && X < 1764) text(j ? one(V[i][j]) : `${one(V[i][j])} ${D.unit}`, X, Y + 116, 40, { f: 'serif', al: 'mid', c: S.c.sub, a: u * gone }); } }
        if (!words) return;
        text(name(pick) + D.row.name, 96, 380, 48, { f: 'serif', w: 500, c: S.c.hot, a: smooth(T0.one, T0.one + 600, t) * gone });
        const e = T0.out + T0.outD, q = smooth(e, e + 700, t), w = num(fmt(n * m), D.cell, 96, WORD, 96, { a: q }); text(`${n} ${D.row.unit}${D.row.name} × ${m} ${D.col.unit}${D.col.name}`, 96 + w + 64, WORD, 40, { c: S.c.sub, a: q, max: RIGHT - 160 - w });
      }
      const one = x => String(+x.toFixed(dp)), name = i => D.names ? short(D.names[i], 18) : `第 ${i + 1} ${D.row.unit}`;
      const count = (N, what, k, t, at) => { const w = num(fmt(N), what, 96, WORD, 96, { a: smooth(300, 900, t) }); if (k > 1) { const a = smooth(at + 500, at + 1200, t), x = 96 + w + 96; num(String(k), '段', x + 94, WORD, 96, { a }); text('切成', x, WORD, 40, { c: S.c.sub, a }); } };      // 「40 位评分人　切成 3 段」。不写「3 类」：段数是人给的，不是数出来的

      // 挪行、挪列各一支笔。at：排到第几毫秒，k：离终点还差的路，一起走掉几分（半路按下一拍才用，平常是 0），mul：整张再乘多亮，hot：红的那一格多亮
      const litR = (i, t) => lerp(LIT, lerp(WAIT, LIT, smooth(0, .5, mR.u(i, t))), smooth(0, 800, t)), litC = (j, t) => lerp(LIT, lerp(WAIT, LIT, smooth(0, .5, mC.u(j, t))), smooth(0, 800, t)), openR = t => ease(seg(t, RO, RO + OPEN)), openC = t => ease(seg(t, CO, CO + OPEN)), going = u => u > 0 && u < 1;
      function drawRows(at, k, mul, hot) {                                                           // 正在走的压在上面，底下垫一条底色，不和别的行糊在一起。红的最后画
        const row = (i, strip) => { const a = i === pick ? hot : lerp(litR(i, at), LIT, k) * mul; if (strip) M.rect(xs[0] - c / 2, ys[i] - c / 2, m * c, c, 1, col.bg); for (let j = 0; j < m; j++) put(i, j, a); };
        for (let i = 0; i < n; i++) if (i !== pick && !going(mR.u(i, at))) row(i, false); for (let i = 0; i < n; i++) if (i !== pick && going(mR.u(i, at))) row(i, true); row(pick, true);
      }
      function drawCols(at, k, mul) {
        const hotC = j => lerp(lerp(1, .55, (1 - smooth(0, .5, mC.u(j, at))) * smooth(0, 800, at)), 1, k), y0 = ys[oR[0]] - c / 2 * Z, y1 = ys[oR[n - 1]] + c / 2 * Z, cc = c * Z;
        for (let q = 0; q < 2; q++) for (let j = 0; j < m; j++) { const mv = going(mC.u(j, at)); if (mv !== !!q) continue; if (mv) M.rect(xs[j] - cc / 2, y0, cc, y1 - y0, 1, col.bg); const a = lerp(litC(j, at), LIT, k), h = hotC(j); for (let i = 0; i < n; i++) put(i, j, i === pick ? h : a * (mul ? mul(i, j) : 1)); }
      }
      const slide = (arr, N, from, to, k) => { for (let i = 0; i < N; i++) arr[i] = lerp(from(i), to(i), k); };

      function sortRows(t, from) {                                                                   // 第 1 拍
        Z = 1; if (from < MS0 && t < CATCH) near0(lerp(from, MS0, ease(t / CATCH)), smooth(0, 800, t), false);      // 半路按的：先把上一拍剩下的快快放完，行还没开始挪
        else { rowsNow(t, openR(t)); colsNow(0, 0); drawRows(t, 0, 1, 1); }
        count(n, D.row.unit + D.row.name, kr, t, RO);
      }
      function sortCols(t, from) {                                                                   // 第 2 拍。放完以后一块一块亮
        const rest = t - all[2].ms; Z = 1;
        if (from < all[1].ms && t < CATCH) { const k = ease(t / CATCH), dim = smooth(0, 800, t); slide(ys, n, i => yAt(mR.pos(i, from), sR[i], openR(from)), i => yAt(sR[i], sR[i], 1), k); colsNow(0, 0); drawRows(from, k, lerp(LIT, WAIT, dim) / LIT, lerp(1, .55, dim)); }      // 半路按的：每一行从走到的地方直接滑到终点
        else { rowsNow(1e9, 1); colsNow(t, openC(t)); drawCols(t, 0, rest > 0 ? (i, j) => glow(gR[sR[i]], gC[sC[j]], rest) : null); }
        count(m, D.col.unit + D.col.name, kc, t, CO);
      }
      const small = Math.min(1, (TW - EDGE) / wide), aside = u => { Z = lerp(1, small, u); for (let i = 0; i < n; i++) ys[i] = CY + (ys[i] - CY) * Z; for (let j = 0; j < m; j++) xs[j] = 960 - EDGE / 2 * u + (xs[j] - 960) * Z; return 960 - EDGE / 2 * u + wide / 2 * Z + 14; };      // 表往左收 u 分，返回右边那条边从哪开始
      const settle = () => { rowsNow(1e9, 1); colsNow(1e9, 1); };
      const match = (i, j, t, was) => i === pick ? 1 : lerp(LIT * was, Math.abs(V[i][j] - V[pick][j]) <= near + 1e-9 ? 1 : OFF, smooth(like(i), like(i) + 500, t));      // 和红的那一行差不多的留着，差得多的暗下去
      function callOut(t, from) {                                                                    // 第 3 拍
        const cut = from < all[2].ms && t < CATCH, k = ease(t / CATCH); settle(); if (cut) slide(xs, m, j => xAt(mC.pos(j, from), sC[j], openC(from)), j => xAt(sC[j], sC[j], 1), k);
        const x = aside(ease(seg(t, 0, 1000))), old = from - all[2].ms, back = 1 - smooth(0, 700, t);
        if (cut) drawCols(from, k, null); else for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) put(i, j, match(i, j, t, lerp(1, glow(gR[sR[i]], gC[sC[j]], old), back)));
        for (let i = 0; i < n; i++) { const u = ease(seg(t, like(i), like(i) + 600)), l = EL * hit[i] / m * u; if (l > .5) M.rect(x, ys[i] - 1.5, l, 3, i === pick ? 1 : .8, i === pick ? col.hot : col.fg); }
        const q = smooth(LK, LK + 700, t), gapY = tips.length > 1 ? Math.abs(ys[top] - ys[low]) : 99, off = Math.max(0, 34 - gapY) / 2;      // 最多和最少的两行挨得太近，两个数就上下让开
        if (q > 0) for (const i of tips) { const y = ys[i] + (tips.length > 1 && off ? (ys[i] <= ys[i === top ? low : top] ? -off : off) : 0); let l = 0; for (let p = 0; p < n; p++) if (Math.abs(ys[p] - y) < 20) l = Math.max(l, hit[p]); text(`${hit[i]} ${D.col.unit}`, x + EL * l / m + 10, y + 10, 28, { a: q }); }      // 数写在上下 20 像素里最长那一根的外面，不压线
        const w = text(name(pick), 96, WORD, 96, { f: 'serif', w: 300, c: S.c.hot, max: 640, a: smooth(500, 1200, t) }) || 0; if (w) text(short(D.nearText || `相差 ${one(near)}${D.unit ? ` ${D.unit}` : ' '}以内的${D.col.name || D.col.unit}`, 20), 96 + w + 64, WORD, 40, { c: S.c.sub, max: RIGHT - 160 - w, a: smooth(1300, 2000, t) });
      }
      function addUp(t, from) {                                                                            // 第 4 拍
        settle(); const was = Math.min(from, all[3].ms), x = aside(ease(seg(was, 0, 1000)) * (1 - ease(seg(t, 0, 900)))), lit = smooth(0, 900, t), bw = c * THIN, e = 1 - smooth(0, 500, t); if (e > 0) for (let i = 0; i < n; i++) { const l = EL * hit[i] / m * ease(seg(was, like(i), like(i) + 600)); if (l > .5) M.rect(x, ys[i] - 1.5, l, 3, (i === pick ? 1 : .8) * e, i === pick ? col.hot : col.fg); }
        for (let j = 0; j < m; j++) {
          const t1 = drop(sC[j]);
          for (let i = 0; i < n; i++) {
            const v = V[i][j], at = t1 + STAG * (n - 1 - sR[i]) / n, u = ease(seg(t, at, at + FALL)), a = i === pick ? 1 : lerp(match(i, j, was, 1), LIT, lit), cc = i === pick ? col.hot : col.fg; if (u <= 0) { put(i, j, a); continue; }
            const side = rad(v) * 1.772, h = v * K, y = lerp(ys[i], BASE - (under[i][j] + v / 2) * K, u), w = lerp(side, bw, u), hh = lerp(side, h - Math.min(SKIN, h * .3), u), q = smooth(0, .25, u); if (q < 1) M.dot(xs[j], y, rad(v) * Z, a * (1 - q), cc); M.rect(xs[j] - w / 2, y - hh / 2, w, hh, a * q, cc);      // 1.772＝√π：圆先换成一样大的方，再拉成长短
          }
          const s = smooth(t1 + STAG + FALL, t1 + STAG + FALL + 500, t); if (s > 0) for (let k = 1; k < n; k++) if (gR[k] !== gR[k - 1]) M.rect(xs[j] - bw / 2 - 1, BASE - under[oR[k - 1]][j] * K - SEAM / 2, bw + 2, SEAM, s, col.bg);
        }
        const q = smooth(SE, SE + 700, t), y = BASE - BAR - 40; for (const g of flags) { M.line(xs[g.j], y + 14, xs[g.j], BASE - S1[g.j] * K - 6, 1.5, .7 * q, col.fg); text(g.s, g.x, y, 34, { al: 'mid', a: q }); }
        text(short(D.sumText || `每${D.col.unit}${D.col.name}的总数`, 20), 96, WORD, 48, { f: 'serif', w: 500, a: smooth(700, 1400, t) });
      }
      const draw = [near0, sortRows, sortCols, callOut, addUp];
      return {
        beats, order: { rows: oR, cols: oC, gR, gC, pick, hit },
        frame(b, t, from) { draw[b](t, from); S.source(D.from, b === 0 ? smooth(300, 1000, t) : b === 1 ? Math.max(smooth(300, 1000, from), smooth(0, 340, t)) : 1, true); },
        cues: b => {
          const first = mv => mv.steps.slice(0, 4).filter(s => s.far).map((s, k) => [s.at + s.d, 'wood', { p: 6 + k, v: .3 }]);      // 声音落在插到位的那一刻。头几条一条一声，后面连成一片
          if (b === 0) return [[T0.one + T0.pop, 'dot', { p: 10, v: .45 }], [T0.rest, 'rain', { d: 1.6, n: 17, p0: 8, p1: 12, v: .25 }], [T0.rows, 'rain', { d: 2.8, n: 60, p0: 6, p1: 12, v: .3 }]];
          if (b === 1) return [...first(mR), [mR.steps[Math.min(4, n - 1)].at + 500, 'rain', { d: P.span * .55 / 1000, n, p0: 6, p1: 9, v: .25 }], [RO + OPEN, 'bell', { p: 7, v: .3, d: 3 }]];
          if (b === 2) return [...first(mC), [mC.steps[Math.min(4, m - 1)].at + 500, 'rain', { d: P.span * .65 / 1000, n: m, p0: 9, p1: 13, v: .22 }], [CO + OPEN, 'bell', { p: 10, v: .3, d: 3 }]];
          if (b === 3) return [[1300, 'rain', { d: 3.2, n, p0: 12, p1: 6, v: .2 }], [LK, 'dot', { p: 10, v: .4 }]];
          return [[drop(0) + FALL, 'wood', { p: 4, v: .35 }], [drop(1) + 300, 'rain', { d: 3.8, n: m * 2, p0: 9, p1: 5, v: .3 }], [SE - 1000, 'thud', { v: .3 }]];
        },
      };
    },
  });
})();
