/* 进抽屉　一大堆混在一起的东西，按一条说得出的规则分开放。
   一格＝一笔。格子都一样大，所以哪一行长，哪一类就多。
   放不进去的留在原地，空着的抽屉也画出来（只画一格虚线：没有就是没有，不能画得比别人长）：没有的、说不准的，都是结果。

   一笔从头到尾只有一份：在画里，或者在抽屉里。飞进格子只搬、只缩放，不转，因为分类看的就是方向。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, few, fmt, zoom, mix } = GW;

  // ---------- 示例：一只罐的线稿，98 笔 ----------
  // 示例数据：坐标由程序算出，照着没有哪一件真的器物。每一笔 [阶段, x, y, x, y, …]，画面 1000×1000，照下笔的先后
  const JAR = [[0,500,120,500,910],[0,215,530,788,530],[0,380,170,622,170],[0,385,300,618,300],[0,362,870,640,870],[0,218,330,218,720],[0,782,330,782,720],[0,300,400,702,400],[0,330,905,676,905],[0,262,560,357,900],[1,382,170,388,163,405,156,430,151,464,148,500,146,536,148,570,150,596,156,612,163,618,169],[1,382,169,387,177,404,184,431,190,464,193,500,194,536,193,570,190,596,184,612,177,618,169],[1,385,185,390,208,397,231,397,254,395,277,385,300],[1,614,185,610,208,604,231,603,254,605,277,616,299],[1,384,300,363,322,335,344,310,365,286,387,267,408,251,430],[1,616,300,637,322,665,344,689,366,713,386,733,408,749,429],[1,250,430,235,457,225,484,220,511,218,539,221,565,230,593,240,620],[1,750,431,764,458,775,484,780,511,781,539,778,566,770,593,759,620],[1,240,620,259,655,281,692,304,727,326,763,344,798,362,834,370,870],[1,759,620,740,656,720,692,697,727,674,762,654,799,639,835,629,870],[1,370,870,376,877,394,882,424,887,460,889,500,890,540,889,577,887,605,882,624,876,630,870],[1,392,222,375,215,353,206,330,200,310,201,289,206,272,214,259,227,250,243,244,262,243,284,245,306,250,330,257,353,268,376,274,392],[1,608,222,624,215,648,206,670,200,691,201,711,205,728,214,741,227,750,243,756,262,757,283,755,307,750,330,743,353,732,376,726,391],[1,394,250,378,245,356,237,336,233,320,235,305,239,294,246,286,256,281,269,278,282,278,298,281,316,286,332,292,346,299,358,304,366],[1,606,250,622,244,644,238,664,234,680,236,694,239,706,246,715,256,720,268,722,282,722,298,718,316,715,333,708,346,701,358,696,366],[1,593,175,583,179,567,181,547,184,525,185,500,186,475,185,453,184,433,182,418,179,407,175],[2,385,301,394,306,412,308,438,312,467,314,500,314,533,313,563,312,589,310,605,306,614,302],[2,264,420,282,426,319,432,371,436,433,438,500,440,568,439,629,436,680,432,717,426,736,419],[2,249,439,269,446,308,451,362,456,429,459,501,460,572,459,638,457,692,451,730,447,750,440],[2,221,536,243,545,286,551,348,557,421,560,500,562,579,560,653,558,714,551,757,545,779,536],[2,222,555,244,564,288,572,348,577,420,580,501,583,580,580,651,578,712,572,755,564,778,556],[2,299,719,315,726,345,732,390,736,442,738,500,739,558,740,611,737,654,732,686,726,702,720],[2,260,455,340,545],[2,341,465,261,537],[2,340,465,420,549],[2,420,468,340,545],[2,419,469,500,550],[2,500,471,420,549],[2,500,470,580,549],[2,581,469,500,550],[2,581,468,660,545],[2,660,465,579,548],[2,660,464,740,537],[2,740,454,661,545],[2,333,595,329,701],[2,374,597,375,706],[2,415,599,418,708],[2,458,599,462,709],[2,500,600,502,710],[2,542,600,545,710],[2,584,598,587,707],[2,625,597,629,706],[2,668,594,666,702],[2,349,365,362,352,376,364,388,378,400,365],[2,401,369,412,355,425,368,438,381,450,369],[2,450,370,462,356,475,370,488,383,501,372],[2,500,369,511,357,525,370,538,382,550,371],[2,550,368,562,355,575,369,589,382,599,369],[2,600,364,612,351,625,364,637,378,650,366],[2,438,206,444,284],[2,500,215,500,291],[2,562,206,557,284],[2,610,618,656,668],[2,654,673,626,736],[2,628,741,676,790],[2,399,791,461,799],[3,762,474,704,526],[3,767,491,705,547],[3,769,510,707,568],[3,771,527,705,588],[3,771,545,703,608],[3,770,565,698,628],[3,765,582,691,648],[3,759,601,683,667],[3,750,618,675,686],[3,740,636,666,704],[3,732,654,654,723],[3,722,671,644,740],[3,710,690,637,757],[3,700,707,626,774],[3,686,725,616,791],[3,675,744,606,807],[3,665,761,598,823],[3,655,781,591,837],[3,646,798,584,853],[3,637,816,579,868],[3,641,886,777,889],[3,638,894,795,893],[3,634,901,801,902],[3,631,906,817,908],[3,628,913,827,916],[3,625,922,825,921],[3,603,208,571,237],[3,603,222,570,253],[3,603,235,569,265],[3,603,251,570,279],[3,603,263,569,295],[3,604,278,571,308]];

  // ---------- 分类的规则：看起笔到收笔往哪边走 ----------
  const KIND = ['横', '竖', '斜', '弯', '点'], DOT = 10;                                              // DOT：一笔总共不到 10（画面宽 1000）就算点
  // 一笔量四样：多长、弯多少（离两头连线最远的那一点 ÷ 连线长）、歪几度（0 是平的，90 是直立的）、朝哪边歪
  function measure(p) {
    const a = p[0], b = p[p.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], c = Math.hypot(dx, dy); let len = 0, off = 0;
    for (let j = 1; j < p.length; j++) { len += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]); off = Math.max(off, c ? Math.abs((p[j][0] - a[0]) * dy - (p[j][1] - a[1]) * dx) / c : 1e6); }
    const dir = ((Math.atan2(dy, dx) * 180 / Math.PI) % 180 + 180) % 180; return { len, bow: c ? off / c : 1e6, tilt: Math.min(dir, 180 - dir), dir };
  }
  // 放进第几个抽屉。−1 是放不进去。v 是同一个抽屉里谁挨着谁
  function sort(m, P) {
    if (m.len < DOT) return [4, m.len]; if (m.bow >= P.bow) return [3, m.bow];
    if (Math.abs(m.tilt - P.lean) < P.tol || Math.abs(m.tilt - (90 - P.lean)) < P.tol) return [-1, m.tilt];
    return m.tilt < P.lean ? [0, m.dir > 90 ? m.dir - 180 : m.dir] : m.tilt > 90 - P.lean ? [1, m.dir] : [2, m.dir];
  }

  GW.field('drawer', {
    zh: '进抽屉', en: 'Specimen drawers', face: 'paper',
    says: '一堆混在一起的东西，按一条规则分开：哪一类多、哪一类没有、哪几个说不准',
    mark: '一格＝一笔（一条记录）',
    data: '{ items: [{ p: [[x, y], …] 这一笔的样子和它原来在哪（没有样子就给 x、y：画成方块，从那里起步）, c: 第几类（从 0 数，−1 放不进去，不写就按方向自己分）}], kinds: [类名], rule: 规则叫什么, one: 第几个是红的, unit, unsure, from }　几十到几千条，五到十类。最多的一类过 200 条，rows 用 6—8',
    nums: ['items.*.c', 'items.*.x', 'items.*.y', 'items.*.p.*.*', 'one'],
    params: {
      lean: { v: 22.5, min: 16, max: 30, step: .5, zh: '歪几度以内还算横、算竖', u: '度', kind: 'data' },
      tol: { v: 9, min: 2, max: 12, step: .5, zh: '离分界几度以内算说不准', u: '度', kind: 'data' },
      bow: { v: .12, min: .05, max: .2, step: .01, zh: '中间鼓出多少才算弯', u: '倍全长', kind: 'data' },
      rows: { v: 2, min: 1, max: 8, step: 1, zh: '一个抽屉几排', u: '排', kind: 'look' },
      fill: { v: .64, min: .4, max: .86, step: .02, zh: '一笔占格子多满', u: '', kind: 'look' },
      w: { v: 2.8, min: 1.4, max: 5, step: .2, zh: '笔多粗', u: '像素', kind: 'look' },
      each: { v: 600, min: 300, max: 1500, step: 50, zh: '一类多久走完', u: '毫秒', kind: 'time' },
      fly: { v: 900, min: 500, max: 1600, step: 50, zh: '一笔飞多久', u: '毫秒', kind: 'time' },
    },
    notData: ['笔进了格子都放到一样大，原来多长多短不看了', '飞的时候走的那一点弧', '条数很多时红的那一个画大一点，不然看不见', '循环里抽屉的笔借出去、再还回来'],
    sample: () => ({ items: JAR.map(s => { const p = []; for (let j = 1; j < s.length; j += 2) p.push([s[j], s[j + 1]]); return { p }; }), kinds: KIND, rule: '一笔的走向', one: 9, unit: '笔', unsure: '说不准', from: '示例数据' }),

    build(S, P, D) {
      const { M, text, num, col } = S, n = D.items.length, kinds = D.kinds || KIND, K = kinds.length, one = D.one == null ? -1 : D.one;
      const stop = why => { throw new Error('进抽屉：' + why); };                                       // 数据不对就在这里停，不画一张错的
      if (!n) stop('items 是空的，至少要一条'); if (n > 60000) stop(`${fmt(n)} 条太多，最多 60,000 条。先并一并，一格＝几条，写在 unit 里`); if (K > 14) stop(`${K} 类太多，最多 14 类。少的几类并成「其他」`);
      if (one !== -1 && !(Number.isInteger(one) && one >= 0 && one < n)) stop(`one 是 ${one}，要在 0 到 ${n - 1} 之间（从 0 数）`);
      const has = D.items.filter(d => d.p && d.p.length > 1).length; if (has && has < n) stop(`${n} 条里只有 ${has} 条给了 p。要给就每条都给，每条至少两个点`);
      const seat = has ? 0 : D.items.filter(d => d.x != null || d.y != null).length; if (seat && seat < n) stop(`${n} 条里只有 ${seat} 条给了 x、y。要给就每条都给`); if (seat) D.items.forEach((d, i) => { if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) stop(`第 ${i + 1} 条的 x、y 要是两个数`); });
      D.items.forEach((d, i) => {
        if (d.c == null ? !has : !(Number.isInteger(d.c) && d.c >= -1 && d.c < K)) stop(`第 ${i + 1} 条的 c 是 ${d.c}。要写 0 到 ${K - 1}，放不进去的写 −1`); if (d.c == null && K !== KIND.length) stop(`第 ${i + 1} 条没有 c，自己分只会分成 ${KIND.join('、')} 五类，kinds 却有 ${K} 个`);
        if (has && !d.p.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1]))) stop(`第 ${i + 1} 条的 p 里有不是数的`);
      });

      // ---------- 版面（像素） ----------
      const LEFT = 96, RIGHT = 1824, MID = 680;                                                   // 左边放画，右边放柜子。MID 是柜子的左边
      const TOP = 112, BOTTOM = 884, PITCH = (BOTTOM - TOP) / K, DEEP = .8;                          // 柜子上下。一个抽屉最多占一行高的八成，剩下的是留白
      const COUNT = PITCH >= 100 ? 64 : PITCH >= 64 ? 48 : 34;   // 类名、个数用几号字
      const wide = (s, f, z, w) => { S.g.font = GW.font(f, z, w); return S.g.measureText(s).width; };
      const pick = (list, room, what, gap = 0) => { const z = [48, 34, 28].find(z => z <= (PITCH >= 100 ? 48 : PITCH >= 64 ? 34 : 28) && Math.max(...list.map(s => wide(s, 'serif', z, 500))) + gap <= room); return z || stop(`${what}太长，28 号字也放不下，请改短：${list.reduce((a, b) => b.length > a.length ? b : a)}`); };
      const NAME = pick(kinds, 440, '类名'), RULE_ = D.rule || '', UNSURE = D.unsure || '说不准';           // 类名最多占 440 像素。左下那行字不许碰到柜子

      // ---------- 每一笔：样子、分到哪、原来在哪 ----------
      const A = D.items.map((d, i) => {
        const p = d.p && d.p.length > 1 ? d.p : null, m = p ? measure(p) : { len: 0 }; const [c, v] = d.c != null ? [d.c, i] : sort(m, P);
        if (!p) return { i, c, v, p: null, len: 1, size: 1 };
        const xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        return { i, c, v, p: p.map(q => [q[0] - (x0 + x1) / 2, q[1] - (y0 + y1) / 2]), len: m.len, size: Math.max(x1 - x0, y1 - y0, 1), hx: (x0 + x1) / 2, hy: (y0 + y1) / 2, bw: x1 - x0, bh: y1 - y0 };
      });
      // 只给了 x、y 的：一条一个方块，从那个位置起步。方块多大照「离最近的那一条多远」的中间值定，挤成一堆的地方也分得出一块一块。屏上不小于 7 像素（几千条时放到 4）
      if (seat) {
        const xs = D.items.map(d => d.x), ys = D.items.map(d => d.y), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys), px = Math.max(w / 800, h / 850), avg = .62 * Math.max(Math.sqrt(w * h / n), Math.max(w, h) / n);
        const L = []; for (let q = 0; q < Math.min(n, 300); q++) { const a = Math.floor(q * n / Math.min(n, 300)); let m = Infinity; for (let b = 0; b < n; b++) if (b !== a) m = Math.min(m, Math.max(Math.abs(xs[a] - xs[b]), Math.abs(ys[a] - ys[b]))); L.push(m); } L.sort((a, b) => a - b);
        const side = Math.max(Math.min(avg, L[L.length >> 1] * 1.1), px * clamp(9 - n / 500, 4, 7)) || 1; for (const a of A) { a.hx = xs[a.i]; a.hy = ys[a.i]; a.dot = a.bw = a.bh = side; }
      }
      // 没给位置的：照先后从中间往外排成一盘，一个点就是一条
      if (A.some(a => a.hx == null)) { const c = 480 / Math.sqrt(n); for (const a of A) { const [x, y] = GW.disc(a.i, c); a.hx = x; a.hy = y; if (!a.p) { a.size = 1; a.dot = c * 1.25; a.bw = a.bh = a.dot; } } }
      const X0 = Math.min(...A.map(a => a.hx - a.bw / 2)), X1 = Math.max(...A.map(a => a.hx + a.bw / 2)), Y0 = Math.min(...A.map(a => a.hy - a.bh / 2)), Y1 = Math.max(...A.map(a => a.hy + a.bh / 2));

      // ---------- 抽屉：格子一样大，从底线往上码，一列一列放，所以长短就是个数 ----------
      const box = kinds.map((_, c) => A.filter(a => a.c === c).sort((a, b) => a.v - b.v || a.i - b.i)), out = A.filter(a => a.c < 0), most = Math.max(1, ...box.map(b => b.length));
      const CX = MID + Math.max(...kinds.map(k => wide(k, 'serif', NAME, 500))) + 44, CW = RIGHT - Math.max(...box.map(b => wide(fmt(b.length), 'serif', COUNT, 300))) - 44 - CX;    // 格子从哪起、最多占多宽
      const size = r => Math.min(PITCH * DEEP / r, CW / Math.ceil(most / r), 64); const NEED = has ? 16 : 9; let R = Math.min(Math.round(P.rows), most); while (size(R) < NEED && size(R + 1) > size(R)) R++;       // 一格小过 16 像素（只是方块的 9 像素）就看不清，自动加排
      const CELL = size(R), mid = c => TOP + PITCH * (c + .5), rowY = c => Math.round(mid(c) + Math.max(R * CELL / 2, COUNT * .62)) - R * CELL;          // 第 c 个抽屉的正中、上沿。抽屉比字还矮的时候贴着底线放，线不从字上穿过。底线落在整数像素上，几条线才一样浓
      if (CELL < 3) stop(`最多的一类有 ${fmt(most)} 条，一格不到 3 像素。先并一并，一格＝几条，写在 unit 里`);
      box.forEach((b, c) => b.forEach((a, j) => { a.x = CX + (Math.floor(j / R) + .5) * CELL; a.y = rowY(c) + (R - .5 - j % R) * CELL; a.s = P.fill * CELL / a.size; }));

      // ---------- 镜头：画先站在正中，再退到左边，让出柜子。只有几条、又没给样子的时候，方块最大 36 像素 ----------
      const DOTMAX = 36, side = A[0].dot || 0, fit = (x, y, w, h) => { const k = Math.min(w / (X1 - X0), h / (Y1 - Y0), side ? DOTMAX / side : 1e9); return { x: (X0 + X1) / 2 - (x + w / 2 - 960) / k, y: (Y0 + Y1) / 2 - (y + h / 2 - 540) / k, w: 1920 / k }; };
      const BIG = fit(560, 96, 800, 850), SIDE = fit(LEFT, TOP, 460, 620), Z = zoom(BIG, SIDE), SLOT = TOP + PITCH * (K - .5) + NAME * .36;                                       // SLOT：左下那行字，和最后一个抽屉的名字一样高
      const UN = pick([UNSURE], MID - LEFT - 60, 'unsure ', 28 + wide(fmt(out.length), 'serif', COUNT, 300)), RU = RULE_ ? pick([RULE_], MID - LEFT - 60, 'rule ') : NAME, MANY = out.length > 40;      // MANY：说不准的太多，一个一个框会糊成一片，合用一个大框
      const near = GW.view(SIDE), clear = (a, b) => Math.max((Math.abs(a.hx - b.hx) - (a.bw + b.bw) / 2) * near.k, (Math.abs(a.hy - b.hy) - (a.bh + b.bh) / 2) * near.k);
      out.forEach(a => { const pad = clamp(MANY ? 4 : Math.min(...out.map(b => b === a ? 99 : clear(a, b) / 2 - 4)), 4, 14); a.b = [near.X(a.hx - a.bw / 2) - pad, near.Y(a.hy - a.bh / 2) - pad, a.bw * near.k + 2 * pad, a.bh * near.k + 2 * pad]; });

      // ---------- 第 0 拍的时间：先一笔，再很多笔 ----------
      const DRAW = 4300, PEN = 700, HOLD0 = 1500; A.forEach(a => { a.t0 = 300 + DRAW * few(a.i / n); a.d0 = PEN * clamp(Math.sqrt(a.len / 300), .25, 1.2); }); const END0 = 300 + DRAW + PEN, MS0 = END0 + HOLD0;

      // ---------- 第 1 拍的时间：一类一类走，同类里先近后远 ----------
      const MOVE = 1300, LEAD = 420, REST = 180, HOLD1 = 1200, go = [], busy = box.filter(b => b.length).length, Q = Math.min(1, (16000 - MOVE - LEAD - HOLD1) / (busy * (P.each + P.fly + REST) || 1)), EACH = P.each * Q, FLY = P.fly * Q; let T = MOVE + LEAD;    // Q：类多的时候一起加快，整拍不超过 16 秒
                               // 镜头挪多久。一类动身前先亮多久。两类之间歇多久
      box.forEach((b, c) => {
        go[c] = T; if (!b.length) return; const d = b.map(a => Math.hypot(near.X(a.hx) - a.x, near.Y(a.hy) - a.y)), far = Math.max(...d); b.map((a, j) => [a, d[j]]).sort((p, q) => p[1] - q[1]).forEach(([a, q], r) => { a.t1 = T + EACH * (b.length > 1 ? r / (b.length - 1) : 0); a.d1 = FLY * (.6 + .4 * q / far); a.far = q; });          // 路越远飞得越久
        b.end = Math.max(...b.map(a => a.t1 + a.d1)); T = b.end + REST * Q;
      });
      const END1 = T, MS1 = END1 + HOLD1;

      // ---------- 第 2 拍的时间：先看放不进去的，停一下，再看空着的 ----------
      // 挨得太近、框会叠在一起的，合用一个框。红的那一个总是单独框，第一个框
      const all = out.filter(a => a.i !== one).map(a => ({ b: a.b })), span = L => { const x = Math.min(...L.map(q => q.b[0])), y = Math.min(...L.map(q => q.b[1])); return { b: [x, y, Math.max(...L.map(q => q.b[0] + q.b[2])) - x, Math.max(...L.map(q => q.b[1] + q.b[3])) - y] }; }, ring = MANY ? [span(all)] : all, hit = (p, q) => p[0] < q[0] + q[2] + 4 && q[0] < p[0] + p[2] + 4 && p[1] < q[1] + q[3] + 4 && q[1] < p[1] + p[3] + 4;
      for (let i = 0; i < ring.length; i++) for (let j = i + 1; j < ring.length; j++) if (hit(ring[i].b, ring[j].b)) { ring[i] = span([ring[i], ring[j]]); ring.splice(j, 1); i = -1; break; }
      const red = out.find(a => a.i === one), first = (red ? [{ b: red.b, hot: true }] : []).concat(ring);
      const LOOK = 1100, GAP = Math.min(420, 1600 / Math.max(1, first.length)), RING = 700; first.forEach((q, j) => { q.t2 = LOOK + (j ? 500 : 0) + GAP * j; });
      const SAY = LOOK + (first.length ? 500 + GAP * first.length + RING * .6 : 0), NONE = SAY + 1500, gone = kinds.map((_, c) => c).filter(c => !box[c].length), MS2 = NONE + gone.length * 500 + 900 + 1200;

      // ---------- 画一笔 ----------
      const ink = u => mix(col.bg, col.fg, u);
      const order = A.filter(a => a.i !== one).concat(one < 0 ? [] : [A[one]]);                              // 红的最后画，不让别的盖住
      function stroke(a, x, y, s, w, u, tint, dim = 1) {                                                        // u：画到几分，tint：墨多浓，dim：借走以后退到几分（用颜色调，不用透明，拐角才不会叠出黑点）
        if (u <= 0) return; const c = a.i === one ? mix(col.bg, col.hot, dim) : ink(tint * dim), p = a.p; if (!p) { if (a.i === one) s = Math.max(s, 11); M.rect(x - s / 2, y - s / 2, s, s, 1, c); return; }
        let left = a.len * u; for (let j = 1; j < p.length && left > 0; j++) { const L = Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]), v = L ? Math.min(1, left / L) : 1, x0 = x + p[j - 1][0] * s, y0 = y + p[j - 1][1] * s; M.line(x0, y0, x0 + (p[j][0] - p[j - 1][0]) * s * v, y0 + (p[j][1] - p[j - 1][1]) * s * v, w, 1, c); left -= L; }
      }
      const homeS = (a, V) => a.p ? V.k : a.dot * V.k, thick = (a, w) => a.i === one ? w * 1.5 : w;
      const HOMEW = k => 2.6 + 1.6 * clamp((k - near.k) / Math.max(1e-6, GW.view(BIG).k - near.k));                                       // 画里的笔：近的时候粗一点
      // ---------- 画抽屉 ----------
      const ARC = .06, HAIR = 1.2, HEAVY = 2, GRID = .45, RULE = 1;                                                        // 飞的弧有多高（占路程的几成）。格子线、抽屉底线多粗。格子线、抽屉线多浓
      function drawer(c, u) {                                                                  // u：拉开几分
        if (u <= 0) return; const y = rowY(c), b = box[c], cols = Math.ceil(b.length / R), wAll = (RIGHT - MID) * u, xr = MID + wAll, base = y + R * CELL;
        M.rect(MID, base, wAll, HEAVY, RULE, col.line);
        for (let j = 0; j <= cols; j++) { const x = CX + j * CELL; if (x > xr) break; const tall = Math.min(R, b.length - Math.max(0, j - 1) * R); M.rect(x, base - tall * CELL, HAIR, tall * CELL, GRID, col.mute); }
        for (let r = 1; r <= R; r++) { const m = Math.ceil((b.length - r + 1) / R); if (m > 0) M.rect(CX, base - r * CELL, Math.max(0, Math.min(m * CELL, xr - CX)), HAIR, GRID, col.mute); }
      }
      // 虚线框：从左上角起，顺时针一截一截画出来
      function dashed(x, y, w, h, u, c) {
        const ON = 9, OFF = 7, side = [[x, y, 1, 0, w], [x + w, y, 0, 1, h], [x + w, y + h, -1, 0, w], [x, y + h, 0, -1, h]], all = 2 * (w + h) * u; let run = 0;
        for (const [sx, sy, dx, dy, L] of side) { const m = Math.max(1, Math.round((L + OFF) / (ON + OFF))), st = (L + OFF) / m, on = st - OFF; for (let j = 0; j < m; j++) { const a = j * st, b = Math.min(a + on, all - run); if (b > a) M.line(sx + dx * a, sy + dy * a, sx + dx * b, sy + dy * b, 1.8, .9, c); } run += L; }
      }
      const dashline = (x, y, L, u) => { const m = Math.round((L + 7) / 16), st = (L + 7) / m; for (let j = 0; j < m; j++) { const a = j * st, b = Math.min(a + st - 7, L * u); if (b > a) M.line(x + a, y, x + b, y, 1.8, .6, col.sub); } };      // 空抽屉的底线也是虚的
      const label = (c, a) => text(kinds[c], MID, mid(c) + NAME * .36, NAME, { f: 'serif', w: 500, a });
      const count = (c, v, a) => num(fmt(v), '', RIGHT, mid(c) + COUNT * .36, COUNT, { al: 'right', a });

      // ---------- 循环：照原来下笔的先后，一笔一笔从抽屉里借出去，画完那只罐，再一起还回来 ----------
      const LEND = 30000, SEE = 4000, BACK = 3500, IDLE = 3500, LAP = LEND + SEE + BACK + IDLE;                       // 借多久、看多久、还多久、歇多久：41 秒一圈
      const lent = (a, t) => { if (t <= 0) return [0, 0]; const q = t % LAP, s = 1200 + (LEND - 1200) * a.i / n, u = smooth(s, s + 700, q); return [u, u * (1 - smooth(LEND + SEE, LEND + SEE + BACK, q))]; };      // 画到几分、借走几分
      const SOFT = .6;                                                                             // 第 2 拍抽屉里的笔退到多浓，让出虚线框

      // 讲的人提前按下一拍：没做完的在一秒里赶完，从按下去的那一刻接着走
      const CATCH = 1000, SWAP = 340;                                                              // SWAP：台子淡掉旧字要 340 毫秒，这期间个数先不变，免得新旧两个数叠在一起
      const late = (from, ms, t) => from == null || from >= ms ? ms : lerp(from, ms, smooth(0, CATCH, t));

      // ---------- 分抽屉的那一整屏：第 1 拍走到第 t1 毫秒的样子。第 2 拍接着用它，只是停在走完的那一刻 ----------
      // t0：第 0 拍画到哪了，tc：个数数到哪了，soft：抽屉里的笔退多浓，spare：循环走了多久
      function sorted(t0, t1, tc, soft, spare) {
        const V = GW.view(Z(GW.run(seg(t1, 0, MOVE), .4))), quiet = smooth(MOVE * .5, MOVE + 200, t1), rest = lerp(.88, .4, quiet), back = smooth(END1 - 300, END1 + 500, t1), hw = HOMEW(V.k);
        for (let c = 0; c < K; c++) if (box[c].length) drawer(c, ease(seg(t1, go[c] - LEAD, go[c] + 250)));
        for (const a of order) {
          const h = homeS(a, V), hx = V.X(a.hx), hy = V.Y(a.hy), u0 = ease(seg(t0, a.t0, a.t0 + a.d0)); if (a.c < 0) { stroke(a, hx, hy, h, thick(a, hw), u0, lerp(rest, .9, back)); continue; }
          const lit = smooth(go[a.c] - LEAD, go[a.c] - 60, t1), u = ease(seg(t1, a.t1, a.t1 + a.d1)), up = Math.sin(Math.PI * u) * ARC * a.far, s = a.p ? a.s : P.fill * CELL, [pen, q] = lent(a, spare);
          stroke(a, lerp(hx, a.x, u), lerp(hy, a.y, u) - up, Math.exp(lerp(Math.log(h), Math.log(s), u)), thick(a, lerp(hw, P.w, u)), u0, lerp(rest, .92, lit) * soft, 1 - .8 * q); if (q > 0) stroke(a, hx, hy, h, thick(a, hw), pen, .85, q);
        }
        for (let c = 0; c < K; c++) if (box[c].length) { const v = smooth(go[c] - LEAD, go[c], t1); label(c, v); count(c, box[c].reduce((k, a) => k + (tc >= a.t1 + a.d1 * .92), 0), v); }
      }

      return {
        beats: [{ ms: MS0, zh: '一堆，一笔一个样' }, { ms: MS1, zh: '一类一类走进自己的抽屉' }, { ms: MS2, zh: '放不进去的、空着的，也留着', loop: true }],
        A, box, out,
        frame(b, t, from) {
          if (b === 0) {
            const V = GW.view(BIG); let k = 0; for (const a of order) { const u = ease(seg(t, a.t0, a.t0 + a.d0)); if (t >= a.t0) k++; stroke(a, V.X(a.hx), V.Y(a.hy), homeS(a, V), thick(a, HOMEW(V.k)), u, .88); }
            num(fmt(k), D.unit || '个', LEFT, SLOT, 96, { a: smooth(300, 900, t) }); S.source(D.from, smooth(300, 900, t));
          }
          if (b === 1) { sorted(late(from, MS0, t), t, t, 1, 0); text(RULE_, LEFT, SLOT, RU, { f: 'serif', w: 500, a: smooth(MOVE * .6, MOVE + 200, t) }); S.source(D.from, Math.max(from == null ? 1 : smooth(300, 900, from), smooth(0, 500, t))); }
          if (b === 2) {
            const t1 = late(from, MS1, t); sorted(MS0, t1, t < SWAP && from != null ? Math.min(from, MS1) : t1, lerp(1, SOFT, smooth(300, LOOK, t)), t - MS2);
            for (const a of first) dashed(...a.b, ease(seg(t, a.t2, a.t2 + RING)), a.hot ? col.hot : col.sub);
            const s = smooth(SAY, SAY + 500, t); const wd = text(UNSURE, LEFT, SLOT, UN, { f: 'serif', w: 500, a: s }); num(fmt(out.length), '', LEFT + wd + 28, SLOT + (COUNT - NAME) * .36, COUNT, { a: s });      // 数紧跟着词。靠右放会和旁边的类名连成「4 点」
            gone.forEach((c, j) => { const q = NONE + 500 * j; const v = ease(seg(t, q, q + 900)); dashline(MID, rowY(c) + R * CELL + HEAVY / 2, RIGHT - MID, v); dashed(CX, rowY(c), CELL, R * CELL, v, col.sub); const a = smooth(q, q + 500, t); label(c, a); count(c, 0, a); });
            S.source(D.from);
          }
        },
        // 声音：东西落下那一刻才响。一类一阵，越往下音越低
        cues: b => b === 0 ? [[300, 'brush', { d: .6, v: .3 }], [900, 'rain', { d: 4, n: Math.min(n, 400), p0: 9, p1: 12, v: .28 }], [END0, 'dot', { p: 10, v: .3 }]]
          : b === 1 ? box.flatMap((q, c) => q.length ? [[q.end - EACH - 120, 'rain', { d: (EACH + 120) / 1000, n: Math.min(q.length, 200), p0: 13 - c, p1: 13 - c, v: .35, pan: .3 }]] : [])
            : [...first.slice(0, 6).map((a, j) => [a.t2 + RING * .5, 'dot', { p: j ? 9 : 5, v: j ? .2 : .4, pan: -.5 }]), ...gone.map((c, j) => [NONE + 500 * j, 'tick', { v: .3, pan: .4 }])],
      };
    },
  });
})();
