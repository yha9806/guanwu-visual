/* 两半　同一批人分成两半，同一样东西给下去，两半走得不一样远。
   没拿到的人留在原地，排成一条线当尺子。拿到的人整组往上或往下走，走多远＝效应量 × 每一个单位多少像素，两半用同一把尺。
   两组人一列隔一列插着坐。没差别的时候刚好合上。一走开，线上就空出一列列的位子。
   区间跨过零的那一半是空心的，一直在区间里慢慢飘，飘到最低会重新合上：没差别也有可能。不跨零的那一半是实心，落定不动。 */
(function () {
  'use strict';
  const { lerp, seg, smooth, ease, run, few, zoom, view, fmt } = GW;
  // ---------- 版面（像素） ----------
  const X0 = GW.SAFE.left, X1 = GW.SAFE.right, MID = 960;
  const GUT = 260;                       // 中间空出来的一条：并排放两根区间，头上脚下各写得下一个 28 号的数
  const CW = (X1 - X0 - GUT) / 2;        // 每一半多宽
  const TOP = 100, BOT = 880;            // 走得最高、最低也不出这个范围。下面还要放一行标签和出处
  const FIELD = { y: 232, h: 692 };      // 开头那张大点阵：两半各 20 列 16 行，正好占满左右边线
  const TALL = 1.3;                      // 一列里上下两个隔得比左右宽这么多：抽走一半以后，剩下的看着还是一块，不是一根根竖条
  // 字的基线离点阵的边多远。人往上走，字就在下面。人往下走，字就在上面，所以永远不会撞
  const SAY = { up: { name: 60, num: 170, room: 190 }, down: { name: 28, num: 96, room: 176 } };      // room：字那一边至少留多高
  const TAG = 54;                        // 「有 AI 助手」跟在红的那一块外面，离它的边多远
  const BAR = { x: 56, w: 16 };          // 区间那一根：离正中多远、多粗
  const BIG = 270;                       // 开头那一个点放到多大（半径）：占画面高的一半，一眼就是它
  // ---------- 时间（毫秒） ----------
  const WAIT = 1100;                     // 要走之前先停一下，让人看清还没走的样子
  const LAG = 420;                       // 靠中间的一列先走，最外一列晚这么久：看得见是一列一列动的，到了还是齐的
  const FLIP = 260;                      // 一个点变红要多久
  const RUN = .35;                       // 走的时候头尾各慢多少
  const BACK = 1000, CATCH = 3;          // 半路按了下一拍：一秒之内把没走完的接上。上一拍剩下的按几倍的快慢补完
  const adv = t => t + (CATCH - 1) * (t < 500 ? t * t / 1000 : t - 250);              // 补的时候先照原来的快慢接着走，半秒里慢慢提到三倍，不会猛地一窜
  const CAP = 400;                       // 四组里最多的一组最多画几个点。再多就把「一个点＝几个」往上调，并写在屏上
  const SWAY = .16;                      // 区间还没画出来之前，只飘区间的这么一点。画出来以后飘满
  // 一圈里怎么飘：两个正弦相加，在当中待得久，到两头待得短。最大正好是 1
  const W1 = .62, W3 = .38, WMAX = (() => { let m = 0; for (let i = 0; i < 720; i++) { const a = i / 720 * Math.PI * 2; m = Math.max(m, W1 * Math.sin(a) + W3 * Math.sin(3 * a)); } return m; })();
  const wander = u => { const a = u * Math.PI * 2; return (W1 * Math.sin(a) + W3 * Math.sin(3 * a)) / WMAX; };

  GW.field('split', {
    zh: '两半', en: 'Split effect', face: 'paper',
    says: '同一样东西给两半人，一半变差、一半可能变好：各差多少，哪一边还说不准',
    mark: '一个点＝一个人（人多时一个点代表几个人，写在画面上）',
    data: '{ who, mw 量词, has 拿到什么, what 比的是哪一个量, unit 效应的单位, halves: [{ name, b 效应, ci: [低, 高], n: [没拿到几个, 拿到几个] }, 另一半], from, none 没拿到的怎么叫, level 区间是百分之几, say: [低, 高, 可能]（可省） }　几个到几万人。一组超过 400 个点就自动改成一个点代表几个人',
    nums: ['halves.*.b', 'halves.*.ci.*', 'halves.*.n.*'],
    params: {
      per: { v: 1, min: 1, max: 10, step: 1, zh: '一个点代表几个人', u: '个', kind: 'data' },
      fill: { v: 1, min: .6, max: 1, step: .05, zh: '尺子放多大（1＝用满高度）', u: '倍', kind: 'look' },
      rows: { v: 5, min: 3, max: 6, step: 1, zh: '最多站几排（红黑要叠上了就自动少站）', u: '排', kind: 'look' },
      r: { v: .88, min: .5, max: .96, step: .02, zh: '点把格子占多满', u: '', kind: 'look' },
      thread: { v: 1.4, min: 0, max: 4, step: .2, zh: '从空位牵到人的线多粗', u: '像素', kind: 'look' },
      v: { v: 80, min: 50, max: 240, step: 10, zh: '走得多快（两半一样快）', u: '像素每秒', kind: 'time' },
      drift: { v: 1, min: .2, max: 1, step: .05, zh: '说不准的那一半飘多远（1＝飘满区间）', u: '倍', kind: 'look' },
      lap: { v: 36, min: 24, max: 60, step: 2, zh: '飘一圈多久', u: '秒', kind: 'time' },
    },
    notData: [
      '单个点往上往下走多远：走的是整组的平均，不是这个人自己变了多少',
      '点坐在哪一格、哪一列，谁先变红、哪一列先动',
      '飘的路线和快慢，画区间时先去哪一头。只有最高、最低两头是数据。在哪一段待得久，不代表那里更可能',
      '示例里四组各 160 人：原文只说 640 人、一半有 AI 助手、按中位数切两半，这里照平分算',
    ],
    // Otis 等，Management Science，2026（CC BY 4.0）。单位是结果指数的标准差
    sample: () => ({
      who: '小生意人', mw: '位', has: '有 AI 助手', what: '收入和利润合成的指数', unit: '个标准差',
      halves: [{ name: '原来做得差的', b: -.08, ci: [-.13, -.03], n: [160, 160] }, { name: '原来做得好的', b: .16, ci: [-.01, .34], n: [160, 160] }],
      from: 'Otis 等，Management Science，2026，CC BY 4.0', none: '没有 AI 助手', level: '95%',
    }),

    build(S, P, D) {
      const { M, text, num, col } = S, say = D.say || ['低', '高', '可能'], mw = D.mw || '个', rng = S.rng, stop = s => { throw new Error('两半（split）：' + s); };
      // 先看数据给对没有，不对就说清楚哪里不对
      const lack = [['who', '这些人叫什么，比如 学生'], ['has', '拿到了什么，比如 上了课']].filter(([k]) => !D[k]).map(([k, s]) => `${k}（${s}）`); if (lack.length) stop('还缺 ' + lack.join('、'));      // 这两个字要印在屏上
      if (!Array.isArray(D.halves) || D.halves.length !== 2) stop('halves 要正好两项，一半一项');
      D.halves.forEach((h, j) => {
        const w = `第 ${j + 1} 半「${h.name || ''}」`; if (!h.name) stop(w + '没有名字'); if (!Number.isFinite(h.b)) stop(w + '的 b（差多少）不是数');
        if (!Array.isArray(h.ci) || h.ci.length !== 2 || !h.ci.every(Number.isFinite)) stop(w + '没有区间 ci: [低, 高]。没有区间就别用这一种'); if (!(h.ci[0] <= h.b && h.b <= h.ci[1])) stop(w + `的 b＝${h.b} 不在区间 ${h.ci.join(' 到 ')} 里`);
        if (!Array.isArray(h.n) || h.n.length !== 2 || !h.n.every(k => Number.isInteger(k) && k > 0)) stop(w + '的 n 要写 [没拿到几个, 拿到几个]，两个都是大于 0 的整数');
      });
      if (!D.halves.some(h => h.ci[0] !== h.ci[1])) stop('两半的区间都没有长短，画不出尺子');
      const top1 = Math.max(...D.halves.flatMap(h => h.n)); let per = Math.max(1, Math.round(P.per)); for (let e = 1, i = 0; top1 / per > CAP; i++) { if (i && i % 3 === 0) e *= 10; per = Math.max(per, [1, 2, 5][i % 3] * e); }      // 画不下就让一个点代表 2、5、10、20……个
      const H = D.halves.map(h => ({ ...h, up: h.b >= 0, open: h.ci[0] <= 0 && h.ci[1] >= 0 }));                                   // up 往上走。open 区间跨过零（刚好碰到也算），说不准
      const dec = Math.min(3, Math.max(...H.flatMap(h => [h.b, ...h.ci]).map(v => (String(v).split('.')[1] || '').length))), signed = v => (v < 0 ? '−' : '') + fmt(Math.abs(v), dec);      // 小数点后几位，照数据里写的
      const all = H.reduce((a, h) => a + h.n[0] + h.n[1], 0), got = H.reduce((a, h) => a + h.n[1], 0);

      // ---------- 每一组站成几排几列 ----------
      const cnt = H.map(h => h.n.map(k => Math.ceil(k / per - 1e-9))), most = Math.max(...cnt.flat());
      const R1 = Math.max(1, Math.ceil(most * 12 / CW)), R0 = Math.max(R1, Math.ceil(most * 13 / CW), Math.min(P.rows, Math.floor(most / 15)));                 // 人太少就少站几排，人太多就多站几排（一格 6.5 到 7 像素以上，实在不行 6）

      // ---------- 尺子：一个单位多少像素，那条线放在哪 ----------
      const hi = Math.max(0, ...H.map(h => h.ci[1])), lo = Math.max(0, ...H.map(h => -h.ci[0])), ov = H.map(h => h.open ? (h.up ? -h.ci[0] : h.ci[1]) : 0);      // ov：说不准的那一半会越过零线多远，字要让到那外面去
      const plan = R => {
        const C = Math.max(8, Math.ceil(most / R)), pit = CW / (2 * C), HB = ((R - 1) * TALL + 1) * pit;      // 两组插着坐，所以是 2C 列，最少 16 列（人很少时点不会大得离谱）。HB 这一块多高
        const need = s => [true, false].map(top => Math.max((top ? hi : lo) * s + HB / 2, ...H.map((h, j) => h.up !== top ? HB / 2 + (top ? SAY.down : SAY.up).room + ov[j] * s : 0)));
        let SD = (BOT - TOP) / (hi + lo); for (let i = 0; i < 900 && need(SD)[0] + need(SD)[1] > BOT - TOP; i++) SD *= .99; SD *= P.fill; return { R, C, pit, HB, SD, need: need(SD) };
      };
      let L0 = plan(R0); for (let R = R0; R >= R1; R--) { const q = plan(R); if (H.every(h => h.open || Math.abs(h.b) * q.SD > q.HB)) { L0 = q; break; } if (R === R1) L0 = q; }      // 说得准的那一半走开以后，要和黑的完全分开
      const { R, C, pit, HB, SD, need: [U0, D0] } = L0, rad = pit / 2 * P.r, YL = TOP + U0 + (BOT - TOP - U0 - D0) / 2, yOf = v => YL - v * SD, OV = ov.map(v => v * SD);

      // ---------- 字：在十档里挑放得下的那一档，放不下就说 ----------
      const wide = (s, z, f, w) => { S.g.font = GW.font(f, z, w); return S.g.measureText(s).width; }, fit = (what, room, W) => [40, 34, 28].find(z => W(z) <= room) || stop(`${what}太长，缩到 28 号还放不下，请改短`);
      const ZN = H.map(h => fit(`「${h.name}」`, CW, z => wide(h.name, z, 'serif', 500))), ZT = fit(`「${D.has}」`, CW, z => wide(D.has, z, 'serif', 500)), TW = wide(D.has, ZT, 'serif', 500), ONE = `一个点＝${per} ${mw}`;
      const ZH = fit(`最上面一行（「${D.who}」和「${D.has}」）`, X1 - X0 - 190 - wide(ONE, 40, 'sans'), z => wide(fmt(all) + fmt(got), 96, 'serif', 300) + 28 + wide(mw + D.who + mw + D.has, z, 'sans'));
      const HOW = [`${S.face === 'paper' ? '黑' : '白'}点＝${D.none || `没${D.has}`}`, D.what ? `比的是${D.what}` : '', `竖条＝${D.level || '95%'} 区间`]; if ([D.from, ...HOW].reduce((a, q) => a + (q ? wide(q, 22, 'sans') + 40 : 0), 0) > X1 - X0) stop('最底下一行放不下，请把 from、none 或 what 改短');
      if (Math.max(...H.flatMap(h => h.ci).map(v => wide(signed(v), 28, 'mono'))) > 122) stop('区间两头的数太长，请换一个大一点的单位');

      // ---------- 点：每一个有两个位子，大点阵里一个，线上一个 ----------
      const G0 = GW.grid(Math.max(...cnt.map(c => c[0] + c[1])), { w: 864, h: FIELD.h }), G = { p: G0.cw, rows: G0.rows, cols: G0.cols }, big = G.p * .325, PT = [];
      const cx = (h, g, c) => (h ? X1 - CW : X0) + (2 * c + g + .5) * pit;                                                          // g：0 没拿到，1 拿到。一列隔一列
      const cols = H.map((_, j) => [0, 1].map(g => Math.ceil(cnt[j][g] / R))), first = (j, g) => j ? 0 : C - cols[j][g];                         // 两半都挨着中间排：人数不一样多时，空出来的在外边，指针才接得上
      H.forEach((h, j) => {
        // 两组打散坐进大点阵：各自匀着排，再各抖一下，不会扎堆
        const L = [0, 1].flatMap(g => Array.from({ length: cnt[j][g] }, (_, k) => ({ j, g, k, key: (k + rng()) / cnt[j][g], s: Math.sqrt(Math.min(1, h.n[g] / per - k)) }))).sort((a, b) => a.key - b.key);      // s：最后一个不满 per 个人，就按人数把面积画小
        const y0 = FIELD.y + (FIELD.h - G.rows * G.p) / 2;
        L.forEach((p, i) => { const gc = Math.floor(i / G.rows); p.gx = X0 + j * 864 + (864 - G.cols * G.p) / 2 + ((j ? gc : G.cols - 1 - gc) + .5) * G.p; p.gy = y0 + (i % G.rows + .5) * G.p; p.c = first(j, p.g) + Math.floor(p.k / R); p.lx = cx(j, p.g, p.c); p.dy = (p.k % R - (R - 1) / 2) * pit * TALL; p.lag = (j ? p.c : C - 1 - p.c) / Math.max(1, C - 1) * LAG; PT.push(p); });
      });
      // 开头那一个：最靠近正中、后来会拿到的那一个
      const off = p => Math.hypot(p.gx - MID, p.gy - 540), one = PT.filter(p => p.g).sort((a, b) => off(a) - off(b))[0];
      PT.slice().sort((a, b) => Math.hypot(a.gx - one.gx, a.gy - one.gy) - Math.hypot(b.gx - one.gx, b.gy - one.gy)).forEach((p, i) => { p.near = i / PT.length; });
      const RED = PT.filter(p => p.g && p !== one).map(p => [rng(), p]).sort((a, b) => a[0] - b[0]).map(q => q[1]); RED.forEach((p, i) => { p.turn = 1500 + 2000 * few((i + 1) / RED.length); }); one.turn = 600;            // 先红一个，停一下，再红一大片
      const road = PT.map(p => Math.hypot(p.lx - p.gx, YL + p.dy - p.gy)), RMAX = Math.max(...road); PT.forEach((p, i) => { p.go = 1000 + 1500 * Math.sqrt(road[i] / RMAX); });                                                       // 路远的走得久

      // ---------- 每一拍的时刻 ----------
      const T0 = { grow: 600, pull: 1500, back: 4600, word: 5900, end: 7400 }, T1 = { word: 3300, end: 4800 }, T2 = { line: 2300, name: 2700, end: 4300 };
      const walk = H.map(h => Math.max(900, Math.abs(h.b) * SD / P.v * 1000)), gone = walk.map(w => WAIT + w + LAG);
      // 画区间：那一块人自己走到最远的两头，走过的地方留下一根。先往外、再往零这边，最后回来
      const pace = 190 * Math.sqrt(P.v / 80), legs = H.map(h => { const a = h.up ? h.ci[1] : h.ci[0], z = h.up ? h.ci[0] : h.ci[1], L = (p, q) => Math.max(650, Math.abs(p - q) * SD / pace * 1000); return { a, z, d: [L(h.b, a), L(a, z), L(z, h.b)] }; });
      const HOLD = [250, 1000];                                                                                                    // 在远的那头停一下。在靠近零的那头停久一点，这里才看得出有没有碰到线
      let at = 1200; const keys = H.map((h, j) => { const { a, z, d } = legs[j], k = [[at, h.b], [at + d[0], a], [at + d[0] + HOLD[0], a], [at + d[0] + HOLD[0] + d[1], z], [at + d[0] + HOLD[0] + d[1] + HOLD[1], z], [at + d[0] + HOLD[0] + d[1] + HOLD[1] + d[2], h.b]]; at = k[5][0] + 500; return k; });
      const along = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return lerp(K[i - 1][1], K[i][1], run((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]), RUN)); return K[K.length - 1][1]; };
      const beats = [
        { ms: T0.end, zh: '从一个人退到所有人' },
        { ms: T1.end, zh: got * 2 === all ? `一半${D.has}` : `${fmt(got)} ${mw}${D.has}` },
        { ms: T2.end, zh: '分成两半，站到同一条线上' },
        { ms: gone[0] + 1300, zh: H[0].name, loop: H[0].open },
        { ms: gone[1] + 1300, zh: H[1].name, loop: H.some(h => h.open) },
        { ms: at + 700, zh: '两边的区间', loop: H.some(h => h.open) },
      ];

      // 飘到哪（效应的单位）：w 在 −1 到 1 之间，正好对上区间的低、当中、高
      const float = (h, w) => { const a = (h.ci[1] - h.ci[0]) / 2, m = (h.ci[1] + h.ci[0]) / 2; return h.b + w * a + w * w * (m - h.b); };
      const swing = t => t > 0 ? wander(t / 1000 / P.lap) * smooth(0, 3000, t) : 0;
      // 第 b 拍第 t 毫秒，第 j 半的第 c 列走到哪，hol：空了几分
      function where(b, t, from, j, lag) {
        const h = H[j], me = 3 + j; if (b < me) return [0, 0];
        if (b === me) { const u = run(seg(t, WAIT + lag, WAIT + lag + walk[j]), RUN), w = h.open ? SWAY * swing(t - beats[b].ms) : 0; return [t > beats[b].ms ? float(h, w) : h.b * u, h.open ? smooth(WAIT, WAIT + walk[j] * .6, t) : 0]; }
        const late = h.open ? float(h, (b < 5 ? SWAY : P.drift) * swing(t - beats[b].ms)) : h.b, now = b < 5 || t > beats[5].ms ? late : along(keys[j], t); if (t >= BACK) return [now, +h.open];
        const [v, o] = where(b - 1, from, beats[b - 2].ms, j, lag), k = 1 - smooth(0, BACK, t); return [now + (v - h.b) * k, +h.open + (o - +h.open) * k];                              // 上一拍停在哪（在飘，或者没走完就按了），先用一秒接过来
      }

      // ---------- 画 ----------
      const pen = (x, y, r, c, hol) => { if (hol <= 0) return M.dot(x, y, r, 1, c); const w = lerp(r, Math.max(1.8, r * .42), hol); M.ring(x, y, r - w / 2, w, 1, c); };          // 空心＝同样大的圈，肚子慢慢掏空
      const turned = (p, t1) => p.g ? smooth(0, FLIP, t1 - p.turn) : 0, puff = q => 1 + .16 * Math.sin(Math.PI * q);                       // 红了几分。变的那一下微微一胀
      const tint = q => q <= 0 ? col.fg : q >= 1 ? col.hot : GW.mix(col.fg, col.hot, q);
      function field(t0, t1) {                                                                                                      // 第 0、1 拍：大点阵
        const u = run(seg(t0, T0.pull, T0.pull + T0.back), .4), k = BIG / big, c = zoom({ x: one.gx, y: one.gy, w: 1920 / k }, { x: 960, y: 540, w: 1920 })(u), V = view(c);
        for (const p of PT) {
          const s = p === one ? ease(seg(t0, 0, T0.grow)) : ease(seg(t0, T0.pull + 500 + 2500 * p.near, T0.pull + 1300 + 2500 * p.near)); if (s <= 0) continue;
          const q = turned(p, t1), x = V.X(p.gx), y = V.Y(p.gy), r = big * V.k * p.s * s * puff(q); if (x < -r || x > 1920 + r || y < -r || y > 1080 + r) continue;
          M.dot(x, y, r, 1, tint(q));
        }
      }
      function rows(b, t, from) {                                                                                                    // 第 2 拍起：站在线上
        const t2 = b === 2 ? t : b === 3 ? from + adv(t) : 1e9, t1 = b === 2 ? from + adv(t) : 1e9, u0 = ease(seg(t2, T2.line, T2.line + 1100));
        M.line(MID - (MID - X0) * u0, YL, MID + (X1 - MID) * u0, YL, 2, u0 > 0 ? 1 : 0, b === 5 ? GW.mix(col.line, col.sub, smooth(0, 700, t)) : col.line);                         // 那条线：零，没差别
        const at = H.map((_, j) => Array.from({ length: C }, (_, c) => where(b, t, from, j, (j ? c : C - 1 - c) / Math.max(1, C - 1) * LAG)));
        if (P.thread > 0) H.forEach((h, j) => { const c0 = first(j, 1); for (let c = c0; c < c0 + cols[j][1]; c++) { const d = at[j][c][0] * SD, L = Math.abs(d) - HB / 2 - 3; if (L > 0) M.line(cx(j, 1, c), YL, cx(j, 1, c), YL - Math.sign(d) * L, P.thread, .42 * smooth(0, 40, L), col.hot); } });      // 从空位牵到人
        for (const p of PT) {
          const u = ease(seg(t2, 200 + p.lag * .5, 200 + p.lag * .5 + p.go)), [v, hol] = p.g ? at[p.j][p.c] : [0, 0], q = turned(p, t1);
          pen(lerp(p.gx, p.lx, u), lerp(p.gy, YL + p.dy - v * SD, u), lerp(big, rad, u) * p.s * puff(q), tint(q), hol);
        }
      }
      function bars(t, from) {                                                                                                       // 两根区间，在正中并排站着，同一把尺
        H.forEach((h, j) => {
          const K = keys[j], [v] = where(5, t, from, j, 0), out = legs[j].a, back = legs[j].z, s = j ? 1 : -1, x = MID + s * BAR.x, on = smooth(K[0][0] - 500, K[0][0], t); if (on <= 0) return;
          const t1 = K[1][0], t3 = K[3][0], done = t >= K[4][0], a = t >= t1 ? out : t > K[0][0] ? v : h.b, z = done || t >= t3 ? back : t > K[2][0] ? (h.up ? Math.min(h.b, v) : Math.max(h.b, v)) : h.b, y0 = Math.min(yOf(a), yOf(z)), y1 = Math.max(yOf(a), yOf(z));
          if (y1 - y0 > .5) h.open ? M.box(x - BAR.w / 2, y0, BAR.w, y1 - y0, Math.min(2.2, (y1 - y0) / 2), 1, col.hot) : M.rect(x - BAR.w / 2, y0, BAR.w, y1 - y0, 1, col.hot);
          M.line(MID + s * GUT / 2, yOf(v), lerp(MID + s * GUT / 2, x + s * BAR.w / 2, on), yOf(v), 2, on, col.hot);                      // 指针：这一块人的正当中，现在在尺子的哪一格
          const lab = (q, t0) => text(signed(q), s < 0 ? Math.min(x, MID - 10 - wide(signed(q), 28, 'mono') / 2) : Math.max(x, MID + 10 + wide(signed(q), 28, 'mono') / 2), yOf(q) + (q >= Math.max(...h.ci) ? -12 : 34), 28, { f: 'mono', al: 'mid', c: S.c.sub, halo: 4, a: smooth(t0, t0 + 400, t) }); lab(out, t1); lab(back, t3);
        });
      }
      function head(t0, t1, k = 1) {                                                                                                        // 一共多少人，多少人拿到了
        const w = num(fmt(all), `${mw}${D.who}`, X0, 150, 96, { unitSize: ZH, a: k * smooth(T0.word, T0.word + 700, t0) }); num(fmt(got), `${mw}${D.has}`, X0 + w + 90, 150, 96, { unitSize: ZH, c: S.c.hot, a: k * smooth(T1.word, T1.word + 700, t1) });
        text(ONE, X1, 150, 40, { al: 'right', c: S.c.sub, a: k * (smooth(300, 900, t0) * (1 - smooth(T0.pull, T0.pull + 500, t0)) + smooth(T0.word, T0.word + 700, t0)) });      // 点从字底下过的时候，字先让开
      }
      function names(b, t, from) {
        H.forEach((h, j) => {
          const x = j ? X1 - CW : X0, me = 3 + j, q = h.up ? SAY.up : SAY.down, s = h.up ? 1 : -1, yn = YL + s * (HB / 2 + q.name + OV[j]), yv = YL + s * (HB / 2 + q.num + OV[j]);
          text(h.name, x, yn, ZN[j], { f: 'serif', w: 500, a: smooth(T2.name, T2.name + 600, b === 2 ? t : b === 3 ? from + adv(t) : 1e9) });
          if (b >= me) { const f = q => run(seg(q, WAIT, WAIT + walk[j]), RUN), u = b === me ? f(t) : b === me + 1 ? lerp(f(from), 1, smooth(0, BACK, t)) : 1; num(fmt(Math.abs(h.b) * u, dec), D.unit, x, yv, 96, { c: S.c.hot, pre: (h.open ? say[2] : '') + (h.up ? say[1] : say[0]) + ' ', a: smooth(WAIT - 300, WAIT + 300, b === me ? t : b === me + 1 ? from + adv(t) : 1e9) }); }
        });
        if (b >= 3) { const h = H[0], [v] = where(b, t, from, 0, LAG * (1 - 200 / CW)), y = yOf(h.up ? Math.max(0, v) : Math.min(0, v)) + (h.up ? 34 - TAG : TAG) + (h.up ? -HB / 2 : HB / 2); text(D.has, Math.max(X0, Math.min(X0 + first(0, 1) * 2 * pit, X0 + CW - TW)), y, ZT, { f: 'serif', w: 500, c: S.c.hot, a: smooth(WAIT, WAIT + 600, b === 3 ? t : b === 4 ? from + adv(t) : 1e9) }); }
      }
      return {
        beats,
        frame(b, t, from) {
          if (from == null) from = b ? beats[b - 1].ms : 0;
          const t0 = b === 0 ? t : b === 1 ? from + adv(t) : 1e9;
          if (b < 2) { field(t0, b ? t : 0); head(t0, b ? t : 0); }
          else { if (b === 5) bars(t, from); rows(b, t, from); if (b === 2) head(1e9, from + adv(t)); if (b === 3 && t < 340) head(1e9, 1e9, 1 - smooth(0, 340, t)); names(b, t, from); }
          let x = X0 + S.source(D.from, smooth(T0.word, T0.word + 700, t0)) + 40; if (b < 3) return;
          HOW.forEach((q, i) => { if (q && (i < 2 || b === 5)) x += text(q, x, GW.SAFE.base, GW.TYPE.source, { c: S.c.sub, a: i === 2 ? smooth(700, 1300, t) : smooth(WAIT, WAIT + 600, b === 3 ? t : b === 4 ? from + adv(t) : 1e9) }) + 40; });      // 怎么读：黑的是谁、比的是什么、竖条是什么
        },
        cues: b => [
          [[T0.grow, 'dot', { p: 10, v: .4 }], [T0.pull + 500, 'rain', { d: 2.6, n: PT.length, p0: 8, p1: 13, v: .22 }]],
          [[one.turn, 'dot', { p: 12, v: .45 }], [1500, 'rain', { d: 2.1, n: RED.length, p0: 6, p1: 6, v: .2 }]],
          [[300, 'brush', { d: 1.8, v: .25 }], [2500, 'wood', { p: 5, v: .25 }]],
          ...H.map((h, j) => [h.open ? [WAIT, 'swell', { d: walk[j] / 1000 + .4, p: 10, v: .2, pan: j - .5 }] : [gone[j], 'thud', { v: .5, pan: j - .5 }]]),      // 说得准的落地响一下。说不准的不落地
          keys.flatMap((K, j) => [[K[1][0], 'tick', { v: .4, pan: j ? .3 : -.3 }], [K[3][0], H[j].open ? 'bell' : 'tick', { p: 7, v: .3, d: 3, pan: j ? .3 : -.3 }]]),
        ][b] || [],
      };
    },
  });
})();
