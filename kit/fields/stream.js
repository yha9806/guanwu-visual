/* 河　每一刻流过多少，河就有多宽。
   一个点＝ per 个。屏上的亮点正好是「那个数 ÷ per」个，河的宽度和点数成正比，所以涨了多少，看宽窄就知道。
   先只有一个点（朱砂的，从头到尾都是它），然后一次一次开闸：新的水从左边冲进来，河宽一段，停住，写出日期和数。最后河暗下去，那一个点停住，水从它两边过。

   点怎么走（全是算式，不记上一帧）：
     停着看的时候，河分成一道一道，同一道里的点一样快、隔得差不多远。中间的道快，两边的道慢。谁在哪一道、道里谁先谁后，由 R2 数列定。
       道和道再怎么错开，两个点也撞不到一起，所以流多久都是匀的
     开闸的时候，每个点从「刚才在哪」冲到「这一段自己的位子」，多冲整整几圈。所以不管前一拍停了多久，冲完都坐回同一个位子
     流出右边的从左边再进来，一个不多一个不少 —— 点数正好，靠的就是这一条
   count(b, t)：第 b 拍第 t 毫秒屏上有几个点。每次排好以后自己先数一遍，和数据对不上就报错。台子外面用 台子.S.count(b, t) 叫它。 */
(function () {
  'use strict';
  const { clamp, lerp, smooth, out, r2, hash, fmt } = GW, cn = v => v < 1e4 ? [GW.asis(v), ''] : GW.cn(v);
  const W = GW.W, P2 = Math.PI * 2, mod = (x, m) => ((x % m) + m) % m;
  // ---------- 时间（毫秒） ----------
  const FIRST = 4200, ENTER = 1700;                // 第一拍多长。第一个点用多久从左边走进来
  const GATE = 250;                                // 按下去以后多久开闸：留一口气，眼睛先看到旧的
  const SHOW = .8, HOLD = 2100;                    // 水涨到八成写出新的数（那时已经看得出多宽）。写完停这么久再算这一拍放完
  const STOP = 1700, PICK = 4600;                  // 最后一拍：朱砂点用多久慢慢停住。这一拍多长
  const STAY = [.42, .82, .46];                    // 朱砂点停在屏宽的四成二到八成二之间，名字才放得下。停下来会在外面的，趁这一下顺水送到四成六
  // ---------- 河 ----------
  const NOSE = .25;                                // 水头至少占冲过的路的四分之一：河从窄到宽，不是一刀切
  const CY0 = 452, CY1 = 412;                      // 河的中线：细的时候在黑底当中，最宽的时候往上让，给下面的字留地方
  const BEND = [[2100, 78, .11, .6], [1130, 25, -.08, 2.1]];      // 河道的弯：[一个弯多长, 弯多大, 漂多快, 从哪起]。两个长度除不尽，看不出重复
  const CALM = .2;                                 // 最宽的时候弯只留两成，不然会出屏
  const RIPPLE = [[430, 7], [190, 2.6]];           // 水面的起伏：[一个浪多长, 多高]，都是像素
  const DEEP = 90;                                 // 半宽不到这么多像素的细河不起浪
  const STEP = 8, PAD = 480;                       // 中线和宽度每 8 像素算一次存成表，左边多算 480（尾巴会伸到屏外）
  // ---------- 点 ----------
  const RED = 0;                                   // 第 0 个点是朱砂的
  const REDX = .15;                                // 它第一次停在屏宽的一成半：一路往右走，到最后挑出它时还在画面里
  const ROOM = 22;                                 // 朱砂点四周让开多少像素：别的点绕过去，不会被它盖住，数才对得上
  const EYE = 52, LAG = 22;                        // 让开的那一片前后各伸 52 像素，中心比朱砂点落后 22：像水绕过一块石头，前面收得快，后面留给尾巴
  const LANE = .8;                                 // 道和道隔多开 ÷ 每个点平均占多宽。小了一道一道太密，大了像一串一串珠子
  const LOOSE = .5, STRAY = .5;                    // 坐得别太整齐：顺着河挪开的范围是间距的一半，横着是道宽的一半。再多，上下两道的点会碰到
  const LOOSEST = 1.2;                             // 点太少就不撑到最宽：平均每个点最多占 1.2 像素的河宽，不然散成一屏星星，看不出是河
  const MOST = 12000;                              // 一屏最多几个点。再多一帧就超过 10 毫秒
  const MESS = .12;                                // 新水冲进来时每个点快慢差一点，不排成一道一道
  const POINT = .62;                               // 水头有多尖：.5 接口处有硬折角，1 就尖成一根针
  const OPEN = 1400;                               // 刚开闸那一下，河口的喇叭有多长（像素，再乘水头那几成）：口子是慢慢张开的
  const TAG = 828;                                 // 挑出来的那个点，名字写在这一行（河的下面，大数的上面）
  const TAIL = .7;                                 // 尾巴最亮的地方有几成亮
  const FAINT = .38;                               // 挑出一个以后，别的点还剩几成亮（再暗就数不出了）

  GW.field('stream', {
    zh: '河', en: 'Stream', face: 'black',
    says: '每一刻流过多少：一个点代表同样多，数涨几倍，河就宽几倍',
    mark: '一个点代表同样多个，几个写在画面上', data: '{ items: [{ when, v, over }], unit, from }　unit 写「量词＋东西　范围」，中间空一个全角格。二到八项，照时间排。over 为真写「超过」。最大的一项 ÷ per 在 500 到 5,000 之间最好看，超过 12,000 会报错',
    nums: ['items.*.v'],
    params: {
      per: { v: 1e11, min: 5e10, max: 1e11, step: 5e10, zh: '一个点代表几个', u: '个', kind: 'data' },
      wide: { v: 640, min: 320, max: 660, step: 10, zh: '最宽的时候河有多宽', u: '像素', kind: 'look' },
      r: { v: 2.4, min: 1.6, max: 3.4, step: .1, zh: '点多大', u: '像素', kind: 'look' },
      tail: { v: 60, min: 0, max: 180, step: 5, zh: '尾巴多长', u: '像素', kind: 'look' },
      bend: { v: 1, min: 0, max: 1.6, step: .1, zh: '河道弯多大', u: '倍', kind: 'look' },
      dark: { v: .7, min: 0, max: .8, step: .05, zh: '水面明暗差多少', u: '', kind: 'look' },
      slow: { v: .35, min: 0, max: .6, step: .05, zh: '两边比中间慢多少（0—1，0 是一样快）', u: '', kind: 'look' },
      flow: { v: 48, min: 20, max: 100, step: 2, zh: '平常流多快', u: '像素每秒', kind: 'time' },
      surge: { v: 4200, min: 2600, max: 6500, step: 100, zh: '涨得最多的那一次冲多久', u: '毫秒', kind: 'time' },
    },
    notData: ['流多快、中间快两边慢', '点在河里坐哪一格（只为排得匀）', '河道的弯、水面的起伏和明暗', '点少的时候画得大一些，只为看得见', '朱砂点开闸时不跟着冲，挑出来以后停住，只为眼睛跟得住'],
    // 国家数据局陆续公布的五个数。每一句原文在哪，见 stream.md
    sample: () => ({
      items: [{ when: '2024 年初', v: 1e11 }, { when: '2025 年初', v: 1e12, over: true }, { when: '2025 年 6 月底', v: 3e13, over: true }, { when: '2025 年底', v: 1e14 }, { when: '2026 年 6 月', v: 5e14, over: true }],
      unit: '个 token　全国每天', from: '国家数据局，2025—2026 年。最后一个数由 21 财经 2026 年 12 月转引',
    }),
    build(S, P, D) {
      const stop = s => { throw new Error('河（stream）：' + s); }, { M, text, num, col } = S, IT = (D && D.items) || [], K = IT.length, per = P.per, V = P.flow / 1000;                                     // V：像素每毫秒
      const N = IT.map(d => Math.max(1, Math.round(d.v / per))), NMAX = Math.max(1, ...N), WIDE = Math.min(P.wide, NMAX * LOOSEST), exact = IT.every(d => Math.abs(d.v / per - Math.round(d.v / per)) < 1e-6);
      if (K < 2 || K > 8) stop(`items 要二到八项，现在是 ${K} 项`);
      IT.forEach((d, k) => { if (!(d.v > 0 && isFinite(d.v))) stop(`第 ${k + 1} 项的 v 要是大于 0 的数，现在是 ${d.v}`); if (!d.when) stop(`第 ${k + 1} 项没有写 when（什么时候）`); if (k && d.v < IT[k - 1].v) stop(`「${d.when}」比前一项小。这种画法只会涨，不会退，有涨有跌请画折线`); });
      const lo = IT[0].v, hi = IT[K - 1].v, fit = Math.min(2 * lo, Math.max(IT.every(d => Number.isInteger(d.v)) ? 1 : 0, GW.nice(hi / 3000))); if (hi / MOST > 2 * lo) stop(`「${IT[K - 1].when}」是「${IT[0].when}」的 ${fmt(hi / lo)} 倍，差得太远，一张画里放不下。去掉头一项，或者换尺阶（ladder）`);          // fit：一个点代表几个合适
      if (lo / per < .5) stop(`「${IT[0].when}」的 ${GW.asis(lo)} 还不到半个点，现在一个点代表 ${GW.asis(per)}。在 params 里写 per: ${fit}`);
      if (NMAX > MOST) stop(`最多的一次要画 ${fmt(NMAX)} 个点，超过 ${fmt(MOST)} 个画不下。在 params 里写 per: ${fit}`);
      const RUSH = 1.12 * W / (1 - P.slow);                                                            // 开闸一次中间冲多远：最慢的边上也要冲过整整一屏，左边才不会露空
      const ms = [], gate = [], dur = [], show = [], size = [], bend = [], dot = [], base = []; let clock = 0;
      for (let k = 0; k < K; k++) {
        const grow = (N[k] - (k ? N[k - 1] : 0)) / NMAX;
        gate[k] = k ? GATE : 0; dur[k] = k ? lerp(.55, 1, Math.sqrt(grow)) * P.surge : ENTER; show[k] = gate[k] + dur[k] * (k ? SHOW : .6); ms[k] = k ? show[k] + HOLD : FIRST;      // 涨得多的冲得久
        base[k] = clock; clock += ms[k];
        size[k] = WIDE / 2 * N[k] / NMAX;                                                            // 半宽，和点数成正比，不设最小值
        bend[k] = P.bend * lerp(1, CALM, N[k] / NMAX);
        dot[k] = P.r * lerp(2.6, 1, clamp(Math.log(N[k]) / Math.log(5000)));          // 点越少画得越大，到 5,000 个就是 r
      }
      const midY = k => lerp(CY0, CY1, N[k] / NMAX), dam = u => { u = clamp(u); return 1 - (1 - u) ** 3 * (1 + 3 * u); };          // 开闸：起得快，收得慢
      const G = new Uint8Array(NMAX); for (let i = 0, g = 0; i < NMAX; i++) { while (i >= N[g]) g++; G[i] = g; }          // 每个点第几次开闸进来的
      // ---------- 朱砂点：平常跟着流，开闸时让水从身边过去。停下来快到右边了，就趁开闸送它一程，绕回左边 ----------
      const seat = [REDX * W]; for (let k = 1; k < K; k++) { let x = seat[k - 1] + V * ms[k]; if (mod(x, W) > .84 * W || mod(x, W) < .1 * W) x += mod(.2 * W - x, W); seat[k] = x; }
      const went = (b, t) => smooth(gate[b], gate[b] + dur[b], t);
      // ---------- 每一段河里谁坐哪：u 顺着河的位子（像素），z 横着的位子（-1 上边，1 下边），p 快慢 ----------
      const SIT = N.map((n, k) => {
        const wide = Math.sqrt(W * 2 * size[k] / n) * LANE, L = 2 * Math.max(0, Math.round((2 * size[k] / wide - 1) / 2)) + 1, lanes = Array.from({ length: L }, () => []);          // L 几道：一定是单数，朱砂点走正中那一道
        const u = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n).fill(1); lanes[L >> 1].push([-1, 0, 0]);
        for (let i = 1; i < n; i++) { const [a, b] = r2(i), l = Math.min(L - 1, Math.floor(b * L)); lanes[l].push([a, i, b * L - l - .5]); }
        lanes.forEach((q, l) => {                                                                      // 一道里的点：照 R2 的先后排好，隔得一样远，再各自挪一点
          q.sort((a, b) => a[0] - b[0]); const c = (l + .5) / L * 2 - 1, gap = W / q.length, at = l === L >> 1 ? 0 : hash(l + 31 * k) * W;                    // c 这一道横着在哪。gap 点隔多远。at 每道从哪起头
          q.forEach(([, i, off], j) => { u[i] = mod(seat[k] + at + (j + (i ? LOOSE * (hash(i + 7) - .5) : 0)) * gap, W); z[i] = L === 1 ? 0 : c + (i ? off * STRAY * 2 / L : 0); p[i] = 1 - P.slow * c * c; });
        });
        return { u, z, p };
      });
      function red(b, t, from) {
        if (!b) return seat[0] - V * (ms[0] - t) - (seat[0] - V * ms[0] + 24) * (1 - out(t / ENTER));
        const was = red(b - 1, from, b > 1 ? ms[b - 2] : 0), go = mod(seat[b] - V * ms[b] - was, W); return was + (go > W - .01 ? 0 : go) * smooth(gate[b], gate[b] + dur[b], t) + V * t;
      }
      // 挑出它的那一拍：慢慢停下来，水从两边绕过去。前一拍讲多久都行，它总停在名字放得下的地方
      function hold(t, fr) {
        const was = K > 1 ? ms[K - 2] : 0, u = clamp(t / STOP), end = red(K - 1, fr + 1e6, was) - V * (1e6 - STOP / 2), e = mod(end, W) / W, far = e >= STAY[0] && e <= STAY[1] ? 0 : mod(STAY[2] * W - end, W);
        return red(K - 1, fr + t, was) - V * (t - STOP * (u - u ** 3 + u ** 4 / 2)) + far * smooth(0, STOP, t);
      }
      // ---------- 别的点。Q[i] 是沿河走到哪了：小于 0 还没进来，大于等于 0 就在屏上，画的时候除以屏宽取余数。Y[i] 是横着在哪（-1 到 1） ----------
      const memo = new Map(), Q = new Float64Array(NMAX), Y = new Float64Array(NMAX);
      function trip(b, from) {                                                                         // 这一次开闸，每个点从哪出发（A）、一共冲多远（R）
        const key = b + '|' + from; let m = memo.get(key); if (m) return m; const n = N[b], A = new Float64Array(n), R = new Float64Array(n), z0 = new Float64Array(n), { u, p, z } = SIT[b]; if (b) place(b - 1, from, b > 1 ? ms[b - 2] : 0, A, z0);
        for (let i = 0; i < n; i++) {
          const rush = p[i] * RUSH * (1 + (hash(i + 3) - .5) * MESS), home = u[i] - p[i] * V * ms[b];                                  // home：把停住时的位子倒推回这一拍开头
          if (G[i] === b) { A[i] = mod(home + p[i] * V * gate[b] - rush, W) - W - p[i] * V * gate[b]; R[i] = rush; z0[i] = z[i]; continue; }         // 新来的：在左边屏外排好队
          const need = mod(home - A[i], W), laps = Math.round((rush - need) / W + (hash(i) - .5) * .9); R[i] = need + W * Math.max(0, laps); while (A[i] + R[i] < 0) R[i] += W;      // 本来就在的：冲回自己的位子，多冲几整圈。几圈略有先后，免得中间和两边断开
        }
        m = { A, R, z0 }; if (memo.size > 12) memo.clear(); memo.set(key, m); return m;
      }
      function place(b, t, from, q, y) {
        const n = N[b], { u, p, z } = SIT[b]; if (t >= gate[b] + dur[b]) { for (let i = 0; i < n; i++) { q[i] = W + mod(u[i] + p[i] * V * (t - ms[b]), W); y[i] = z[i]; } return; }
        const { A, R, z0 } = trip(b, from), g = dam((t - gate[b]) / dur[b]), m = went(b, t); for (let i = 0; i < n; i++) { q[i] = A[i] + R[i] * g + p[i] * V * t; y[i] = z0[i] + (z[i] - z0[i]) * m; }
      }
      // ---------- 河的样子：水头走到哪，哪里就换成新的宽度 ----------
      const NX = Math.ceil((W + 2 * PAD) / STEP) + 2, half = new Float32Array(NX), mid = new Float32Array(NX);
      const LONG = Math.max(NOSE, P.slow), FRONT = Math.max(1.04 * RUSH, 1.02 * W / (1 - LONG));       // 中间快两边慢，新来的水本来就是一个舌头。河宽就照这个舌头长，水才不会挤成一团
      const reach = (b, t, x) => { if (!b) return 1; const f = FRONT * dam((t - gate[b]) / dur[b]); return smooth(0, 1, clamp((f - Math.max(0, x)) / (LONG * Math.max(OPEN, f))) ** POINT); };          // 这一段河已经换成新的宽度几分
      function banks(b, t, from, T0, T1, w) {                                                         // 填好两张表：每隔 8 像素，河的半宽和中线
        for (let j = 0; j < NX; j++) {
          const x = j * STEP - PAD, m = reach(b, t, x), m0 = b > 1 ? reach(b - 1, from, x) : 1, of = f => { const a = b > 1 ? lerp(f(b - 2), f(b - 1), m0) : f(Math.max(0, b - 1)); return lerp(a, f(b), m); };
          const curve = T => BEND.reduce((y, [L, a, v, o]) => y + a * Math.sin(P2 * x / L + o + v * T), 0); half[j] = of(k => size[k]); mid[j] = of(midY) + of(k => bend[k]) * (w < 1 ? lerp(curve(T0), curve(T1), w) : curve(T1));
        }
      }
      const wave = (x, s, T) => { const k = P2 / RIPPLE[0][0], a = k * x + 3.45 * s - 1.1 * T + 1.2 * Math.sin(P2 / 1100 * x + 2.2 * s + .3 * T); return RIPPLE[0][1] * Math.sin(a) + RIPPLE[1][1] * Math.sin(P2 / RIPPLE[1][0] * x - 8.2 * s - 1.9 * T); };
      // ---------- 这一刻的全部 ----------
      const F = { still: 0, b: 0, n: 0, T0: 0, T1: 0, w: 1, rx: 0, ry: 0 };
      function setup(b, t, from) {
        const pick = b === K, x = pick ? hold(t, from) : red(b, t, from); F.still = pick ? smooth(0, STOP, t) : 0; if (pick) { t += from; b = K - 1; from = b ? ms[b - 1] : 0; }              // 挑出一个那一拍，河照旧往下流
        F.b = b; F.t = t; F.from = from; F.n = N[b]; F.T1 = (base[b] + t) / 1000; F.T0 = b ? (base[b - 1] + from + t) / 1000 : F.T1; F.w = Math.abs(F.T0 - F.T1) < 1e-4 ? 1 : smooth(0, gate[b] + dur[b], t);      // 前一拍停久了，水面的起伏也趁开闸接回来
        place(b, t, from, Q, Y); banks(b, t, from, F.T0, F.T1, F.w);
        Q[RED] = x; F.rx = x < 0 ? x : mod(x, W); F.ry = 0; F.ry = yAt(F.rx, 0, 0); return F;
      }
      function yAt(x, s, away) {                                                                       // 河里横着第 s 道、横坐标 x 的地方有多高。away＝1 时绕开朱砂点
        const j = (x + PAD) / STEP, i = clamp(j | 0, 0, NX - 2), f = j - i, h = half[i] + (half[i + 1] - half[i]) * f, y0 = mid[i] + (mid[i + 1] - mid[i]) * f, k = Math.min(1, h / DEEP);
        const y = y0 + s * h + k * (F.w < 1 ? lerp(wave(x, s, F.T0), wave(x, s, F.T1), F.w) : wave(x, s, F.T1)); if (!away) return y;
        let dx = x - F.rx; if (Q[RED] >= W || F.rx > W / 2) dx -= W * Math.round(dx / W); if (dx > 3 * EYE || dx < -3 * EYE) return y; const c = yAt(x, 0, 0), dy = y - c, g = ROOM * Math.exp(-((dx + LAG * (1 - F.still)) ** 2) / (EYE * EYE)); return c + (s > 0 ? 1 : -1) * Math.sqrt(dy * dy + g * g);
      }
      function count(b, t, from) {                                                                     // 屏上此刻有几个点。用的就是画的时候那一套位置
        setup(b, t, from == null ? (b ? (b === K ? ms[K - 1] : ms[b - 1]) : 0) : from); let n = 0;
        for (let i = 0; i < F.n; i++) { if (Q[i] < 0) continue; const x = mod(Q[i], W), y = yAt(x, i === RED ? 0 : Y[i], i !== RED); if (x >= 0 && x < W && y > 0 && y < S.H) n++; } return n;
      }
      S.count = count;
      const bad = N.map((n, k) => [k, count(k, ms[k]), n]).filter(([, a, n]) => a !== n); if (bad.length) console.error('stream：屏上的点和数据对不上 ' + JSON.stringify(bad));
      // ---------- 画 ----------
      const name = k => IT[k].when, amount = k => { const [v, u] = cn(IT[k].v); return { v, u: u + (D.unit || ''), pre: IT[k].over ? '超过' : '' }; };
      const thing = (D.unit || '').split('　')[0], join = v => { const [n, u] = cn(v); return n + ' ' + u + thing; };                             // thing：单位的前一半，「个 token」
      // 点多大、冲得多快（像素每毫秒）：都从前一拍停下的那一刻接着变，半路按下去也不跳
      const fat = (b, t, from) => b ? lerp(fat(b - 1, from, b > 1 ? ms[b - 2] : 0), dot[b], went(b, t)) : dot[0];
      const rush = (b, t) => { if (!b) return 0; const u = clamp((t - gate[b]) / dur[b]); return RUSH / dur[b] * 12 * u * (1 - u) ** 2; }, left = (b, t, from) => b ? (rush(b - 1, from) + left(b - 1, from, b > 1 ? ms[b - 2] : 0)) * (1 - smooth(0, 400, t)) : 0;          // rush 这一次开闸有多快。left 前一次还没冲完、剩下的
      const shade = (x, s, T) => .5 + .5 * Math.sin(P2 * x / 560 + 2.6 * s - .22 * T + 1.5 * Math.sin(P2 * x / 1480 - 1.9 * s + .13 * T));          // 水面哪里暗：0 不暗，1 最暗
      function streak(x, y, s, L, R, a) {                                                             // 一条尾巴，几节短线接起来。绕过朱砂点的那一小片弯得急，多接几节
        const dx = Math.abs(x - F.rx), dy = Math.abs(y - F.ry), n = dx < 200 && dy < 60 ? clamp(Math.ceil(L / 12), 3, 12) : F.n > 6000 ? clamp(Math.ceil(L / 60), 2, 3) : clamp(Math.ceil(L / 34), 3, 6); let x0 = x, y0 = y;
        for (let k = 1; k <= n; k++) { const x1 = x - L * k / n, y1 = yAt(x1, s, 1); if (x1 < W && x0 > -4) M.line(x0, y0, x1, y1, R * .72, a * (1 - (k - 1) / n) ** 1.6, col.fg, R * .5, a * (1 - k / n) ** 1.6); x0 = x1; y0 = y1; }
      }
      function points(pick) {
        const b = F.b, R = fat(b, F.t, F.from), light = lerp(1, FAINT, pick), now = rush(b, F.t), old = left(b, F.t, F.from), p = SIT[b].p, p0 = b ? SIT[b - 1].p : p, had = b ? N[b - 1] : 0;
        const deep = P.dark * smooth(20, 200, half[NX >> 1]) * (1 - .6 * pick);
        for (let i = 1; i < F.n; i++) {
          const q = Q[i]; if (q < 0) continue; const x = mod(q, W), s = Y[i], y = yAt(x, s, 1), L = P.tail + 46 * (now * p[i] + (i < had ? old * p0[i] : 0)), one = Math.sqrt(P.tail / (L + 1e-6));                   // 尾巴变长就变淡，光还是那么多
          const lit = 1 - deep * (F.w < 1 ? lerp(shade(x, s, F.T0), shade(x, s, F.T1), F.w) : shade(x, s, F.T1));
          if (L > 2) { const a = TAIL * one * lit ** 2.2 * light; streak(x, y, s, L, R, a); if (x < L && q >= W) streak(x + W, yAt(x + W, s, 1), s, L, R, a); }          // 刚从右边出去的，尾巴还在右边留一截
          M.dot(x, y, R, light * (.4 + .6 * lit), col.fg);
        }
      }
      function hot(pick) {
        if (F.rx < -30) return; const b = F.b, R = lerp(fat(b, F.t, F.from) * .5 + 7.4, 13, pick), n = 40, L = 120 * (1 - F.still);
        for (const x of Q[RED] >= W && F.rx < L + R ? [F.rx, F.rx + W] : F.rx > W - R ? [F.rx - W, F.rx] : [F.rx]) {          // 正跨着左右两边的时候，两边都画
          if (L > 4) for (let k = n; k > 0; k--) { const a = x - L * k / n, c = x - L * (k - 1) / n, u = (1 - k / n) ** 1.5, v = (1 - (k - 1) / n) ** 1.5; M.line(a, yAt(a, 0, 0), c, yAt(c, 0, 0), R * (.3 + 1.1 * u), 1, GW.mix(col.bg, col.hot, v * .8), R * (.3 + 1.1 * v)); }        // 尾巴用实色调淡，不用透明：一节一节接起来才没有疙瘩。尾巴是走出来的，停住就没有了
          M.dot(x, yAt(x, 0, 0), R, 1, col.hot);
        }
      }
      const wide = (s, size, f = 'sans', w = 0) => { S.g.font = GW.font(f, size, w); return S.g.measureText(s).width; }, scale = `1 点${exact ? '＝' : '约 '}${join(per)}`, NAME = Math.max(...IT.map(d => wide(d.when, 48))), BIG = Math.max(...IT.map((d, k) => { const m = amount(k); return wide(m.v, 120, 'serif', 300) + wide(m.u + m.pre, 40) + 40; }));
      if (NAME + BIG > 1660) stop(`大数和名字一行放不下，把 when 或 unit 写短一点（现在一共 ${Math.round(NAME + BIG)} 像素，最多 1,660）`); if (wide(D.from || '', 22) + wide(scale, 28) > 1680) stop('出处太长，和「1 点＝…」一行放不下，写短一点');
      const words = (k, a) => { if (a <= 0) return; const m = amount(k); num(m.v, m.u, 96, 952, 120, { a, pre: m.pre }); text(name(k), 1824, 952, 48, { al: 'right', a }); };
      const seen = (k, t) => smooth(show[k], show[k] + 600, t);
      const beats = IT.map((d, k) => ({ ms: ms[k], zh: `${name(k)}，${N[k] === 1 ? '一个点' : fmt(N[k]) + ' 个点'}`, loop: true })); if (K > 1) beats.push({ ms: PICK, zh: '挑出一个点', loop: true });
      return {
        beats, count,
        frame(b, t, from) {
          const pick = b === K ? smooth(200, 1700, t) : 0; setup(b, t, from); points(pick); hot(pick);
          const intro = b ? Math.max(b > 1 ? 1 : smooth(600, 1500, from), smooth(0, 600, t)) : smooth(600, 1500, t); S.source(D.from, intro); if (b < K) text(scale, 1824, GW.SAFE.base, 28, { al: 'right', a: intro, c: S.c.sub });          // 最后一拍朱砂点的名字已经说了，这一行就不留
          if (b < K) { if (b) words(b - 1, seen(b - 1, from) * (1 - smooth(gate[b] + 500, gate[b] + 1000, t))); words(b, seen(b, t)); return; }
          const a = smooth(3100, 3800, t), alone = N[0] === 1, times = IT[K - 1].v / IT[0].v, show1 = +times.toFixed(times < 10 ? 1 : 0), near = IT[0].over || IT[K - 1].over || Math.abs(times - show1) > 1e-9;
          const tag = alone ? `${name(0)}　${amount(0).pre}${join(IT[0].v)}` : scale, w = wide(tag, 48), down = smooth(STOP - 100, STOP + 500, t), y0 = F.ry + 26;                                                 // 第一次就不止一个点的，朱砂点只能代表它自己
          M.line(F.rx, y0, F.rx, lerp(y0, TAG - 54, down), 2.2, .85 * smooth(STOP - 100, STOP + 100, t), col.hot);          // 一根细线从河里牵出来，字放在河外面，一个点也不挡
          text(tag, clamp(F.rx, 96 + w / 2, 1824 - w / 2), TAG, 48, { al: 'mid', a: smooth(STOP + 400, STOP + 1000, t), max: 1728 });
          alone ? num(fmt(show1, show1 % 1 ? 1 : 0), '倍', 96, 952, 120, { a, pre: near ? '约' : '' }) : num(fmt(NMAX), '点', 96, 952, 120, { a });
          text(name(K - 1), 1824, 952, 48, { al: 'right', a: Math.max(seen(K - 1, from), a) });
        },
        cues: b => b === K ? [[STOP, 'dot', { p: 12, v: .5 }]] : b === 0 ? [[ENTER * .6, 'dot', { p: 12, v: .4 }]] : [[gate[b], 'whoosh', { d: dur[b] / 1000, v: .16 + .2 * Math.sqrt(N[b] / NMAX) }], [gate[b] + dur[b] * .12, 'rain', { d: dur[b] * .7 / 1000, n: Math.min(2400, N[b] - N[b - 1]), p0: 8, p1: 13, v: .2 + .25 * Math.sqrt(N[b] / NMAX) }], [show[b], 'wood', { v: .25 }]],
      };
    },
  });
})();
