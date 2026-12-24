/* 落雨　把时间放出来给人看：哪几年稀，哪一阵密。
   一滴＝一条记录。到了它自己的日期就落地，开一圈水纹，留下一个点。先后和疏密照日期，一格（一年）放多久从头到尾不变，没有调匀过。
   只有第一拍没放完就按下一拍时，欠下的几年快一倍赶上，赶上以后照旧。
   地上的点从当中往外一圈一圈排（第几条就坐第几个位子），所以每一年占的那一圈有多大，就是那一年有多少条，像树的年轮。
   三拍：0 头几滴，放慢　1 放完全程，镜头跟着往后退（放完接着循环）　2 收成一年一柱，指出最密的一年和最早的一条（也循环）
   红的从头到尾是同一条：不说就是最早的那一条，data.one 可以指定别的。它自己的日期到了才落、才红，放完以后就在盘上它按先后该坐的位子。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, gold, hash, fmt, disc, cam3 } = GW;

  // ---------- 台面：这些数改了就是换构图 ----------
  const AX = 1000, AY = 575;                      // 水面当中落在屏上哪：比正中偏右、偏下，左边两个角留给字
  const HALF = 740, VERT = 312;                   // 水面最宽、最高各占半边多少像素：再大就碰到左下角的数
  const FOC = 4000;                               // 焦距长，近处和远处的点差不多大，才好比多少
  const FAR = 11.5;                               // 镜头退到一格 11.5 像素（三千七百来个点铺满）时，点正好是参数里那么大。离得近就大一点
  const TILT = 14;                                // 开头比最后多往下看几度：头几圈水纹看着圆一些
  const NUM = 96, UNIT = 40, YEAR_Y = 150, COUNT_Y = 936;                          // 年份和总数一样大，一上一下
  const BASE = 866, TALL = 640, FILL = .8, WIDE = 34;        // 柱子站在哪条线上、最高多高、一柱占一格的几成宽、最宽多少像素（格子少的时候不许摊成一片）

  // ---------- 时间（毫秒） ----------
  const LEAD = 900;                               // 按下去先空一会儿，再下第一滴
  const REST = 2800;                              // 雨停以后等最后一圈水纹散完
  const FARRING = .45;                            // 循环里镜头已经退远，水纹收到这么大，不然头几十圈缠成一团
  const HOLD = 2600, FADE = 2600, LOOPMIN = 24000;                                 // 循环：先停住，再淡下去，再从头下。一圈至少 24 秒
  const SHUT = [90, 120];                         // 雨丝有多长：拉出它前面这么多毫秒走过的路（密的、稀的）
  const CAMSD = 900, CAMAHEAD = 450;              // 镜头抹匀多久、提前看多久：不提前，最密那一秒的点会落到画面外
  const GO = 500, SWEEP = 2700, LOOSE = 400, FLY = 1300, PAUSE = 1200;             // 收成柱子：开始、从左到右铺开、错开、一个点飞多久、收完停多久再揭晓
  const MOST = 10000, SPANS = 120;                  // 最多几条、几格：再多点就糊了，或者要放太久
  const NAMEW = 520, UNITW = 240;                 // 名字最宽多少像素（再长就截短，加省略号）、单位最宽多少（六个字）
  const DENSE = 255;                              // 前后各半秒一共落这么多滴，就算最密

  // ---------- 示例数据：3,717 个日期 ----------
  // 每一个字＝离上一条隔几天（36 进制）。~ 后面三个字＝隔得更久。从 1950-01-01 数起
  const DAYS = '~052~0ff~0p6~06q0~0io~0l5~046~049~03c~02k~0bw~07lu~054~047~049~0jg~0b0~0a5~06r0~08g~0dk~0mt~07n~01p~0il~06q~01q~122~0dc~06y~0ee~05x~02j~0fb02~066~01bv~06109~087~03208~0490~01p~02z0~04i0400~052g~02y00v~06j~01x~02k~047~03fuf~019w~04l~01b~03c0~013~041~03z~015000u~04w~01di~02f~059ffx~04z~02i~01be~03feg~04l~0138~03f~01q~03pi0t1~048~06ac~011~02g0~03g~02o~02f~01w~04r400z~02f~02kw~0150~01b~01c~01d~01wx0~02z~02kdd4t~03g0~010~02y~014j5~0116~03c0rwz~01nmj0008cb0~02yu30~04z0j20or~016z~010~05nc00a8~03b6d011m7~02i8~01n1gv000015o10k8~01i00~0142~01l~021jc0020g~01ua0b0000~05h2gns093f~01ai0f0y23~02m~033000ob40f~0108l~01q00011001ax0xwb~01i0e3~01e3~01d90f0q1j4033053101b00~0153j~01yi0261831108emi830424315~01934e14784002008~01058633eko15c11f3177ed7cd659mrm4008160200141~0163570c0161285d6p8l3f1301336360360000ma31d4032000023400000b14g700100114500131b030800000027102c1c445t2b85216bab7a7612214d3438102045800043011120003016071960050ac1340111200280ba0010301d90489a22040022600001853h15c6c1400110000j0100094a360213352000mc010e2000297100640d0040f15070310d500008k03502j1001503500071141b0f063400002000710200120021600c01760010021010110600030101202050000701271221023l1990030010028300000100611609041403024124320120601520005111008042508e49a10140177033610122061600522j02102401541311420409502050000008011b3b201313af0000188c0003c240101000103f6007710202a26020006000100400003002104700094504540200500000211002632000120000003000b00413715132210000743251002302204101100a021040342f502521140202206450201111210415107643103010001031051121102014121300201013115010330203002111040000037134c10021100300015511104125431100403560021041120321500110149130111052641020020211141034001340000000000010111201111400000151201600000150621302122000160000n00010030316113010100411001800040000020023011100072022022200600030031023122436000401000034151002510100111011001200223010325100030300020000010121011511000501002102100111002020000000020000120011220110110110400002101301120130100001022010110001120100000001032001001121110020101020010114120001210100124101000102200100001202100001111010201101003100102101030140000100010002400101000102001100105200100000112111510000113110010000100101000100131210011100301002001021110010130100100000010000000001010000110000010010000000101300010101004010101010101010011000010010000000010211001010300000001010010010310011010102201010302010100031001011300000110000010031100110010000301011030010100000000100140021000050100001100010200100001010000000001000003000111100120020101111101013001201000103000000100000110001210000010010100101020000200000000010000001121000000000100012002000010001010001000003001001001010000201000000001000010000000000000101030001000010110001101001010101000011010000310000310010000001010010200011010112000000010000110100320010101400020300001000000020000000100102010000100001000210100000010200000010310001011000002100000010001000101001200110001000001301011000100011100001010010000010000010001010000000010001000100000100000100001001000100000001000000000100000000000000010011000010000010000000000000001000000000010000020001010010030031000000100001000100010000101001001000011110010000010000000011000004010010001001001002001100110100200111010000012000101010012011000120000002101000000001000100000100030000020000110000200101100100000000000130001100200102010024100015100001000110030001010000000010021100110101001202201200031000010020100000100000001013010000010000100013000000210000130000101000000100000100200001001000010120201001000100010120011010101002100000010011120000000000100001000101000300011010100120100000001000000203001001020111001101010011100100000100010010103100100005000100010000013010000010000000101020011010521003000253001131000111311010010201000101101000003001000200051100010000300110010004102003110210401000501110000013001020001210000000100101002210120122000030030002022001101052100320101300101001000004111401000000250020040101104161010j620600304300020001110020131000000142020651010010a01201003200115000110131001010000104100622234101261031000001001500124700511204011001000061320020132000101050212100110010518410100000010400011050321100000015101100041012301110000014110131001701400124101';
  function dates() {
    const D0 = Date.UTC(1950, 0, 1) / 864e5, out = []; let day = 0, y = 1950, a = 0, b = 365;
    for (let i = 0; i < DAYS.length;) {
      if (DAYS[i] === '~') { day += parseInt(DAYS.slice(i + 1, i + 4), 36); i += 4; } else day += parseInt(DAYS[i++], 36);
      while (day >= b) { y++; a = b; b = Date.UTC(y + 1, 0, 1) / 864e5 - D0; }
      out.push(y + (day - a) / (b - a));          // 年份＋这一天在这一年里走到几分之几
    }
    return out;
  }

  GW.field('rain', {
    zh: '落雨', en: 'Rain', face: 'black',
    says: '一件事是什么时候开始密起来的：一滴一条，按日期落，稀的地方真的空着',
    mark: '一滴＝一条记录', data: '{ t: [1950.4986, …] 每条的时间，单位是格（一格＝一年），十来条到五千条，unit: "个模型"，first: 最早那一条的名字，one: 红的是 t 里第几条（从 0 数，不给就是最早那条），who: 红的那一条叫什么，names: 每一格叫什么（不给就写整数，也就是年份），from: 出处 }',
    nums: ['t.*', 'one'],
    params: {
      year: { v: .42, min: .16, max: .52, step: .02, zh: '一年放多久', u: '秒', kind: 'time' },
      first: { v: 6, min: 1, max: 12, step: 1, zh: '第一拍先放几滴', u: '滴', kind: 'time' },
      slow: { v: 2.4, min: 1, max: 4, step: .2, zh: '第一拍放慢几倍', u: '倍', kind: 'time' },
      fall: { v: .8, min: .4, max: 1.2, step: .05, zh: '一滴在天上走多久', u: '秒', kind: 'look' },
      ring: { v: 130, min: 40, max: 240, step: 10, zh: '稀的时候水纹多大', u: '像素', kind: 'look' },
      dot: { v: 2.8, min: 1.8, max: 4.2, step: .2, zh: '留下的点多大', u: '像素', kind: 'look' },
      mark: { v: .8, min: .55, max: 1, step: .05, zh: '留下的点多亮', u: '', kind: 'look' },
      el: { v: 25, min: 16, max: 44, step: 1, zh: '最后往下看几度', u: '度', kind: 'look' },
    },
    notData: ['一滴在天上走多久（密的时候错开，免得排成梳子）', '水纹多大、漾多久（稀的大而慢，密的小而快）', '落在哪个方向（只有离当中多远是先后）', '条数多的那些年一年亮一年暗，只为看得出一圈是一年', '头几滴周围留着的那一圈（镜头退远就没了）', '红的那一滴画大一号，水纹也按稀的时候画（只为找得到）', '收成柱子时谁先飞', '那两处字写多高、牵不牵细线（只看哪里有空）'],
    sample: () => ({ t: dates(), unit: '个模型', first: 'Theseus', from: 'Epoch AI，2026-11-21 取回，CC BY 4.0' }),

    build(S, P, D) {
      const no = s => { throw new Error('落雨（rain）：' + s); };                        // 画不好的数据在这里拦下，说清楚怎么改
      if (!D || !Array.isArray(D.t) || !D.t.length) no('没有数据。要 { t: [1950.5, …] }，每条一个时间');
      { const i = D.t.findIndex(v => typeof v !== 'number' || !isFinite(v)); if (i >= 0) no(`t 的第 ${i + 1} 个是 ${JSON.stringify(D.t[i])}，不是数。日期先换成年份加小数，比如 1950-07-02 写 1950.4986`); }
      { const i = D.names ? -1 : D.t.findIndex(v => Number.isInteger(v) && v > 1e7 && v < 1e8); if (i >= 0) no(`t 的第 ${i + 1} 个是 ${D.t[i]}，看着像日期。日期先换成年份加小数，比如 1950-07-02 写 1950.4986`); }
      if (D.t.length > MOST) no(`${fmt(D.t.length)} 条太多，点会糊成一片，最多 ${fmt(MOST)} 条。先并一并，让一滴代表几条，并写进 unit`);
      const { M, text, col } = S, T = Float64Array.from(D.t).sort(), N = T.length, F = clamp(Math.round(P.first), 1, N);
      const T0 = Math.floor(T[0]), TE = T[N - 1], bin = i => Math.floor(T[i] + 1e-9), BINS = bin(N - 1) - T0 + 1, name = k => D.names ? String(D.names[k - T0] == null ? '' : D.names[k - T0]) : String(k);
      if (BINS > SPANS) no(`从头到尾 ${fmt(BINS)} 格，最多 ${SPANS} 格，不然要放一分钟以上。把一格改长，比如一格十年`);
      if (D.names && !(D.names.length >= BINS)) no(`names 只有 ${D.names.length} 个，一共 ${BINS} 格`);
      // 红的是哪一条：t 给的时候不一定排过，先找到它排好以后是第几条（同一刻的照给的先后）
      if (D.one != null && !(Number.isInteger(D.one) && D.one >= 0 && D.one < N)) no(`one 要是 t 里的第几条（从 0 数，最大 ${N - 1}），给的是 ${D.one}`);
      const ONE = D.one == null ? 0 : D.t.reduce((k, v, i) => k + (v < D.t[D.one] || (v === D.t[D.one] && i < D.one) ? 1 : 0), 0);
      const PACE = P.year * 1000, PACE0 = PACE * P.slow;                              // 一格几毫秒：全程、第一拍

      // ---------- 每一滴自己的几样 ----------
      const wx = new Float32Array(N), wy = new Float32Array(N), sp = new Float32Array(N), fall = new Float32Array(N), rest = new Float32Array(N);
      { const w = 500 / PACE; let a = 0, b = 0;
        for (let i = 0; i < N; i++) {
          [wx[i], wy[i]] = disc(i, 1); while (T[a] < T[i] - w) a++; while (b < N && T[b] <= T[i] + w) b++;
          sp[i] = i < F || i === N - 1 || i === ONE ? 1 : 1 - clamp(Math.log(Math.max(1, (b - a) / 1.5)) / Math.log(DENSE / 1.5));          // 1 最稀，0 最密
          fall[i] = P.fall * 1000 * lerp(.75 + .5 * gold(i), 1, sp[i]); }
        const many = {}; for (let i = 0; i < N; i++) many[bin(i)] = (many[bin(i)] || 0) + 1;                            // 年轮：一年有几十条以上，才一年亮一年暗地分开。一年只有几条的，分了反而花
        for (let i = 0; i < N; i++) rest[i] = P.mark * lerp(.7, bin(i) % 2 ? .3 : 1, clamp(Math.log(many[bin(i)] / 10) / Math.log(12)));
      }
      const LEAD1 = P.fall * 1250 + 100;                                              // 第二拍开头等这么久：保证没有哪一滴一按就挂在半空

      // ---------- 时刻表：第 b 拍里每一滴第几毫秒落地 ----------
      const L0 = Float64Array.from(T, (v, i) => i < F ? LEAD + (v - T0) * PACE0 : Infinity), MS0 = Math.round(L0[F - 1] + 2000), clock0 = t => T0 + clamp((t - LEAD) / PACE0, 0, T[F - 1] - T0);
      const DUR = Math.max(1, (TE - T[F - 1]) * PACE), MS1 = Math.round(LEAD1 + DUR + REST);
      const upto = (L, t) => { let a = 0, b = N; while (a < b) { const m = (a + b) >> 1; if (L[m] <= t) a = m + 1; else b = m; } return a; };
      const R0 = Math.sqrt(Math.max(F * 1.6, 9)) + .5, R1 = Math.max(R0 + .01, Math.sqrt(N) + .8);                    // 水面半径：开头、最后（一格是点和点的间距）
      const shot = R => { const q = Math.log(R / R0) / Math.log(R1 / R0), el = lerp(Math.min(58, P.el + TILT), P.el, clamp(q)), K = Math.min(HALF / R, VERT / (R * Math.sin(el * Math.PI / 180) * 1.05)); return { K, el }; };
      const KE = shot(R1).K; let memo = null;
      function table(from) {                                                          // 第二拍：从第一拍停下的那一刻接着走。早按了，欠下的几年用快一倍的速度赶上，赶上以后和没早按的一模一样（所以再早按第三拍也接得上）
        if (memo && memo.from === from) return memo;
        const L = new Float64Array(N), ts = clock0(from), T1 = T[F - 1], owe = (T1 - ts) * PACE, CATCH = Math.max(Math.min(owe, DUR), Math.min(owe, 1200)), vc = Math.min(TE, T1 + CATCH / PACE), quick = CATCH / Math.max(1e-6, vc - ts) || PACE;
        for (let i = 0; i < N; i++) L[i] = L0[i] - fall[i] < from ? L0[i] - from : LEAD1 + (T[i] < vc ? (T[i] - ts) * quick : Math.max(CATCH, (T[i] - T1) * PACE));          // 已经落地或正在半空的，照原来的时刻
        const n = Math.ceil(MS1 / 40) + 1, raw = Float32Array.from({ length: n }, (_, k) => Math.log(clamp(Math.sqrt(upto(L, k * 40 + CAMAHEAD)) + .8, R0, R1))), lnR = new Float32Array(n), H = Math.ceil(3 * CAMSD / 40);
        for (let k = 0; k < n; k++) { let s = 0, w = 0; for (let j = -H; j <= H; j += 3) { const g = Math.exp(-Math.pow(j * 40 / CAMSD, 2) / 2); s += g * raw[clamp(k + j, 0, n - 1)]; w += g; } lnR[k] = lerp(Math.log(R0), s / w, smooth(0, 1500, k * 40)); }
        const at = t => { const u = clamp(t / 40, 0, n - 1.001), k = Math.floor(u); return shot(Math.exp(lerp(lnR[k], lnR[k + 1], u - k))); };
        return memo = { from, L, at, K: Float32Array.from(L, l => at(l).K), clock: t => { const d = t - LEAD1; return d < CATCH ? ts + Math.max(0, d) / quick : clamp(T1 + d / PACE, vc, TE); } };
      }
      const AGAIN = HOLD + FADE + LEAD1, LL = Float64Array.from(T, v => AGAIN + (v - T0) * PACE), CYC = Math.max(LOOPMIN, LL[N - 1] + REST);               // 循环的那一圈

      // 第 b 拍第 t 毫秒是什么情形：谁落了、镜头在哪、几几年
      function state(b, t, from) {
        if (b === 0) return { L: L0, t, cam: shot(R0), K: null, K0: shot(R0).K, year: clock0(t), ghost: -1, word: smooth(100, 700, t) };
        const q = table(from); if (t <= MS1) return { L: q.L, t, cam: q.at(t), K: q.K, year: q.clock(t), ghost: -1, word: lerp(smooth(100, 700, from), 1, smooth(0, 400, t)), wash: 1 - smooth(MS1 - 700, MS1, t) };
        const c = (t - MS1) % CYC, fresh = c >= HOLD + FADE - 800;                      // 循环：上一遍的点淡成底子，再一滴一滴点亮
        return { L: LL, t: c, cam: q.at(MS1), K: null, K0: KE / FARRING, year: fresh ? T0 + clamp((c - AGAIN) / PACE, 0, TE - T0) : TE, ghost: smooth(HOLD, HOLD + FADE, c), fresh, word: fresh ? smooth(HOLD + FADE - 800, HOLD + FADE, c) : 1 - smooth(HOLD, HOLD + 900, c) };
      }

      // ---------- 画 ----------
      const GHOST = .13, HALO = .36, SECOND = 520, X = new Float32Array(N), Y = new Float32Array(N), A = new Float32Array(N), R = new Float32Array(N), o = [0, 0, 0, 0];
      const unit = n => Array.from({ length: n + 1 }, (_, i) => [Math.cos(i / n * 6.2831853), Math.sin(i / n * 6.2831853)]), FEW = unit(14), SOME = unit(28), MANY = unit(64);          // 水纹是椭圆，用短线连：越大用得越多段
      const oval = (x, y, rx, ry, w, a, c) => { const U = rx > 60 ? MANY : rx > 15 ? SOME : FEW; let x0 = x + rx, y0 = y; for (let i = 1; i < U.length; i++) { const x1 = x + U[i][0] * rx, y1 = y + U[i][1] * ry, d = Math.min(.3, w * .5 / Math.hypot(x1 - x0, y1 - y0)), ex = (x1 - x0) * d, ey = (y1 - y0) * d; M.line(x0 + ex, y0 + ey, x1 - ex, y1 - ey, w, a, c); x0 = x1; y0 = y1; } };          // 每段两头缩一点：笔头是圆的，接头叠着会亮成一颗颗珠子
      function ripple(i, age, x, y, k, flat, a = 1) {                                 // 一圈水纹：先快后慢，越大越淡。稀的时候跟着第二圈
        const s = sp[i], last = i === N - 1 ? 1.8 : 1, life = lerp(520, 2600, s); if (age <= 0 || age >= life) return; const c = i !== ONE ? col.fg : col.hot, top = P.ring * lerp(.1, 1, s * s) * last * k;
        const one = (g, v) => { const u = g / life, r = top * (1 - Math.pow(1 - u, 2.3)); oval(x, y, r, r * flat, lerp(1.1, 2, s), v * a * Math.pow(1 - u, 1.5), c); };
        one(age, lerp(.6, .95, s)); if (s > .5 && age > SECOND) one(age - SECOND, .5);
      }
      const hush = (x, y) => lerp(.06, 1, smooth(0, 130, Math.max(x - 420, y - 190)));                                  // 左上角是年份，雨丝到那里压到几乎看不见
      function streak(i, left, x, y, a = 1, top = -50) {                              // 雨丝：离落地还有 left 毫秒。越落越快，越往上越淡。top：从多高下来
        const f = fall[i]; if (left <= 0 || left >= f) return; const h = u => top + (y - top) * (.6 * u + .4 * u * u), u = 1 - left / f, y1 = h(u), y0 = h(Math.max(0, u - lerp(SHUT[0], SHUT[1], sp[i]) / f)), w = lerp(1.5, 2.4, sp[i]) * (i !== ONE ? 1 : 1.5);
        M.line(x, y0, x, y1, w * .4, 0, i !== ONE ? col.fg : col.hot, w, lerp(.62, 1, sp[i]) * a * hush(x, y1) * (top > 0 ? smooth(0, .35, u) : 1));
      }
      const mark = (i, x, y, r, a, flat) => { const q = flat * (1 - .7 * smooth(4, 8, r)), h = r * .32 * q; M.line(x - h, y, x + h, y, 2 * r * (1 - .14 * q), a, i !== ONE ? col.fg : col.hot); };          // 留下的点：躺在水面上是扁的，站进柱子里是圆的。凑近了看也画圆，不然像药片

      // 算出水面上每一个点在屏上哪、多大、多亮（没落的亮度是 0）
      function lay(s) {
        const C = cam3({ ax: AX, ay: AY, dist: FOC / s.cam.K, el: s.cam.el, foc: FOC }), big = Math.min(P.dot * Math.pow(s.cam.K / FAR, .3), .4 * s.cam.K);          // 点再多也不许挨上
        for (let i = 0; i < N; i++) {
          C.at(wx[i], wy[i], 0, o); X[i] = o[0]; Y[i] = o[1]; const age = s.t - s.L[i], r = big * o[3] / s.cam.K, base = s.ghost < 0 ? 0 : lerp(rest[i], rest[i] * GHOST, s.ghost), on = i !== ONE ? rest[i] : 1;
          R[i] = i !== ONE ? r : r * 1.2 + 3; if (age < 0) { A[i] = i !== ONE ? base : s.ghost < 0 ? 0 : lerp(1, .35, s.ghost); continue; }
          A[i] = lerp(on, 1, Math.exp(-age / 380)); R[i] *= 1 + .9 * Math.exp(-age / 130);          // 落地那一下大一点、亮一点
        }
      }
      function water(s, a = 1) { if (s.wash != null) a *= s.wash;                                                      // 水纹和雨丝
        const flat = Math.sin(s.cam.el * Math.PI / 180); for (let i = 0; i < N; i++) { const g = s.t - s.L[i]; if (g > 0) { if (g < 2600) ripple(i, g, X[i], Y[i], s.cam.K / (s.K ? s.K[i] : s.K0), flat, a); } else if (g > -fall[i]) streak(i, -g, X[i], Y[i], a); }
      }
      function pads(s, a = 1) {                                                              // 点得近看的时候，每一滴周围留一圈很淡的水纹，像浮萍。镜头退远，圈小到看不见就不画
        const v = smooth(16, 60, s.cam.K), flat = Math.sin(s.cam.el * Math.PI / 180), r = HALO * s.cam.K; if (v > 0 && s.ghost < 0) for (let i = 0; i < N; i++) { const g = s.t - s.L[i]; if (g > 0) oval(X[i], Y[i], r, r * flat, 1.2, a * .34 * v * smooth(200, 1500, g), i !== ONE ? col.fg : col.hot); }
      }
      const dots = flat => { for (let i = N - 1; i >= 0; i--) if (i !== ONE && A[i] > .003) mark(i, X[i], Y[i], R[i], A[i], flat); if (A[ONE] > .003) { if (ONE) M.dot(X[ONE], Y[ONE], R[ONE] + 3, A[ONE], col.bg); mark(ONE, X[ONE], Y[ONE], R[ONE], A[ONE], flat); } };          // 红的最后画。坐在一大片点里的时候外面垫一圈底色

      // ---------- 字 ----------
      const g = S.g, wide = {}; g.font = GW.font('serif', NUM, 300); const CELL = Math.max(...'0123456789'.split('').map(c => wide[c] = g.measureText(c).width)), COMMA = g.measureText(',').width;
      function digits(s, x, y, a) { for (const c of s) { const w = c >= '0' && c <= '9' ? CELL : c === ',' ? COMMA : g.font && (g.font = GW.font('serif', NUM, 300), g.measureText(c).width); text(c, x + (w - (wide[c] || w)) / 2, y, NUM, { f: 'serif', w: 300, a }); x += w; } return x; }          // 每个数字占一样宽的格子，跳数的时候不左右晃
      function words(year, n, a) { if (a <= .003) return; digits(name(Math.floor(year + 1e-9)), 96, YEAR_Y, a); const x = digits(fmt(n), 96, COUNT_Y, a); text(U, x + 14, COUNT_Y, UNIT, { a, c: S.c.sub }); }

      const across = (t, f, z, w) => { g.font = GW.font(f, z, w); return g.measureText(t).width; }, U = D.unit || '条';
      if (across(U, 'sans', UNIT) > UNITW) no(`单位「${U}」太长，最多六个字`);
      { let w = 0, q = ''; for (let k = T0; k < T0 + BINS; k++) { const v = across(name(k), 'serif', NUM, 300); if (v > w) { w = v; q = name(k); } } if (w > 600) no(`一格的名字「${q}」太长，最多六个字`); }
      const short = (v, most = NAMEW) => { let q = v ? String(v) : ''; if (across(q, 'sans', UNIT) > most) { while (across(q + '…', 'sans', UNIT) > most) q = q.slice(0, -1); q = q.trimEnd() + '…'; } return q; }, FIRST = short(D.first), WHO = ONE ? short(D.who) : short(D.who || D.first);          // WHO：红的那一条叫什么

      // ---------- 柱子：一格一柱，左右就是年份 ----------
      const kind = Array.from({ length: BINS }, () => 0), nth = new Int32Array(N); for (let i = 0; i < N; i++) nth[i] = kind[bin(i) - T0]++;
      const most = Math.max(...kind), peak = kind.indexOf(most), PITCH = Math.min(140, 1728 / BINS), LEFT = 960 - PITCH * BINS / 2; const COL = Math.min(PITCH * FILL, WIDE); let cell = 22, row = 1;
      for (; cell > .8; cell -= .05) { row = Math.max(1, Math.floor(COL / cell)); if (Math.ceil(most / row) * cell <= TALL && cell <= COL) break; }          // 点能多大就多大，最高那一柱不过 TALL
      const cx = k => LEFT + (k + .5) * PITCH, r2 = Math.min(P.dot * 1.8, cell * .42), RED = Math.max(6.5, r2), tx = new Float32Array(N), ty = new Float32Array(N), land = new Float32Array(N);
      for (let i = 0; i < N; i++) { const k = bin(i) - T0, w = Math.min(row, kind[k]); tx[i] = cx(k) + (nth[i] % row - (w - 1) / 2) * cell; ty[i] = BASE - (Math.floor(nth[i] / row) + .5) * cell; land[i] = GO + SWEEP * run(.5 * k / BINS + .5 * i / N, .25) + LOOSE * hash(i) + FLY; }          // 从左往右收：一半照年份，一半照个数，免得最后三年挤在一瞬间
      const DONE = GO + SWEEP + LOOSE + FLY, SHOW = DONE + PAUSE, SHOW1 = SHOW + 1500, MS2 = SHOW1 + 1500, dim = i => bin(i) - T0 === peak ? 1 : .6 * P.mark;
      // 两处数写在哪：最密的那一年写在柱子靠空的那一边，下面有别的柱子就抬高。红的那一条（不指定就是最早的）写在它那一柱头顶
      const high = k => k < 0 || k >= BINS ? 0 : Math.ceil(kind[k] / row) * cell, tall = (a, b) => { let h = 0; for (let k = 0; k < BINS; k++) if (cx(k) > a - COL / 2 && cx(k) < b + COL / 2) h = Math.max(h, high(k)); return h; };
      const K1 = bin(ONE) - T0, HEAD0 = name(T0 + K1) + (WHO ? `　${WHO}` : ''), HEAD1 = name(T0 + peak) + (K1 === peak && WHO ? `　${WHO}` : ''), wide2 = (h, n) => Math.max(across(h, 'sans', UNIT), across(fmt(n), 'serif', NUM, 300) + NUM * .14 + across(U, 'sans', UNIT)), W1 = wide2(HEAD1, most), W0 = wide2(HEAD0, kind[K1]);          // 两处数各多宽
      // 最密的那一年先放好，sd：字写在柱子左边（-1）还是右边（1）
      const peakAt = sd => { const v = cx(peak) + sd * (COL / 2 + 26), l = sd < 0 ? v - W1 : v; return { al: sd < 0 ? 'right' : 'left', x: v, l, y: BASE - Math.max(high(peak) - 34, tall(l, l + W1) + 140) }; }, side = peak > BINS / 2 ? -1 : 1;
      // 红的那一条写在哪：full 写年份、名字和个数，不然只写年份和名字。up 允许抬到最密那一处的上面。gap 和最密那一处左右至少隔多远。往左写往右写都试，挑离柱子近的。出边、顶到天、碰到最密那一处的，不要
      const redAt = (p, gap, full, up, head = HEAD0) => { const w = full ? wide2(head, kind[K1]) : across(head, 'sans', UNIT), h = full ? 144 : 44, c = cx(K1), out = [];
        for (const al of ['left', 'right']) { const v = al === 'left' ? Math.max(96, c - 12) : Math.min(1824, c + 12), l = al === 'left' ? v : v - w; if (l < 96 || l + w > 1824) continue; const rest = BASE - tall(l, l + w) - 48, low = K1 ? 92 + h : 26 + h;
          for (const y of up ? [rest, Math.min(rest, p.y - 61)] : [rest]) { const beside = l > p.l + W1 + gap || l + w < p.l - gap, cross = c > p.l - 16 && c < p.l + W1 + 16 && y < p.y + 124; if (y >= low && !cross && (beside || y < p.y - 60 || y - h > p.y + 124)) out.push({ al, x: v, l, w, y, h, full, head }); } }
        return out.sort((a, b) => b.y - a.y)[0]; };
      // 贴着自己那一柱的旁边写，和最密那一处一个样：旁边的柱子矮下去，字才放得下
      const redBy = (p, full, head) => { const w = full ? wide2(head, kind[K1]) : across(head, 'sans', UNIT), h = full ? 144 : 44, c = cx(K1); for (const sd of [side, -side]) { const v = c + sd * (COL / 2 + 26), l = sd < 0 ? v - w : v; if (l < 96 || l + w > 1824) continue; const y0 = BASE - high(K1) + h - 10, y1 = BASE - tall(l, l + w) - 48, apart = l > p.l + W1 + 40 || l + w < p.l - 40, y = apart ? y0 : Math.max(y0, p.y + 125 + h); if (y <= y1 && y0 >= 92 + h) return { al: sd < 0 ? 'right' : 'left', x: v, l, w, y, h, full, head, by: true }; } return null; };
      // 红的那一柱正好在最密那处字的底下：红的先放，最密那处抬到它上面，也牵一根细线
      const FREE = { l: 1e5, y: -1e5 }, peakUp = r => { const c = cx(peak); if (!r || (c > r.l - 16 && c < r.l + r.w + 16)) return null; for (const al of side < 0 ? ['right', 'left'] : ['left', 'right']) { const v = al === 'left' ? Math.max(96, c - 12) : Math.min(1824, c + 12), l = al === 'left' ? v : v - W1; if (l < 96 || l + W1 > 1824) continue; const y = Math.min(BASE - tall(l, l + W1) - 152, l > r.l + r.w + 40 || l + W1 < r.l - 40 ? 1e9 : r.y - r.h - 148); if (y >= 130) return { al, x: v, l, y, up: true }; } return null; };
      const brief = short(WHO, 200), HEAD2 = name(T0 + K1) + (brief ? `　${brief}` : ''); let PEAK = peakAt(side), RED1 = null;
      // 一样一样往下试：离得近一点，抬高一层，最密那一处换到柱子另一边，最密那一处抬高。再不行，名字截短，最后只写年份和名字
      if (K1 !== peak) search: for (const [head, full] of [[HEAD0, 1], [HEAD2, 1], [HEAD0, 0], [HEAD2, 0]]) {
        for (const [sd, gap, up] of [[side, 60, 0], [side, 40, 0], [side, 40, 1], [-side, 40, 0], [-side, 40, 1]]) { const p = peakAt(sd); if (p.l < 96 || p.l + W1 > 1824) continue; RED1 = redAt(p, gap, full, up, head); if (RED1) { PEAK = p; break search; } }
        const q = peakAt(side), s = redBy(q, full, head); if (s) { RED1 = s; PEAK = q; break; }
        const r = redAt(FREE, 40, full, 0, head), p = peakUp(r); if (p) { RED1 = r; PEAK = p; break; }
      }
      const { al, x, y } = PEAK, near = !RED1, pin = (k, y0) => y0 + 18 < BASE - high(k) - 70 ? [cx(k), y0 + 18, BASE - high(k) - 12] : null, PIN = RED1 && !RED1.by && pin(K1, RED1.y), PIN1 = PEAK.up && pin(peak, y + 104);                    // PIN：字离自己那一柱远了，牵一根细线下来
      // 循环里的雨：有字的那几柱，从字的下沿开始落，不从字上穿过去
      const SAYS = [[PEAK.l, PEAK.l + W1, y + 104]]; if (RED1) SAYS.push([RED1.l, RED1.l + RED1.w, RED1.y]); const tops = Float32Array.from(kind, (_, k) => { let h = -50; for (const [l, r, d] of SAYS) if (cx(k) > l - 14 && cx(k) < r + 14) h = d + 14; return h; });
      const line1 = ([X1, a, b], v) => M.line(X1, a, X1, lerp(a, b, ease(v)), 1.5, .8 * v, col.sub);
      function labels(t) {
        const a = smooth(SHOW, SHOW + 700, t), b = smooth(SHOW1, SHOW1 + 700, t);
        if (PIN1) line1(PIN1, a); text(HEAD1, x, y, UNIT, { al, a, c: S.c.sub }); S.num(fmt(most), U, x, y + 104, NUM, { al, a });
        if (!RED1) return; if (PIN) line1(PIN, b); text(RED1.head, RED1.x, RED1.y - (RED1.full ? 104 : 0), UNIT, { al: RED1.al, a: b, c: S.c.sub }); if (RED1.full) S.num(fmt(kind[K1]), U, RED1.x, RED1.y, NUM, { al: RED1.al, a: b });
      }
      function columns(t, from) {
        if (t <= MS2) {
          const s = state(1, from, MS0), s2 = state(1, from + t, MS0), gone = 1 - smooth(0, 450, t), lit = smooth(SHOW, SHOW + 700, t); lay(s2); if (gone > 0) { pads(s2, gone); water(s2, gone); } lay(s);          // 还在半空的雨和没散的水纹，接着走，四百多毫秒淡掉
          for (let i = 0; i < N; i++) {
            const to = i !== ONE ? lerp(P.mark, dim(i), lit) : 1, was = A[i] > 0; if (!was) { X[i] = tx[i]; Y[i] = ty[i]; R[i] = i !== ONE ? r2 : RED; A[i] = t < land[i] ? 0 : to; streak(i, land[i] - t, tx[i], ty[i]); continue; }          // 早按了，没落的直接落进自己那一柱
            const u = ease(seg(t, land[i] - FLY, land[i])); X[i] = lerp(X[i], tx[i], u); Y[i] = lerp(Y[i], ty[i], u); R[i] = lerp(R[i], i !== ONE ? r2 : RED, u); A[i] = lerp(lerp(A[i], i !== ONE ? rest[i] : 1, smooth(0, 400, t)), to, u);
          }
          dots(1 - smooth(GO, DONE, t)); labels(t); return;
        }
        const c = (t - MS2) % CYC, f = smooth(HOLD, HOLD + FADE, c);                    // 循环：柱子淡成底子，雨照日期再落一遍，落进自己那一年
        for (let i = 0; i < N; i++) { const to = i !== ONE ? dim(i) : 1, age = c - LL[i]; X[i] = tx[i]; Y[i] = ty[i]; R[i] = i !== ONE ? r2 : RED; if (age < 0) { A[i] = lerp(to, to * (i !== ONE ? GHOST * 1.6 : .35), f); streak(i, -age, tx[i], ty[i], .7, tops[bin(i) - T0]); } else { A[i] = lerp(to, 1, Math.exp(-age / 380)); R[i] *= 1 + .5 * sp[i] * Math.exp(-age / 130); if (sp[i] > .45) ripple(i, age, tx[i], BASE - cell / 2, .2, .28); } }
        dots(0); labels(MS2);
      }

      return {
        beats: [{ ms: MS0, zh: '头几滴' }, { ms: MS1, zh: '放完全程', loop: true }, { ms: MS2, zh: '一年一柱', loop: true }],
        frame(b, t, from) {
          if (b === 2) columns(t, from);
          else {
            const s = state(b, t, from), n = s.ghost < 0 || s.fresh ? upto(s.L, s.t) : N; lay(s); pads(s); water(s); dots(1); words(s.year, n, s.word);
            const who = ONE < F && WHO ? ONE : 0, tag = who || !ONE ? WHO : FIRST; if (b === 0 && tag) text(tag, X[who] + HALO * s.cam.K + 18, Y[who] + 14, UNIT, { a: smooth(L0[who] + 500, L0[who] + 1200, t), halo: 8 });          // 第一滴叫什么：看的人就知道一滴是一条记录
            if (b === 1 && t <= MS1 && ONE >= F && WHO) { const g = t - s.L[ONE], d = HALO * s.cam.K + 22, right = X[ONE] + d + across(WHO, 'sans', UNIT) <= 1824; text(WHO, X[ONE] + (right ? d : -d), Y[ONE] + 14, UNIT, { al: right ? 'left' : 'right', a: smooth(300, 900, g) * (1 - smooth(3600, 4400, g)) * (1 - smooth(MS1 - 700, MS1, t)), halo: 10 }); }          // 红的那一滴后来才落：落下来的时候报一声名字，四秒收掉
          }
          S.source(D.from, b > 1 ? 1 : b ? lerp(smooth(100, 700, from), 1, smooth(0, 400, t)) : smooth(100, 700, t));
        },
        cues: b => {                                                                    // 落地才响。稀的一滴一声，密的一秒一阵
          if (b === 2) return [[GO + FLY, 'rain', { d: (DONE - GO - FLY) / 1000, n: Math.min(N, 2000), p0: 14, p1: 8, v: .3 }], [SHOW, 'dot', { p: 10, v: .35 }], ...(near ? [] : [[SHOW1, 'pluck', { p: 7, v: .4 }]])];      // 红的那处没写出来，就不响第二声
          const L = b ? table(MS0).L : L0, out = []; for (let s = 0; s < (b ? MS1 : MS0); s += 1000) { const I = []; for (let i = upto(L, s - 1e-6); i < N && L[i] < s + 1000; i++) I.push(i); if (I.length > 8) out.push([s, 'rain', { d: 1, n: I.length, p0: 13, p1: 12, v: clamp(.12 + .07 * Math.log2(I.length / 8), .12, .55) }]); else I.forEach((i, j) => { if (!j || L[i] - L[I[j - 1]] > 60) out.push([L[i], 'pluck', { p: i !== ONE ? 9 + i * 3 % 5 : 7, v: b ? .22 : .4, pan: clamp(wx[i] / R0, -1, 1) * .5 }]); }); }
          return out;
        },
      };
    },
  });
})();
