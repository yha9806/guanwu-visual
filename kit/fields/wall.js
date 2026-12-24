/* 数墙　几亿、几十亿个数，全在一面墙上。一镜推进去，推一万多倍，推到其中一个数。再退出来，把整面墙当成一块砖。
   不用着色器：屏上永远只画看得见的几千格。一格代表几个数，跟着镜头变，一级差 4 倍（边长差一倍）。
   一格在屏上长到 2Q 像素，就裂成四格：四个小格先和大格一样亮，缝从 0 长出来，再慢慢变成各自的亮度。所以没有接缝，也不闪。
   一格多亮＝它代表的那些数的均方根，过一条 Hill 曲线。一格最多抽 144 个数来估，抽哪几个由格子的编号定，回回一样。
   缝跟着格子一起长，曲线照屏上看得到的那一片定，所以裂开前后整屏一样亮。前一拍没放完就按下来，从那一刻的镜头接着走。
   红的只有一样东西：那个数在哪一格，哪一格就是红的。墙缩成一块砖，那块砖就是红的。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, run, hash, fmt } = GW, { ceil, floor, log2, min, max, round, sqrt, exp, abs, hypot, PI } = Math;
  const S3 = u => { u = clamp(u); return u * u * (3 - 2 * u); };

  // ---------- 版面（像素） ----------
  const LEFT = 96, TOP = 44, WIDE = 1728, TALL = 880;                     // 整面墙放在哪：左右顶着字的边线，底下给字留一条
  const BAND = 932;                                                       // 这一行往下只写字，推进去以后墙也不过这条线
  const CX = 960, CY = 466;                                               // 推到底的时候，那个数停在这里（上面那一块的正中）
  const ROW1 = 926, ROW2 = 972, BASE = 1016;                              // 三行字的基线。最底下一行是出处和大数
  // ---------- 分级 ----------
  const MOST = 6000;                                                      // 整面看的时候最多几格：再多一格就小过 15 像素，看不清也画不动
  const REST = 1.5;                                                       // 整面停着的时候，一格是最小格子 Q 的几倍：比裂完要的 1.48 大一点，停着时格子都是整的
  const SPLIT = .3, WAVE = .18;                                           // 一格裂成四格，要一边再长大三成（太快会看成闪一下）。离红格最远的晚一成八才裂，看着是从红格往外裂开
  const BORN = 1.2;                                                          // 一格在屏上长到 Q 的 1.2 倍前后，正在裂
  const PICK = 12;                                                        // 一格横竖各抽 12 个数，一共 144 个。不满 144 个的全算。抽 36 个试过，整面看有一层假的麻点
  const MID = .24, MEAN = .33, FLOOR = .07;                                // MID 居中的那一格大约几成亮。MEAN 每一级平均都这么亮，换级才不跳。FLOOR 有数的地方至少这么亮，不然像墙上缺了一块
  const OUTSIDE = .3;                                                     // 讲「原来的一格」的时候，这一格以外压到几成亮。再往里推就还原
  // ---------- 砖 ----------
  const FLAT = .3;                                                        // 一块砖几成亮：每块一样多，所以一样亮
  const BRICKS = 12000;                                                   // 砖最多画几块。再多就看不清一块了，这一拍不画，报错提醒换 ladder

  // 镜头的快慢：一段一段给速度（一秒放大几个一倍）。list 一段：[走到哪, 起步几秒, 巡航多快, 收步几秒, 收到多快, 到了慢慢走几秒]
  function trip(x0, list) {
    const K = [], stops = []; let t = 0, x = x0, v = 0;
    const add = (T, a, b) => { if (T <= 0) return; K.push([t, t + T, a, b, x]); x += T * (a + b) / 2; t += T; };
    for (const [to, r1, vc, r2, ve, dw = 0] of list) {
      const d = to - x, dir = Math.sign(d) || 1, need = c => r1 * (v + dir * c) / 2 + r2 * dir * (c + ve) / 2; let c = vc;
      if (abs(need(c)) > abs(d)) { let a = 0, b = vc; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; abs(need(m)) > abs(d) ? b = m : a = m; } c = max(a, .02); }      // 路太短，够不着巡航的速度，就慢一点
      add(r1, v, dir * c); add((abs(d) - abs(need(c))) / c, dir * c, dir * c); add(r2, dir * c, dir * ve); v = dir * ve; stops.push(t); add(dw, v, v);
    }
    return { T: t, stops, at(s) { if (s <= 0) return x0; for (const [a, b, p, q, y] of K) if (s < b) { const T = b - a, u = (s - a) / T; return y + T * (p * u + (q - p) * (u ** 3 - u ** 4 / 2)); } return x; } };
  }
  // 半路按了下一拍，镜头从当时的 x0 直接去 x1，最多走 T 秒（走得完就不赶，走不完就快一点）
  function reach(x0, x1, T, fast, r1, r2) { let a = fast, b = 40, G = trip(x0, [[x1, r1, a, r2, 0, 0]]); if (G.T <= T) return G; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; trip(x0, [[x1, r1, m, r2, 0, 0]]).T > T ? a = m : b = m; } return trip(x0, [[x1, r1, b, r2, 0, 0]]); }
  // 砖的先后：第一块在正中，右、下、左、上，往外绕
  function spiral(n) {
    const A = [[0, 0]], V = [[1, 0], [0, 1], [-1, 0], [0, -1]]; let x = 0, y = 0, k = 1, d = 0;
    while (A.length < n) { for (let r = 0; r < 2 && A.length < n; r++) { for (let i = 0; i < k && A.length < n; i++) { x += V[d][0]; y += V[d][1]; A.push([x, y]); } d = (d + 1) % 4; } k++; }
    return A;
  }

  // ---------- 数怎么排：先分成一大格一大格（一大格 4^top 个），大格从左到右、从上到下。大格里面，四个四个地排 ----------
  // 这样不管哪一级，一格里的数编号都是连着的：铺的先后就是编号的先后
  function layout(n) {
    let top = 0; while (n / 4 ** top > MOST) top++;
    const side = 2 ** top, per = 4 ** top, blocks = ceil(n / per); let q = 64; const rows = q => ceil(blocks / floor(WIDE / q)); while (q > 4 && rows(q) * q > TALL) q--;      // q：一大格几个像素，取整数，边才利
    const cols = min(blocks, floor(WIDE / q)), R = ceil(blocks / cols), spread = new Uint32Array(side); for (let i = 0; i < side; i++) { let s = 0; for (let b = 0; b < top; b++) if (i >> b & 1) s |= 1 << 2 * b; spread[i] = s; }
    return {
      n, top, side, per, blocks, q, cols, rows: R, W: cols * side, H: R * side, full: (floor(n / per / cols)) * side,             // full：到第几行为止一定是满的，下面才要逐个查有没有
      id(x, y) { const bx = floor(x / side), by = floor(y / side); return bx >= cols ? Infinity : (by * cols + bx) * per + (spread[x % side] + spread[y % side] * 2); },
      at(i) { const b = floor(i / per), r = i - b * per; let x = 0, y = 0; for (let k = 0; k < top; k++) { const v = floor(r / 4 ** k) % 4; x += (v & 1) << k; y += (v >> 1) << k; } return [(b % cols) * side + x, floor(b / cols) * side + y]; },
    };
  }

  GW.field('wall', {
    zh: '数墙', en: 'Wall of numbers', face: 'black',
    says: '多到没法想的一堆数，从一整面看到其中一个。再说另一堆有它几倍大',
    mark: '推到底，一格＝一个数。退远了，一格＝一片数（4 的几次方个，写在屏上）',
    data: '{ n, value(i, x, y) → 第 i 个数, one 盯哪一个（可省）, name, big, bigName, from }　n 从一百万到一万亿',
    nums: ['n', 'one', 'digits', 'big'],
    params: {
      n: { v: 1543714304, min: 5e8, max: 2e10, step: 1, zh: '一共多少个数', u: '个', kind: 'data' },
      big: { v: 2446182725504, min: 1e11, max: 5e12, step: 1, zh: '更大的那一样有多少个', u: '个', kind: 'data' },
      at: { v: .66, min: .05, max: .95, step: .01, zh: '盯的那个数在墙上从左到右的哪里（0—1，0 是最左）', u: '', kind: 'data' },
      gap: { v: 1, min: .5, max: 4, step: .25, zh: '格子之间的缝', u: '像素', kind: 'look' },
      hi: { v: .8, min: .5, max: .96, step: .02, zh: '亮的那些格子有多亮', u: '', kind: 'look' },
      near: { v: 384, min: 240, max: 420, step: 4, zh: '推到底，一个数多大', u: '像素', kind: 'look' },
      speed: { v: 1.7, min: 1.2, max: 2.4, step: .05, zh: '推近多快（数大就快）', u: '', kind: 'time' },
      lay: { v: 3400, min: 1600, max: 6000, step: 100, zh: '第一行以后，铺满要多久', u: '毫秒', kind: 'time' },
    },
    notData: ['示例的每个数都是按编号算出来的，只有个数是真的', '亮度只在同一级里比：每一级的曲线照那一级自己的数定，平均都调到三成三亮。镜头一动，同一格的亮度会跟着慢慢变', '一格超过 144 个数，只抽 144 个来估', '数在墙上怎么折行', '最后一格多半没装满，照样画成一整格（数字是准的）', '周围一圈砖只表示有这么多，里面是什么没有画', '铺的快慢', '格子之间的缝，和刚落下时亮一下'],
    // 示例：第 i 个数＝一个正态的随机数 × 那一行的大小 × 那一列的大小。行和列各有大小，是仿模型里的矩阵。数是编的
    sample(P, GW, rng) {
      const seed = floor(rng() * 1e9), n = round(P.n), strip = 2 ** round(log2(sqrt(2 * n) / 27)), tall = sqrt(n / 2);            // strip：竖着分成二十几条，每条宽几个数
      const nrm = k => { const a = hash(k), b = hash(k ^ 0x5bd1e995); return sqrt(-2 * Math.log(1 - a * .999999)) * Math.cos(2 * PI * b); }, mixk = (a, b, c) => Math.imul(a + 17, 73856093) ^ Math.imul(b + 5, 19349663) ^ Math.imul(c + 3, 83492791) ^ seed;
      const CUT = [.09, .17, .5, 1.01], TONE = [.34, -.2, .12, -.08];                                                             // 每条从上到下分四段，各段大小不同
      const memo = f => { const m = new Map(); return k => { let v = m.get(k); if (v === undefined) { v = f(k); if (m.size > 3e5) m.clear(); m.set(k, v); } return v; }; };
      const OCT = 14, row = memo(k => { const s = k % 512, y = floor(k / 512), part = CUT.findIndex(c => y / tall < c); let e = (TONE[part] || 0) + .14 * Math.sin(s * .31 + part * 2.1) + .09 * nrm(mixk(s, part, 91)); for (let o = 0; o < OCT; o++) e += (o < 9 ? .085 : .03) * nrm(mixk(s, floor(y / 2 ** o), o)); return exp(e); });      // 粗的细的起伏各加一点，推到哪一级都有纹理
      const col = memo(x => { let e = 0; for (let o = 0; o < OCT - 3; o++) e += (o < 9 ? .06 : .03) * nrm(mixk(floor(x / 2 ** o), 7, o + 40)); return exp(e); });
      const real = n === 1543714304, realBig = P.big === 2446182725504;                                                       // 个数一改，就不再是那两个模型了，名字和出处跟着撤掉
      return { n, value: (i, x, y) => .026 * row(y * 512 + floor(x / strip)) * col(x) * nrm((i % 4294967296) ^ Math.imul(floor(i / 4294967296), 2654435761) ^ seed), name: real ? 'Qwen2.5-1.5B' : '', big: P.big, bigName: real && realBig ? 'Qwen3.8-2.4T-A95B' : '', from: !real ? '示例数据' : realBig ? '个数：Qwen 权重文件，Hugging Face，2024、2026　数值：示例数据' : '1,543,714,304：Qwen 权重文件，Hugging Face，2024　其余：示例数据' };
    },

    build(S, P, D) {
      const { M, text, num, col, g } = S, N = round(D.n == null ? P.n : D.n), stop = w => { throw new Error('数墙（wall）：' + w); };
      if (!(N >= 1e6 && N <= 1e12)) stop(`n 要在一百万到一万亿之间，现在是 ${D.n}。少的一格一个直接画得下，用 disc`); if (typeof D.value !== 'function') stop('少了 value：(i, x, y) → 第 i 个数'); if (D.one != null && !(D.one >= 0 && D.one < N)) stop(`one 从 0 数起，最大 ${N - 1}，现在是 ${D.one}`);
      const L0 = layout(N), { top, side, per, cols, q: Q0 } = L0, value = D.value, digits = D.digits == null ? 4 : D.digits;
      const Q = Q0 / REST, LMAX = ceil(log2(max(L0.W, L0.H))), has = (x, y) => x < L0.W && (y < L0.full || L0.id(x, y) < N);
      const val = (x, y) => value(L0.id(x, y), x, y);
      // ---------- 盯哪一个：没指定，就在墙上 (at, 三成六) 那里 64×64 个数里挑最大的 ----------
      let tx, ty; if (D.one != null) [tx, ty] = L0.at(clamp(round(D.one), 0, N - 1)); else { const x0 = floor(P.at * (L0.W - 64)), y0 = floor(.36 * L0.H); let m = -1; for (let y = y0; y < y0 + 64; y++) for (let x = x0; x < x0 + 64; x++) { const v = has(x, y) ? abs(val(x, y)) : -1; if (v !== v) stop(`value 给不出第 ${L0.id(x, y)} 个数`); if (v > m) { m = v; tx = x; ty = y; } } }
      if (!Number.isFinite(val(tx, ty))) stop(`value 给不出第 ${L0.id(tx, ty)} 个数`);
      const TX = tx + .5, TY = ty + .5, TID = L0.id(tx, ty), BX = (floor(tx / side) + .5) * side, BY = (floor(ty / side) + .5) * side;      // BX、BY：它所在的那一大格的正中

      // ---------- 一格的亮度：抽几个数 → 均方根 → Hill 曲线。算过的记着 ----------
      function rms(L, cx, cy) {
        const w = 2 ** L, k = min(w, PICK); let s = 0, m = 0; for (let j = 0; j < k; j++) { const y = cy * w + (w <= PICK ? j : floor((j + hash(cy * 64 + j ^ L << 24)) / k * w)); if (y >= L0.H) continue; for (let i = 0; i < k; i++) { const x = cx * w + (w <= PICK ? i : floor((i + hash(cx * 64 + i + 7919 ^ L << 24)) / k * w)); if (!has(x, y)) continue; const v = val(x, y); s += v * v; m++; } }
        return m ? sqrt(s / m) : -1;
      }
      const LV = [];
      function level(L) {                                                                          // 第 L 级：一格边长 2^L 个数。只留红格周围、镜头看得到的那一片
        if (LV[L]) return LV[L]; const w = 2 ** L, nx = ceil(L0.W / w), ny = ceil(L0.H / w), cx = floor(tx / w), cy = floor(ty / w), hx = ceil(1920 / Q) + 4, hy = ceil(1080 / Q) + 4, x0 = max(0, cx - hx), y0 = max(0, cy - hy), W = min(nx, cx + hx) - x0, H = min(ny, cy + hy) - y0;
        return LV[L] = { L, w, nx, ny, x0, y0, W, H, E: [], T: new Float32Array(W * H).fill(-2) };
      }
      const cellRms = (V, cx, cy) => { const i = cx - V.x0, j = cy - V.y0; if (i < 0 || j < 0 || i >= V.W || j >= V.H) return -1; const k = j * V.W + i; let r = V.T[k]; if (r === -2) r = V.T[k] = rms(V.L, cx, cy); return r; };
      // 一级的曲线照屏上看得到的那一片定，定两条：刚裂出来时看得到的那一片（e＝0）、快要裂开时看得到的那一片（e＝1），中间跟着镜头慢慢换。裂的那一刻大格小格看的是同一片，平均都是 MEAN，所以不会忽明忽暗
      // 多陡：居中的 MID 亮、最大的半成从 hi 亮起。推近了数和数差得多，曲线自己变缓，整面看差得少，自己变陡。半亮点 c：对分着试，试到平均正好 MEAN
      function curve(V, e) {
        if (V.E[e]) return V.E[e]; const s = BORN * Q * 2 ** e / V.w, [x, y] = inAt(log2(s)), cut = (v, n) => clamp(v / V.w, 0, n), a0 = cut(TX - x / s, V.nx), a1 = cut(TX + (1920 - x) / s, V.nx), b0 = cut(TY - y / s, V.ny), b1 = cut(TY + (BAND - y) / s, V.ny), A = [];
        for (let k = 0; k < 900; k++) { const [a, b] = GW.r2(k), r = cellRms(V, min(V.nx - 1, floor(lerp(a0, a1, a))), min(V.ny - 1, floor(lerp(b0, b1, b)))); if (r >= 0) A.push(r); } if (!A.length) A.push(1); A.sort((a, b) => a - b);
        const p = u => max(1e-12, A[floor(u * (A.length - 1))]), logit = v => Math.log(v / (1 - v)), n = clamp((logit(P.hi) - logit(MID)) / max(1e-6, Math.log(p(.95) / p(.5))), .5, 16); let lo = p(0) / 9, hi = p(1) * 9; for (let i = 0; i < 40; i++) { const c = sqrt(lo * hi); let m = 0; for (const r of A) m += r > 0 ? 1 / (1 + (c / r) ** n) : 0; m / A.length > MEAN ? lo = c : hi = c; }
        return V.E[e] = [n, Math.log(sqrt(lo * hi))];
      }
      const hill = (V, q) => { const u = clamp(log2(q / (BORN * Q))), a = curve(V, 0), b = curve(V, 1); return [lerp(a[0], b[0], u), exp(lerp(a[1], b[1], u))]; };
      const tone = (V, K, cx, cy) => { const r = cellRms(V, cx, cy); return FLOOR + (1 - FLOOR) * (r <= 0 ? 0 : 1 / (1 + (K[1] / r) ** K[0])); };

      // ---------- 画墙 ----------
      const C = [0, 0, 0], ink = v => { for (let i = 0; i < 3; i++) C[i] = lerp(col.bg[i], col.fg[i], v); return C; };                 // 格子画成不透明的，叠一点边也不会更亮
      const lastX = ((L0.blocks - 1) % cols + 1) * side, lastY = (L0.rows - 1) * side;                                              // 最后一行只排到这里
      /* o：X 一个数占几像素（以 2 为底的对数）　x、y 那个数在屏上哪　lock 只画第几级（第 0 拍用）　born(第几大格) → 出来几毫秒了
            out 它那一大格以外压到几成　flat 各格的亮度抹平几分　mark 原来那一格描一道细边，多浓　brick 红格往整块砖长了几分 */
      function wall(o) {
        const s = 2 ** o.X, L = o.lock == null ? clamp(ceil(log2(Q / s) - 1e-9), 0, LMAX - 1) : o.lock, q = 2 ** L * s, V = level(L), U = o.lock == null ? level(L + 1) : null, KV = hill(V, U ? q : Q0), KU = U && hill(U, 2 * q), sx = x => o.x + (x - TX) * s, sy = y => o.y + (y - TY) * s, half = z => P.gap / 2 * min(z / Q0, 2), G = U ? half(q) : P.gap / 2, w = V.w, bot = o.y > BAND ? 1080 : min(1080, BAND + 2);
        const vx0 = max(0, floor((TX - o.x / s) / w)), vy0 = max(0, floor((TY - o.y / s) / w)), vx1 = min(V.nx - 1, floor((TX + (1920 - o.x) / s) / w)), vy1 = min(V.ny - 1, floor((TY + (bot - o.y) / s) / w));
        const edge = v => (min(v, L0.W)), out = o.out == null ? 1 : o.out, flat = o.flat || 0, bx = floor(tx / side), by = floor(ty / side);
        const put = (x0, y0, x1, y1, a, i0, j0, i1, j1) => {                                         // 一格，四边各让出多少。碰到最后一行就截到有数的地方
          const X0 = sx(x0) + i0, Y0 = sy(y0) + j0; let X1 = sx(edge(x1)) - i1, Y1 = sy(min(y1, L0.H)) - j1; ink(a);
          if (y1 > lastY && x1 > lastX) { if (y0 < lastY) { M.rect(X0, Y0, X1 - X0, sy(lastY) - G - Y0, 1, C); if (x0 < lastX) M.rect(X0, sy(lastY) - G, sx(lastX) - G - X0, Y1 - sy(lastY) + G, 1, C); return; } if (x0 >= lastX) return; X1 = sx(lastX) - G; }
          if (X1 > X0 && Y1 > Y0) M.rect(X0, Y0, X1 - X0, Y1 - Y0, 1, C);
        };
        const shade = (v, cx, cy, W) => { v = lerp(v, FLAT, flat); return out < 1 && W <= side && (floor((cx + .5) * W / side) !== bx || floor((cy + .5) * W / side) !== by) ? v * out : v; };
        if (!U) {                                                                                  // 第 0 拍：只有一级，一格一格出来
          for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++) { const k = y * cols + x, a = o.born(k); if (k >= L0.blocks || a <= 0) continue; const v = tone(V, KV, x, y), me = x === bx && y === by; if (!me) put(x * w, y * w, (x + 1) * w, (y + 1) * w, lerp(max(v, .92), v, smooth(60, 620, a)) * smooth(0, 60, a), G, G, G, G); else M.rect(sx(x * w) + G, sy(y * w) + G, q - 2 * G, q - 2 * G, smooth(0, 60, a), col.hot); }
          return;
        }
        for (let py = vy0 >> 1; py <= vy1 >> 1; py++) for (let px = vx0 >> 1; px <= vx1 >> 1; px++) {
          const far = min(1, hypot(sx((px * 2 + 1) * w) - o.x, sy((py * 2 + 1) * w) - o.y) / 1100), a = smooth(1 + WAVE * far, 1 + WAVE * far + SPLIT, q / Q), tp = a < 1 ? tone(U, KU, px, py) : 0;
          const O = lerp(half(2 * q), G, a); if (a <= 0) { put(px * 2 * w, py * 2 * w, (px + 1) * 2 * w, (py + 1) * 2 * w, shade(tp, px, py, 2 * w), O, O, O, O); continue; }
          const inn = G * a - .5 * max(0, 1 - 8 * a); for (let k = 0; k < 4; k++) { const x = px * 2 + (k & 1), y = py * 2 + (k >> 1); if (x >= V.nx || y >= V.ny) continue; const v = a < 1 ? lerp(tp, tone(V, KV, x, y), a) : tone(V, KV, x, y); put(x * w, y * w, (x + 1) * w, (y + 1) * w, shade(v, x, y, w), k & 1 ? inn : O, k >> 1 ? inn : O, k & 1 ? O : inn, k >> 1 ? O : inn); }
        }
        // 红格：从大格收到小格，收得和镜头推的一样快，所以在屏上一直是 2Q 那么大。整面停着的时候正好盖住一格
        const cx = floor(tx / w), cy = floor(ty / w), ax = floor(cx / 2) * 2, ay = floor(cy / 2) * 2, calm = 1 - smooth(0, .5, min(abs(o.X - X0), abs(o.X - XB))), u = lerp(clamp(2 - 2 * Q / q), 1, calm), big = o.brick || 0, F = (a, b, whole) => lerp(lerp(a, b, u), whole, big);
        const rx0 = F(ax * w, cx * w, 0), ry0 = F(ay * w, cy * w, 0), rx1 = F(min(L0.W, (ax + 2) * w), min(L0.W, (cx + 1) * w), L0.W), ry1 = F(min(L0.H, (ay + 2) * w), min(L0.H, (cy + 1) * w), L0.H), GR = G * (1 - big); M.rect(sx(rx0) + GR, sy(ry0) + GR, (rx1 - rx0) * s - 2 * GR, (ry1 - ry0) * s - 2 * GR, 1, col.hot);
        if (o.mark > 0) M.box(sx(BX - side / 2) - 1, sy(BY - side / 2) - 1, side * s + 2, side * s + 2, 2, o.mark, col.fg);
        if (s > 56) figures(o, s, sx, sy, vx0, vy0, vx1, vy1, V, KV);
        if (o.X > X0) M.rect(0, BAND, 1920, 1080 - BAND, 1, col.bg);
      }
      // ---------- 格子里的数：一格 56 像素开始出，110 像素出齐 ----------
      const say = v => { const a = abs(v).toFixed(digits); return (v < 0 && +a ? '−' : '') + a; }, WID = {}; g.font = GW.font('serif', 100); for (const c of '0123456789.−') WID[c] = g.measureText(c).width / 100; g.font = GW.font('serif', 100, 300); const FIG = 34 / P.near, WT = g.measureText(say(val(tx, ty))).width / 100, BIG = ([96, 64, 48, 40, 34].find(z => z * WT < P.near * .92) || 28) / P.near;      // 推到底，别的数字正好 34 号。红的那个 96 号，格子窄了、小数位多了就小一档，不出格
      function figures(o, s, sx, sy, x0, y0, x1, y1, V, KV) {
        const a = smooth(56, 110, s);                                                                // e：碰到画面边的数字淡掉，不露半个
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!has(x, y)) continue; const str = say(val(x, y)); if (x === tx && y === ty) { text(str, o.x, o.y + BIG * s * .35, BIG * s, { f: 'serif', w: 300, al: 'mid', a, c: S.c.bg }); continue; }
          const z = FIG * s, v = tone(V, KV, x, y); let w = 0; for (const c of str) w += WID[c] * z; let X = sx(x + .5) - w / 2; const Y = sy(y + .5), e = clamp(min(X, 1920 - X - w, Y - z * .5, BAND - Y - z * .5) / 24); if (e <= 0) continue; const c0 = v > .45 ? col.bg : col.fg; for (const c of str) { const d = WID[c] * z; M.glyph(c, X + d / 2, c === '.' ? Y + z * .33 : Y, z, a * e * (v > .45 ? .9 : .42 + .5 * v), c0, 'serif'); X += d; } }
      }

      // ---------- 镜头 ----------
      const s0 = Q0 / side, X0 = log2(s0), X1 = log2((BAND - 32) / side), X2 = log2(P.near), XB = X0 - 1;                // 整面、原来的一格占满上下、一个数、「1 块」（正好缩一半，格子还是整的）：各在哪个倍数
      const home = [LEFT + (WIDE - L0.W * s0) / 2 + TX * s0, TOP + TY * s0], off1 = [(TX - BX) * 2 ** X1, (TY - BY) * 2 ** X1];
      const IN = trip(X0, top > 2 ? [[X1, .9, P.speed, 1.1, .07, 1.3], [X2, .9, P.speed * 1.12, 2, 0, 0]] : [[X2, .9, P.speed, 2, 0, 0]]), GO = 400, T1 = GO + IN.stops[0] * 1000;
      const inAt = X => { const u = S3(seg(X, X0, X1)), v = S3(seg(X, X1, X1 + 3)); return [0, 1].map(k => lerp(lerp(home[k], (k ? CY : CX) + off1[k], u), k ? CY : CX, v)); };      // 先让原来的那一格居中，再让那个数居中
      const OUT = trip(X2, [[XB, 1.1, 2.6, 2, 0, 0]]), CB = [CX, 452];
      const outAt = X => { const z = 2 ** (X - X0), zb = 2 ** (XB - X0), f = z * ((1 + zb ** 4) / (1 + z ** 4)) ** .25, v = S3(seg(X, X0 + 3, X2)), c = lerp(CB[1], CY, v); return [CX + (TX - L0.W / 2) * s0 * f * (1 - v), c + (TY - L0.H / 2) * s0 * f * (1 - v)]; };      // 离得远，那个数不动。近了整面，墙往正中让

      // ---------- 第 0 拍：先给一格，再给一行，再给一面 ----------
      const A0 = 500, A1 = 1700, A2 = A1 + 3000, A3 = A2 + P.lay, ZOOM = 12;                                                      // 第一格出来，第二格起，第一行铺完，全部铺完，第一格一开始放大几倍
      const birth = new Float32Array(L0.blocks); for (let k = 1; k < L0.blocks; k++) { if (k < cols) { const u = Math.log(k + 1) / Math.log(cols); let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; run(m, .25) < u ? a = m : b = m; } birth[k] = A1 + (A2 - A1) * b; } else { const r = (k - cols + .5) / max(1, L0.blocks - cols); let a = 0, b = 1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; run(m, .3) < r ? a = m : b = m; } birth[k] = A2 + 150 + (A3 - A2 - 150) * b; } } birth[0] = A0;
      const born = t => { let a = 0, b = L0.blocks; while (a < b) { const m = (a + b) >> 1; birth[m] <= t ? a = m + 1 : b = m; } return a; };
      const pull = t => { const u = run(seg(t, A1, A2), .25), a = Math.log(ZOOM), b = (1 - u) * Math.log(cols); return exp(-Math.log(exp(-3 * a) + exp(-3 * b)) / 3); };      // 镜头跟着这一行退：最右边那一格一直在屏里

      // ---------- 砖 ----------
      const BIGN = D.big || 0, tooMany = BIGN / N > BRICKS, NB = tooMany ? 1 : max(1, round(BIGN / N)), about = NB * N === BIGN ? '' : '约', SP = spiral(NB), ext = k => { let a = 1e9, b = -1e9; for (const p of SP) { a = min(a, p[k]); b = max(b, p[k]); } return [a, b]; }, [ex, ey] = [ext(0), ext(1)], HW = L0.H / L0.W;
      const nx = ex[1] - ex[0] + 1, ny = ey[1] - ey[0] + 1, SEAM = max(2, round(.035 * min(1728 / nx, 836 / ny / HW))), whole = v => v > 12 ? floor(v) : v, PXI = whole(min(1728 / nx, (836 / ny - SEAM) / HW + SEAM, L0.W * 2 ** XB * .8)), BW = PXI - SEAM, PYI = BW * HW + SEAM, GX = SEAM / BW, X3 = log2(BW / L0.W), LAY = trip(XB, [[X3, 1, 1.05, 1.8, 0, 0]]), G3 = 400;      // SEAM 砖缝几像素。PXI、PYI 最后一块砖连缝占多宽多高，横着取整数，缝才一样粗
      if (BIGN && !tooMany && BIGN < N * 1.5) console.error(`数墙：更大的那一样只有 ${(BIGN / N).toFixed(2)} 块，不到一块半，不画。big 要比 n 大几倍才看得出`);
      if (tooMany) console.error(`数墙：更大的那一样是 ${fmt(BIGN / N)} 块，超过 ${fmt(BRICKS)} 块画不下，换 ladder`);
      const CE = [round(CX - (ex[0] + ex[1]) / 2 * PXI - BW / 2) + BW / 2, CB[1] - (ey[0] + ey[1]) / 2 * PYI];
      const lays = go => { const bb = new Float32Array(NB), a = XB - .25, b = X3 + .02, T3 = G3 + go.T * 1000; bb[0] = -1e9; let i = 1; for (let t = 0; i < NB && t < T3; t += 2) { const n = NB ** clamp((a - go.at((t - G3) / 1000)) / (a - b)); while (i < NB && i + .5 < n) bb[i++] = t; } while (i < NB) bb[i++] = T3; return { go, bb, T3 }; };      // 块数跟着镜头退的倍数涨，镜头停下正好铺完
      const FULL = lays(LAY), T3 = FULL.T3, bb = FULL.bb, laid = (bb, t) => { let a = 0, b = NB; while (a < b) { const m = (a + b) >> 1; bb[m] <= t ? a = m + 1 : b = m; } return a; };

      // ---------- 前一拍没放完就按下来：从那一刻的镜头接着走。同一个 from 只算一次，算出来的只由 from 定 ----------
      const once = f => { let k = NaN, v; return x => x === k ? v : (k = x, v = f(x)); }, NEAR = X => top > 2 ? smooth(X1 - 2, X1 - .4, X) * (1 - smooth(X1 + .3, X1 + 2.3, X)) : 0, MARK = X => top > 2 ? smooth(X1 - 2.4, X1 - .8, X) * (1 - smooth(X1 + .1, X1 + .8, X)) : 0;
      const back = once(fr => { if (fr >= beats[1].ms) return { go: OUT, dx: 0, dy: 0, near: 0, mark: 0 }; const X = IN.at((fr - GO) / 1000), p = inAt(X), q = outAt(X); return { go: reach(X, XB, OUT.T, 2.6, 1.1, 2), dx: p[0] - q[0], dy: p[1] - q[1], near: NEAR(X), mark: MARK(X) }; });
      const out3 = once(fr => fr >= beats[2].ms ? FULL : lays(reach(OUT.at((fr - 500) / 1000), X3, LAY.T, 1.05, 1, 1.8)));
      const late = fr => 700 + 1500 * (1 - fr / beats[0].ms);                                          // 墙没铺完就按下来：先用 0.7—2.2 秒铺完（剩得越多越久），再推进去

      // ---------- 字 ----------
      const sub = { c: S.c.sub }, wide = (t, z, f) => { g.font = GW.font(f || 'sans', z, f ? 300 : 0); return g.measureText(t).width; }, fit = (t, z, w) => { t = String(t || ''); if (wide(t, z) <= w) return t; while (t && wide(t + '…', z) > w) t = t.slice(0, -1); return t.trimEnd() + '…'; }, cell = L => `一格＝${fmt(4 ** L)} 个数`, right = (v, u, a = 1, pre = '') => num(v, u, 1824, BASE, 96, { al: 'right', a, unitSize: 34, pre });
      const FREE = 1824 - wide(fmt(N), 96, 'serif') - 130 - 96, src = fit(D.from, 22, FREE), from = a => S.source(src, a), nm = fit(D.name, 34, min(620, FREE) - wide('　' + cell(top), 34)), head = nm ? nm + '　' : '';      // 名字、出处太长就截短，不压到右边的大数
      const lab = X => clamp(ceil(log2(Q / 2 ** X) - 1e-9), 0, LMAX - 1);                           // 屏上这一刻是第几级
      const say1 = (pre, name, v) => { const rest = ` 的 ${fmt(v)} 个数`, n = fit(name, 34, 1240 - wide(pre + rest, 34)); return n ? pre + n + rest : `${pre || '一共 '}${fmt(v)} 个数`; }, L1 = say1('1 块＝', D.name, N), L2 = say1('', D.bigName, BIGN), line1 = a => text(L1, 96, ROW1, 34, { ...sub, a });
      const beats = [{ ms: A3 + 1300, zh: '一格，一行，一面' }, { ms: round(GO + IN.T * 1000 + 900), zh: '推进去，推到一个数' }, { ms: round(500 + OUT.T * 1000 + 900), zh: '退出来，整面是一块' }]; if (NB > 1) beats.push({ ms: round(T3 + 1700), zh: '更大的那一样有多少块' });
      const lay0 = (t, big) => {                                                                       // 第 0 拍的画面。第 1 拍补铺的时候也用它。big：右下的大数多浓
        const z = pull(t), X = X0 + log2(z), s = 2 ** X, x0 = LEFT + (WIDE - L0.W * s0) / 2; wall({ X, x: x0 + TX * s, y: TOP + TY * s, lock: top, born: i => t - birth[i] });
        const a = smooth(A0 + 200, A0 + 700, t); text(head + cell(top), 96, ROW2, 34, { ...sub, a }); from(a); right(fmt(min(N, born(t) * per)), '个数', big * smooth(A0, A0 + 400, t));
      };
      return {
        beats,
        frame(b, t, fr) {
          if (fr == null) fr = b ? beats[b - 1].ms : 0; const full = b ? beats[b - 1].ms : 0, cut = fr < full;      // cut：前一拍没放完
          if (b === 0) return lay0(t, 1);
          if (b === 1) {
            if (cut) { const w = late(fr); if (t < w) return lay0(lerp(fr, full, S3(t / w)), 1 - smooth(w - 300, w, t)); t = (t - w) * beats[1].ms / (beats[1].ms - w); }
            const X = IN.at((t - GO) / 1000), [x, y] = inAt(X), one = smooth(T1 - 500, T1, t) * (1 - smooth(X1 + .15, X1 + .7, X)); wall({ X, x, y, out: lerp(1, OUTSIDE, NEAR(X)), mark: MARK(X) });
            const end = smooth(beats[1].ms - 1500, beats[1].ms - 800, t); text(head + cell(lab(X)), 96, ROW2, 34, sub); from(1); right(fmt(round(2 ** (X - X0))), '倍', smooth(340, 700, t), '放大'); if (top > 2) text(`原来的一格＝${fmt(per)} 个数`, CX, ROW2, 34, { al: 'mid', a: one }); text(`第 ${fmt(TID + 1)} 个`, CX, ROW2, 34, { al: 'mid', a: end });
          }
          if (b === 2) {
            const B = back(fr), X = B.go.at((t - 500) / 1000), [x, y] = outAt(X), k = 1 - S3(t / 1800), e = 500 + B.go.T * 1000, a = smooth(e - 600, e, t); wall({ X, x: x + B.dx * k, y: y + B.dy * k, out: lerp(1, OUTSIDE, B.near * k), mark: B.mark * (1 - smooth(0, 600, t)) });
            from(1); text(head + cell(lab(X)), 96, ROW2, 34, { ...sub, a: 1 - a }); line1(a); right('1', '块', a);
          }
          if (b === 3) {
            const B = out3(fr), bb = B.bb, X = B.go.at((t - G3) / 1000), w = L0.W * 2 ** X, gone = (X - XB) / (X3 - XB), u = S3(gone), cx = lerp(CB[0], CE[0], u), cy = lerp(CB[1], CE[1], u), h = w * HW, dx = w * (1 + GX), dy = h + w * GX, born0 = lerp(.54, .42, smooth(80, 420, w));      // born0：刚落下的砖多亮。只比落定的亮一点：再亮就成了一圈白框，比红砖还抢眼
            for (let i = NB - 1; i > 0; i--) { const a = t - bb[i]; if (a <= 0) continue; const x = cx + SP[i][0] * dx - w / 2, y = cy + SP[i][1] * dy - h / 2; if (x > 1920 || y > 1080 || x + w < 0 || y + h < 0) continue; ink(lerp(born0, FLAT, smooth(0, 520, a)) * smooth(0, 90, a)); M.rect(x, y, w, h, 1, C); }
            const p = X > XB ? outAt(X) : [cx + (TX - L0.W / 2) * 2 ** X, cy + (TY - L0.H / 2) * 2 ** X]; wall({ X, x: p[0], y: p[1], flat: smooth(0, .36, gone), brick: smooth(.27, .9, gone) });
            const k = laid(bb, t), a = smooth(B.T3 + 100, B.T3 + 800, t); from(1); const e2 = 500 + OUT.T * 1000, fade = cut ? max(smooth(e2 - 600, e2, fr), smooth(0, 340, t) * (1 - smooth(XB + .2, XB + .6, X))) : 1; line1(fade); text(L2, 96, ROW2, 34, { a }); right(fmt(k), '块', fade, a > 0 ? about : '');
          }
        },
        cues: b => {
          if (b === 0) return [[A0, 'dot', { p: 8, v: .4 }], ...Array.from({ length: 8 }, (_, i) => [birth[min(L0.blocks - 1, i + 1)], 'dot', { p: 9 + i % 5, v: .25 }]), [A2 + 150, 'rain', { d: P.lay / 1000, n: min(2400, L0.blocks), p0: 9, p1: 14, v: .4 }], [A3 + 60, 'thud', { v: .3 }]];
          if (b === 1) { const r = [[GO, 'whoosh', { d: IN.stops[0], v: .28, up: true }]]; let L = lab(X0); for (let t = GO; t < beats[1].ms; t += 10) { const k = lab(IN.at((t - GO) / 1000)); if (k < L) { L = k; r.push([t, 'tick', { p: 8 + top - k, v: .3 }]); } } r.push([T1, 'wood', { p: 8, v: .35 }], [GO + IN.T * 1000 - 200, 'bell', { p: 10, v: .4, d: 5 }]); return r; }      // 裂一级，轻轻响一下
          if (b === 2) return [[500, 'whoosh', { d: OUT.T - .6, v: .3 }], [500 + OUT.T * 1000, 'wood', { p: 6, v: .4 }]];
          const r = []; let k = 1; for (; k < NB && (k < 2 || bb[k] - bb[k - 1] >= 100); k++) r.push([bb[k] + 80, 'wood', { p: 6 + k % 8, v: .26, pan: clamp(SP[k][0] * .25, -.8, .8) }]); if (k < NB) r.push([bb[k] + 80, 'rain', { d: max(.3, (bb[NB - 1] - bb[k]) / 1000), n: min(2400, NB - k), p0: 14, p1: 16, v: .3 }]); r.push([bb[NB - 1] + 160, 'thud', { v: .4 }]); return r;      // 头几块一块一声，挤到 0.1 秒以内就换成一片点子
        },
      };
    },
  });
})();
