/* 描线　一张线稿照下笔的先后画出来，看得出画到第几笔才认得出。再把同一批笔取下来拉直，排成一排。
   一根线＝一笔。刚落下的那一笔是朱砂，下一笔一落它就凉成墨色。走到认得出来的那一笔，红就留在那儿，一直到最后。
   五拍：0 前几笔，还认不出　1 一路画到认得出来，停住　2 把剩下的画完　3 取下来拉直，排成谱子　4 从最后一笔倒着放回去，前面那几笔是墨，后面的退成浅灰，认得出来的那一笔最后落
   快慢都从笔来：笔在纸上走多长、抬起来挪多远，按路程分时间。
   画笔的头三拍共用一只钟（pen），第几拍只是从钟的哪一刻接着走，所以接缝天然对得上。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, mix, fmt, zoom, view } = GW;

  // ---------- 示例数据：一只罐，98 笔 ----------
  // 坐标由程序算出，和 drawer 用的是同一份，去掉每一笔开头的阶段号。一行里一个方括号是一笔：x, y, x, y, …（画面 1000×1000）
  const JAR = [
    [500,120,500,910],[215,530,788,530],[380,170,622,170],[385,300,618,300],[362,870,640,870],[218,330,218,720],[782,330,782,720],[300,400,702,400],
    [330,905,676,905],[262,560,357,900],[382,170,388,163,405,156,430,151,464,148,500,146,536,148,570,150,596,156,612,163,618,169],
    [382,169,387,177,404,184,431,190,464,193,500,194,536,193,570,190,596,184,612,177,618,169],[385,185,390,208,397,231,397,254,395,277,385,300],
    [614,185,610,208,604,231,603,254,605,277,616,299],[384,300,363,322,335,344,310,365,286,387,267,408,251,430],
    [616,300,637,322,665,344,689,366,713,386,733,408,749,429],[250,430,235,457,225,484,220,511,218,539,221,565,230,593,240,620],
    [750,431,764,458,775,484,780,511,781,539,778,566,770,593,759,620],[240,620,259,655,281,692,304,727,326,763,344,798,362,834,370,870],
    [759,620,740,656,720,692,697,727,674,762,654,799,639,835,629,870],
    [370,870,376,877,394,882,424,887,460,889,500,890,540,889,577,887,605,882,624,876,630,870],
    [392,222,375,215,353,206,330,200,310,201,289,206,272,214,259,227,250,243,244,262,243,284,245,306,250,330,257,353,268,376,274,392],
    [608,222,624,215,648,206,670,200,691,201,711,205,728,214,741,227,750,243,756,262,757,283,755,307,750,330,743,353,732,376,726,391],
    [394,250,378,245,356,237,336,233,320,235,305,239,294,246,286,256,281,269,278,282,278,298,281,316,286,332,292,346,299,358,304,366],
    [606,250,622,244,644,238,664,234,680,236,694,239,706,246,715,256,720,268,722,282,722,298,718,316,715,333,708,346,701,358,696,366],
    [593,175,583,179,567,181,547,184,525,185,500,186,475,185,453,184,433,182,418,179,407,175],
    [385,301,394,306,412,308,438,312,467,314,500,314,533,313,563,312,589,310,605,306,614,302],
    [264,420,282,426,319,432,371,436,433,438,500,440,568,439,629,436,680,432,717,426,736,419],
    [249,439,269,446,308,451,362,456,429,459,501,460,572,459,638,457,692,451,730,447,750,440],
    [221,536,243,545,286,551,348,557,421,560,500,562,579,560,653,558,714,551,757,545,779,536],
    [222,555,244,564,288,572,348,577,420,580,501,583,580,580,651,578,712,572,755,564,778,556],
    [299,719,315,726,345,732,390,736,442,738,500,739,558,740,611,737,654,732,686,726,702,720],[260,455,340,545],[341,465,261,537],[340,465,420,549],
    [420,468,340,545],[419,469,500,550],[500,471,420,549],[500,470,580,549],[581,469,500,550],[581,468,660,545],[660,465,579,548],[660,464,740,537],
    [740,454,661,545],[333,595,329,701],[374,597,375,706],[415,599,418,708],[458,599,462,709],[500,600,502,710],[542,600,545,710],[584,598,587,707],
    [625,597,629,706],[668,594,666,702],[349,365,362,352,376,364,388,378,400,365],[401,369,412,355,425,368,438,381,450,369],
    [450,370,462,356,475,370,488,383,501,372],[500,369,511,357,525,370,538,382,550,371],[550,368,562,355,575,369,589,382,599,369],
    [600,364,612,351,625,364,637,378,650,366],[438,206,444,284],[500,215,500,291],[562,206,557,284],[610,618,656,668],[654,673,626,736],
    [628,741,676,790],[399,791,461,799],[762,474,704,526],[767,491,705,547],[769,510,707,568],[771,527,705,588],[771,545,703,608],[770,565,698,628],
    [765,582,691,648],[759,601,683,667],[750,618,675,686],[740,636,666,704],[732,654,654,723],[722,671,644,740],[710,690,637,757],[700,707,626,774],
    [686,725,616,791],[675,744,606,807],[665,761,598,823],[655,781,591,837],[646,798,584,853],[637,816,579,868],[641,886,777,889],[638,894,795,893],
    [634,901,801,902],[631,906,817,908],[628,913,827,916],[625,922,825,921],[603,208,571,237],[603,222,570,253],[603,235,569,265],[603,251,570,279],
    [603,263,569,295],[604,278,571,308]
  ];

  // ---------- 只管样子和节奏的数 ----------
  const BOX = { x: 960, y: 520, w: 1000, h: 860 };                 // 画摆在正中，最高 860：上下各留一百来像素，左下、右下留给数和名字
  const GROUND = 868, TALL = 730, HI = 96, LO = 1824;              // 谱子：站在哪条线上、最长的一笔多高、左右边
  const TONE = [.55, 1, .86, .5], FAT = [.7, 1.15, .9, .62];       // 四段各多浓、各多粗：起形和排线轻，轮廓和细部重，和纸上画素描一样
  const AIR = .45, LIFT = 40;                                      // 手抬起来挪，比贴着纸画快一倍多。每抬一次手另算 40 个单位的路
  const FIRST = 1500, PULL = 1500, STEP = 430;                     // 第一笔画多久。镜头退多久。开头那几笔平均几毫秒一笔（慢，数得清）
  const HUSH = 900, HOLD = 2300, TAIL = 1300;                      // 认得出来那一笔之前停一下。落定以后停多久（先看清是什么，过 0.9 秒名字才出）。别的拍末尾停多久
  const LEAVE = 5200, BACK = 2500, EACH = 105;                     // 全部的笔一共多久全离开（长的多占一点时间，短的一串跟着走：照笔长分）。后面那些笔一共多久放回去。前面那些笔隔多久放一笔
  const MOST = 400;                                                // 再多，谱子上一根不到四像素，挤成一片灰，指不出哪一根是谁
  const LOOP = 42000, PLAY = [1500, 35500], WIPE = [38500, 40500]; // 停住以后的一圈：在空处小小地重画一遍，画完停一会儿，再淡掉

  // ---------- 一笔：折线。lens 每一小段多长，ang 每一小段朝哪边（转了几圈都接着数） ----------
  function stroke(p, X, Y, s) {
    const q = p.map((v, i) => i & 1 ? Y(v) : X(v)), n = q.length / 2 - 1, lens = [], ang = []; let len = 0;
    for (let i = 0; i < n; i++) { const dx = q[i * 2 + 2] - q[i * 2], dy = q[i * 2 + 3] - q[i * 2 + 1]; let a = Math.atan2(dy, dx); if (i) { const b = ang[i - 1]; a = b + Math.atan2(Math.sin(a - b), Math.cos(a - b)); } lens.push(Math.hypot(dx, dy)); ang.push(a); len += lens[i]; }
    const mean = ang.reduce((a, b, i) => a + b * lens[i], 0) / (len || 1), up = Math.round((mean - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;      // up：拉直以后竖着，朝上朝下看哪边转得少
    let m = len / 2, i = 0; while (i < n - 1 && m > lens[i]) m -= lens[i++]; const f = lens[i] ? m / lens[i] : 0;
    return { q, n, lens, ang, len, up, mid: [lerp(q[i * 2], q[i * 2 + 2], f), lerp(q[i * 2 + 1], q[i * 2 + 3], f)] };               // mid：这一笔走到一半的地方，拉直的时候抓着这一点
  }
  // 拉直：每一小段长短不变，只把方向一起转到竖直。u＝0 是原来的样子，1 是一根直线。(cx, cy) 是中点摆在哪，k 是放大几倍
  function straighten(e, u, cx, cy, k, out) {
    let x = 0, y = 0, mx = 0, my = 0, half = e.len / 2; out[0] = 0; out[1] = 0;
    for (let i = 0; i < e.n; i++) { const a = lerp(e.ang[i], e.up, u), l = e.lens[i], c = Math.cos(a), s = Math.sin(a); if (half >= 0 && half <= l) { mx = x + c * half; my = y + s * half; } half -= l; x += c * l; y += s * l; out[i * 2 + 2] = x; out[i * 2 + 3] = y; }
    for (let i = 0; i <= e.n; i++) { out[i * 2] = cx + (out[i * 2] - mx) * k; out[i * 2 + 1] = cy + (out[i * 2 + 1] - my) * k; } return out;
  }

  GW.field('trace', {
    zh: '描线', en: 'Stroke by stroke', face: 'paper',
    says: '一样东西是一笔一笔来的：画到第几笔认得出来，先画什么、后画什么',
    mark: '一根线＝一笔', data: '{ strokes: [[x, y, x, y, …], …] 照下笔的先后, groups: [[名字, 几笔], …]（可省）, mark: 第几笔认得出来, name: 画的是什么, unit: "笔", from }　4—400 笔，坐标用什么单位都行，y 往下',
    nums: ['strokes.*.*', 'groups.*.1', 'mark'],
    params: {
      few: { v: 6, min: 3, max: 9, step: 1, zh: '第一拍停在第几笔', u: '笔', kind: 'look' },
      stop: { v: 22, min: 12, max: 60, step: 1, zh: '第几笔认得出来', u: '笔', kind: 'data' },
      by: { v: 1, min: 1, max: 2, step: 1, zh: '谱子怎么排：1 照先后，2 照长短', u: '', kind: 'data' },
      draw: { v: 8500, min: 5000, max: 12000, step: 500, zh: '画到认得出来一共多久', u: '毫秒', kind: 'time' },
      rest: { v: 6000, min: 3500, max: 11000, step: 500, zh: '剩下的笔一共多久', u: '毫秒', kind: 'time' },
      cool: { v: 450, min: 150, max: 1600, step: 50, zh: '朱砂多久凉成墨色', u: '毫秒', kind: 'time' },
      pen: { v: 5.5, min: 3.5, max: 8, step: .5, zh: '线多粗', u: '像素', kind: 'look' },
      near: { v: 1.9, min: 1, max: 3, step: .1, zh: '开头凑多近', u: '倍', kind: 'look' },
      pale: { v: .26, min: .12, max: .6, step: .02, zh: '最后，后面那些笔还剩多浓（0—1）', u: '', kind: 'look' },
    },
    notData: ['线的粗细和浓淡（只分轻重两样，不是笔压）', '一共放多久（快慢的比例是路程，总时长是定的）', '取下来、放回去的路线和错开', '谱子里段和段之间的空'],
    sample: () => ({ strokes: JAR, groups: [['起形', 10], ['轮廓', 16], ['细部', 40], ['排线', 32]], name: '罐', unit: '笔', from: '示例数据' }),

    build(S, P, D) {
      const { M, text, col } = S, stop = s => { throw new Error('描线（trace）：' + s); }, L0 = D && D.strokes;                     // 画不对的数据在这里拦下，说清楚怎么改
      if (!Array.isArray(L0) || L0.length < 4) stop(`至少要 4 笔，现在 ${L0 ? L0.length : 0} 笔`); if (L0.length > MOST) stop(`最多 ${MOST} 笔，现在 ${L0.length} 笔。再多谱子上就分不出一根一根，换群飞（flock），或者先挑一部分`);
      L0.forEach((p, i) => { if (!Array.isArray(p) || p.length < 4 || p.length % 2) stop(`第 ${i + 1} 笔要写成 [x, y, x, y, …]，至少两个点，个数是双数`); if (!p.every(Number.isFinite)) stop(`第 ${i + 1} 笔里有不是数的坐标`); if (p.every((v, j) => v === p[j % 2])) stop(`第 ${i + 1} 笔没有长度。一个点也要给一小段`); });
      const N = L0.length, unit = D.unit || '笔'; if (D.mark != null && !(Number.isInteger(D.mark) && D.mark >= 3 && D.mark < N)) stop(`mark 是第几笔认得出来，要在 3 到 ${N - 1} 之间（后面至少留一笔），现在是 ${D.mark}`);
      if (D.groups) { if (!D.groups.every(g => Array.isArray(g) && g.length === 2)) stop("groups 要写成 [['起形', 12], …]，一段一个名字、一个数。数里不写逗号"); const n = D.groups.reduce((a, g) => a + g[1], 0); if (!D.groups.length || D.groups.length > 4) stop(`groups 要一到四段，现在 ${D.groups.length} 段。轻重只分得出四样`); if (!D.groups.every(g => Number.isInteger(g[1]) && g[1] > 0) || n !== N) stop(`groups 里各段加起来是 ${n} 笔，strokes 是 ${N} 笔，要一样多`); }
      const K = clamp(Math.round(D.mark || P.stop), 3, N - 1) - 1, F = clamp(Math.round(P.few), 1, K);                                  // K：认得出来的那一笔（从 0 数），红的就是它，F：第一拍画几笔
      const G = D.groups || [['', N]], gOf = G.flatMap(([, n], g) => Array(n).fill(g));
      const tone = g => G.length === 1 ? 1 : TONE[g % 4], fat = g => G.length === 1 ? 1 : FAT[g % 4];

      // ---------- 摆好那张画 ----------
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of D.strokes) for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
      const DS = Math.min(BOX.w / Math.max(1e-6, x1 - x0), BOX.h / Math.max(1e-6, y1 - y0)), E = D.strokes.map(p => stroke(p, x => BOX.x + (x - (x0 + x1) / 2) * DS, y => BOX.y + (y - (y0 + y1) / 2) * DS));
      const W = E.map((_, i) => P.pen * fat(gOf[i])), ORD = E.map((_, i) => i).filter(i => i !== K).sort((a, b) => tone(gOf[a]) - tone(gOf[b]) || a - b).concat(K);      // 浅的垫在底下，红的那一笔最上面

      // ---------- 笔的钟：第 i 笔 A[i] 下笔、B[i] 收笔 ----------
      const A = [], B = [], hop = i => i ? Math.hypot(E[i].q[0] - E[i - 1].q[E[i - 1].q.length - 2], E[i].q[1] - E[i - 1].q[E[i - 1].q.length - 1]) : 0, road = i => E[i].len + hop(i) * AIR + LIFT;
      function write(a, b, t, span, slow) {                                                        // 第 a 到 b-1 笔，从 t 开始，一共 span 毫秒，按路程分。slow(几成) 是这一段慢几倍
        const w = []; let sum = 0; for (let i = a; i < b; i++) sum += w[i] = road(i) * slow(b - a > 1 ? (i - a) / (b - a - 1) : 1); for (let i = a; i < b; i++) { const d = w[i] / sum * span, on = d * E[i].len / road(i); A[i] = t + d - on; B[i] = A[i] + Math.max(on, 110); t += d; } return t;
      }
      A[0] = 300; B[0] = 300 + FIRST; const PB = B[0] + 250; let t = PB + PULL - 200; t = write(1, F, t, (F - 1) * STEP, () => 1);
      const MS = [Math.round(Math.max(t, PB + PULL) + TAIL)], T0 = [0, MS[0]];                     // T0[b]：第 b 拍从钟的哪一刻开始
      t = write(F, K, T0[1] + 400, P.draw * (K - F) / (K - F + 1), r => 1 + .7 * smooth(.25, 0, r) + .5 * smooth(.8, 1, r)); A[K] = t + HUSH; B[K] = A[K] + clamp(E[K].len * 1.6, 420, 900); MS[1] = Math.round(B[K] + HOLD - T0[1]); T0[2] = T0[1] + MS[1];
      t = write(K + 1, N, T0[2] + 150, Math.min(P.rest, 700 * (N - K)), r => 1 + 1.4 * smooth(.22, 0, r) + .9 * smooth(.82, 1, r)); MS[2] = Math.round(t + TAIL - T0[2]); T0[3] = T0[2] + MS[2];
      const turnOf = G.map((_, g) => { const i = gOf.indexOf(g + 1); return i < 0 ? 1e12 : A[i]; });  // 这一段画完、下一段开始的时候，它才退到自己的浓淡

      // ---------- 谱子：一笔一根，站在同一条线上 ----------
      const seat = E.map((_, i) => i); if (P.by > 1.5) seat.sort((a, b) => E[b].len - E[a].len || a - b); const cut = P.by > 1.5 || G.length === 1 ? 0 : 2.6, slot = Math.min(40, (LO - HI) / (N + cut * (G.length - 1))), left = (HI + LO - slot * (N + cut * (G.length - 1))) / 2;
      const BX = []; seat.forEach((i, j) => { BX[i] = left + slot * (j + .5 + (cut ? cut * gOf[i] : 0)); }); const BK = Math.min(3, TALL / Math.max(...E.map(e => e.len))), BW = E.map((_, i) => Math.min(W[i] * 1.1, slot * .5)), top = i => GROUND - E[i].len * BK;
      const trip = E.map((e, i) => 1050 + .55 * Math.hypot(BX[i] - e.mid[0], GROUND - e.len * BK / 2 - e.mid[1])), WT = E.map(e => e.len + LIFT), WS = WT.reduce((a, b) => a + b, 0), go = E.map((_, i) => 450 + Math.min(LEAVE, 450 * N) * WT.slice(0, i).reduce((a, b) => a + b, 0) / WS), LAND = Math.max(...E.map((_, i) => go[i] + trip[i])); MS[3] = Math.round(LAND + 1500);
      // 放回去：从最后一笔往前倒着回。右边的先走，左边的不用从别的线里穿过去。认得出来的那一笔留到最后
      const bk = [], BT = Math.min(BACK, 300 * (N - 1 - K)); for (let i = N - 1; i > K; i--) bk[i] = 350 + BT * (N - 1 - i) / Math.max(1, N - 2 - K); const B1 = 350 + BT + 900; for (let i = 0; i < K; i++) bk[i] = B1 + (K - 1 - i) * Math.min(EACH, 2600 / K); const B2 = Math.max(...E.map((_, i) => i < K ? bk[i] + trip[i] : 0)); bk[K] = B2 + 500; const HIT = bk[K] + trip[K]; MS[4] = Math.round(HIT + 2000);

      // ---------- 谱子上空出来的地方，小小地重画一遍用：找一块最大的 ----------
      let mini = null; { const h = E.map((_, i) => [BX[i], top(i)]).sort((a, b) => a[0] - b[0]); let lo = GROUND; const w = (x1 - x0) * DS, hh = (y1 - y0) * DS; for (let j = h.length - 1; j >= 0; j--) { lo = Math.min(lo, h[j][1]); const X = h[j][0] - slot * .5 + 40, k = Math.min((LO - X) / w, (lo - 70 - 100) / hh, .6); if (k > 0 && (!mini || k > mini.k + .002)) mini = { k, x: (X + LO) / 2, y: (100 + lo - 70) / 2 }; } if (!mini || mini.k * Math.min(BOX.h, Math.max(w, hh)) < 260) mini = null; }
      const cum = [0]; E.forEach((_, i) => cum.push(cum[i] + road(i))); const pa = i => lerp(PLAY[0], PLAY[1], cum[i] / cum[N]), pb = i => Math.max(pa(i) + 160, lerp(PLAY[0], PLAY[1], cum[i + 1] / cum[N]));

      // ---------- 画 ----------
      const buf = [], ink = (a, h) => { const c = mix(col.fg, col.hot, h); return a >= 1 ? c : mix(col.bg, c, a); };                // 浓淡是往底色里混，不用透明：两根线叠在一起不会多出一个深点
      function poly(q, n, w, c, len = 1e9) { for (let i = 0; i < n && len > 0; i++) { const a = q[i * 2], b = q[i * 2 + 1], x = q[i * 2 + 2], y = q[i * 2 + 3], l = len < 1e9 ? Math.hypot(x - a, y - b) : 0, f = l > len ? len / l : 1; M.line(a, b, lerp(a, x, f), lerp(b, y, f), w, 1, c); len -= l; } }      // 只画前 len 这么长
      const at = (e, V) => { for (let i = 0; i <= e.n; i++) { buf[i * 2] = V.X(e.q[i * 2]); buf[i * 2 + 1] = V.Y(e.q[i * 2 + 1]); } return buf; };
      const FULL = { x: 960, y: 540, w: 1920 }, NEAR = { x: E[0].mid[0], y: E[0].mid[1], w: 1920 / P.near }, Z = zoom(NEAR, FULL);
      const heat = (i, g) => i === K ? 1 : i > K ? 0 : 1 - smooth(0, P.cool, g - Math.max(B[i], A[i + 1] - Math.min(P.cool * .7, 350)));      // 多红：手往下一笔挪的时候就开始凉，下一笔落下来，它差不多凉透了，屏上只有一处抢眼。停住的那一笔不凉。认得出来的那一笔一直不凉，它后面的笔不再红
      const cooled = (i, g) => lerp(1, tone(gOf[i]), gOf[i] < G.length - 1 ? smooth(turnOf[gOf[i]], turnOf[gOf[i]] + 1600, g) : smooth(B[i], B[i] + 500, g));
      const shown = g => { let n = 0; while (n < N && g >= A[n]) n++; return n; };
      function paper(g) {                                                                         // 笔的钟走到 g：画了多少，镜头在哪
        const V = view(Z(ease(seg(g, PB, PB + PULL)))), kw = V.k;
        for (const i of ORD) { if (g < A[i]) continue; const u = seg(g, A[i], B[i]), h = heat(i, g), a = Math.max(cooled(i, g), h), fresh = Math.max(h, 1 - smooth(B[i], B[i] + P.cool, g)); poly(at(E[i], V), E[i].n, W[i] * kw * (1 + .35 * fresh), ink(a, h), u < 1 ? E[i].len * V.k * ease(u) : 1e9); }
      }
      function lay(i, u, a, w = 1) {                                                             // 一笔：u＝0 在画上，1 在谱子上
        const e = E[i], me = i === K, v = ease(u), fat = me ? 1.35 : 1, W1 = lerp(W[i] * fat, me ? Math.max(4, BW[i] * fat) : BW[i], v) * w, c = ink(me ? 1 : a, me ? 1 : 0); if (u >= 1) return M.line(BX[i], GROUND, BX[i], top(i), W1, 1, c);      // 站好了就是一整根，不留接头
        poly(straighten(e, smooth(.2, .95, u), lerp(e.mid[0], BX[i], v), lerp(e.mid[1], GROUND - e.len * BK / 2, v), lerp(1, BK, v), buf), e.n, W1, c);
      }
      const bump = (i, p) => smooth(pa(i) - 200, pa(i) + 100, p) * (1 - smooth(pb(i), pb(i) + 500, p));                             // 重画到这一笔的时候，它那一根粗一点
      function small(p, fade) {                                                                   // 空处那张小画，走到一圈里的第 p 毫秒
        const al = fade * (1 - smooth(WIPE[0], WIPE[1], p)); if (!mini || al <= 0 || p < PLAY[0]) return; const V = { k: mini.k, X: x => mini.x + (x - BOX.x) * mini.k, Y: y => mini.y + (y - BOX.y) * mini.k };
        for (const i of ORD) { if (p < pa(i)) continue; const f = seg(p, pa(i), pb(i)), a = lerp(1, .5 * tone(gOf[i]) + .12, smooth(pb(i), pb(i) + 700, p)); poly(at(E[i], V), E[i].n, i === K ? 3 : 2, ink(al * (i === K ? 1 : a), i === K ? 1 : 0), f < 1 ? E[i].len * V.k * f : 1e9); }
      }

      // ---------- 字 ----------
      // 「第 22 笔」：一位数占一格，数跳的时候后面的字不抖
      function count(pre, n, a, { right = false, c = null } = {}) {
        const s = fmt(n), z = 96, cell = ch => ch === ',' ? z * .26 : z * .56, w = [...s].reduce((q, ch) => q + cell(ch), 0), uw = 40 * [...unit].length; let x = right ? LO - uw - 14 - w - 54 : HI; const y = 940, o = { a, c: S.c.sub };
        text(pre, x, y, 40, o); x += 54; for (const ch of s) { text(ch, x + cell(ch) / 2, y, z, { f: 'serif', w: 300, al: 'mid', a, c }); x += cell(ch); } text(unit, x + 14, y, 40, o);
      }
      const wide = (s, f, z, w) => { S.g.font = GW.font(f, z, w); return S.g.measureText(s).width; }, room = LO - 48 - BOX.x - (x1 - x0) * DS / 2, NZ = [96, 64, 48, 40].find(z => wide(D.name || '', 'serif', z, 300) <= room); if (!NZ) stop(`名字「${D.name}」太长，画的右边只有 ${Math.floor(room)} 像素，放不下 40 号字。写短一点`);      // 名字放在画的右边，不压着画：放不下就换小一档
      const name = a => text(D.name || '', LO, 940, NZ, { f: 'serif', w: 300, al: 'right', a }), src = a => S.source(D.from, a);
      const LK = `第 ${fmt(K + 1)} ${unit}`, [LX, LY] = [0, 68, -68].map(d => { const x = clamp(BX[K] + d, HI + 74, LO - 74); return [x, Math.min(...E.map((_, i) => Math.abs(BX[i] - x) < 80 ? top(i) : GROUND)) - 24]; }).sort((a, b) => b[1] - a[1])[0];      // 谱子上红的那一根叫什么：居中、往右、往左，挑一个离它最近又压不到旁边线的
      const TAG = []; if (cut) { let i0 = 0, end = -1e9; G.forEach(([s, n], g) => {                // 谱子底下：每一段叫什么、几笔，这一段站齐了才出
        const say = `${s} ${fmt(n)}`, w = wide(say, 'sans', 34), x = Math.min(BX[i0] - slot / 2, LO - w); if (x < end + 20) stop(`段名「${say}」和前一段的名字挤在一起：段名写短一点，或者把小段并起来`); let e = 0; for (let i = i0; i < i0 + n; i++) e = Math.max(e, go[i] + trip[i]); TAG.push([say, x, e]); end = x + w; i0 += n; }); }
      function names(t, a) {
        for (const [say, x, e] of TAG) text(say, x, GROUND + 58, 34, { a: a * smooth(e - 200, e + 400, t) });
        text(LK, LX, LY, 34, { al: 'mid', c: S.c.hot, a: a * smooth(LAND + 100, LAND + 700, t) }); text(`一根＝一${unit}　高＝笔长`, LO, GROUND + 148, 34, { al: 'right', c: S.c.sub, a: a * smooth(900, 1500, t) });
      }

      // ---------- 每一拍 ----------
      const draw = [0, 1, 2].map(b => (t, wa = 1) => { const g = T0[b] + t; paper(g); count('第', Math.max(1, shown(g)), wa * smooth(A[0], A[0] + 500, g)); name(wa * smooth(B[K] + 900, B[K] + 1600, g)); src(b ? 1 : smooth(200, 900, t)); });
      draw[3] = (t, wa = 1, still = 1) => {                                                         // still：接到下一拍的时候，转着的那张小画淡掉几分
        const p = t > MS[3] ? (t - MS[3]) % LOOP : -1; for (const i of ORD) { const u = seg(t, go[i], go[i] + trip[i]), q = p > 0 ? bump(i, p) * still : 0; lay(i, u, lerp(tone(gOf[i]), 1, q), 1 + .8 * q); } if (p > 0) small(p, still); names(t, wa); src(1);
      };
      draw[4] = (t, wa, still, from) => {
        const p = from > MS[3] ? (from - MS[3]) % LOOP : -1, s = 1 - smooth(0, 500, t);
        for (const i of ORD) { const u = 1 - seg(t, bk[i], bk[i] + trip[i]), q = p > 0 ? bump(i, p) * s : 0; lay(i, u, lerp(lerp(tone(gOf[i]), 1, q), i > K ? P.pale : Math.max(.72, tone(gOf[i])), 1 - u), 1 + .8 * q); } if (p > 0) small(p, s);
        text(LK, LX, LY, 34, { al: 'mid', c: S.c.hot, a: 1 - smooth(B1 - 500, B1 - 100, t) }); count('前', K + 1, smooth(HIT + 100, HIT + 700, t)); count('后', N - K - 1, smooth(HIT + 600, HIT + 1200, t), { right: true, c: S.c.mute }); src(1);
      };
      const zh = ['前几笔', '画到认得出来', '画完', '取下来，排成一排', '放回去'];
      return {
        beats: MS.map((ms, b) => ({ ms, zh: zh[b], loop: b === 3 })),
        frame(b, t, from) {
          const was = b ? MS[b - 1] : 0, miss = b && from != null ? was - from : 0;                // 上一拍没放完就按过来：最多用 650 毫秒把它赶完，再放这一拍。欠下的时间在头两三秒里补回来
          if (miss > 40 && t < MS[b]) { const c = Math.min(650, miss * .6); if (t < c) return draw[b - 1](lerp(from, was, run(t / c)), b > 2 ? 1 - smooth(0, c, t) : 1, 1, 0); t -= c * (1 - smooth(c, 4 * c, t)); }
          draw[b](t, 1, 1, from);
        },
        cues(b) {
          const pan = i => clamp((E[i].mid[0] - 960) / 500, -.7, .7), one = (i, v) => [[A[i] - T0[b], 'brush', { d: clamp((B[i] - A[i]) / 1000, .12, 1.4), v, pan: pan(i) }]], list = (a, z) => Array.from({ length: Math.max(0, z - a) }, (_, j) => a + j);
          if (b === 0) return list(0, F).flatMap(i => one(i, .36));
          if (b === 1) return [...((K - F) / (P.draw / 1000) > 10 ? [[A[F] - T0[1], 'rain', { d: P.draw / 1000, n: K - F, p0: 8, p1: 12, v: .3 }]] : list(F, K).flatMap(i => one(i, .3))), ...one(K, .4), [B[K] - T0[1], 'pluck', { p: 7, v: .5, d: 4 }]];
          if (b === 2) return [[A[K + 1] - T0[2], 'rain', { d: (B[N - 1] - A[K + 1]) / 1000, n: N - K - 1, p0: 10, p1: 15, v: .32 }]];
          if (b === 3) return [[go[0] + trip[0], 'dot', { p: 5, v: .35, pan: -.6 }], [go[1] + trip[1], 'rain', { d: (LAND - go[1] - trip[1]) / 1000, n: N - 1, p0: 6, p1: 14, v: .36 }]];
          return [[bk[N - 1] + trip[N - 1], 'rain', { d: (B2 - bk[N - 1] - trip[N - 1]) / 1000, n: N - 1, p0: 14, p1: 7, v: .32 }], [HIT, 'pluck', { p: 7, v: .5, d: 5 }]];
        },
      };
    },
  });
})();
