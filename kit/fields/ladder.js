/* 尺阶　一个大得没法想的数，换成身边的尺子，一级一级退远。
   先把数换成面积（1 平方毫米＝几次、几个人、几块钱都行），再看这块面积等于多少张海报、多少个足球场、多少个地球。
   镜头只有一个变量：画面横着有多少米，取对数匀着走。右上「离地」、左下比例尺、参照物的个数，全是当场算的，没有一个是手填的。
   红的永远是同一样东西：上一级那一整堆。镜头一退，它缩到正中，这一级的参照物围着它铺开。
   样板数据：Epoch AI 的训练计算量（FLOP）。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, out, run, few, mix, fmt, zoom, view } = GW;

  // 一条横线穿过这些形状，落在里面的是哪几段
  const cut = (polys, y) => { const X = []; for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i]; if ((a[1] > y) !== (b[1] > y)) X.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } X.sort((a, b) => a - b); const S = []; for (let i = 0; i + 1 < X.length; i += 2) S.push([X[i], X[i + 1]]); return S; };

  // ---------- 参照物长什么样。w、h 是米。都画在自己的正中 ----------
  const box = (w, h) => [[[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]];
  function shapeOf(ref) {
    if (ref.shape === 'lake') { const q = 2 * Math.sqrt(ref.area / Math.PI); return { kind: 'lake', w: q, h: q, edge: [Array.from({ length: 72 }, (_, i) => [q / 2 * Math.cos(i * Math.PI / 36), q / 2 * Math.sin(i * Math.PI / 36)])] }; }      // 湖画成同面积的圆
    const w = ref.w || Math.sqrt(ref.area), h = ref.h || (ref.w ? ref.area / ref.w : w); return { kind: ref.shape || 'square', w, h, edge: box(w, h) };          // 只给面积的，画成同面积的方块
  }

  // ---------- 常数 ----------
  const TAN = Math.tan(20 * Math.PI / 180);                                      // 照相机横着看 40 度：离地多高＝画面宽的一半 ÷ tan 20°
  const WIDE = 780, SIDE = 440;                                                  // 一堆最宽几像素。两边的名字和大数最宽几像素
  const FIRST_PX = 150;                                                          // 开头那一点在屏上多大：小，但看得清是个方的
  const COUNT_FROM = 10;                                                         // 十个以上一个一个放、取整数。不到十个就照面积涂，写一位小数
  const MOST = 900;                                                              // 一堆最多画几格，再多就一格代表十个，并写在屏上
  const HOLD = 700, ONE = 900, DROP = 420, REST = 1300;                          // 毫秒：镜头停稳后空一下，第一个放好后等一下，一个落多久，铺完静多久
  const MIN_CAM = 3000;                                                          // 镜头至少走几毫秒，再短就跟不上
  const FADE = 340;                                                              // 台子替上一拍的字淡掉要多久
  const MID = 540, NUM_Y = 590;                                                  // 画面正中。大数和名字的基线
  const SHAPES = { poster: 1, pitch: 1, lake: 1, square: 1 }, WAVES = [[1, 1], [.76, .7], [.54, .5], [.34, .35]], AREAS = [[16.5, 40.32], [5.5, 18.32]];          // 罚球区、球门区（米）

  // ---------- 单位怎么写 ----------
  const sig = (v, n) => +v.toPrecision(n), bare = v => String(+v.toFixed(v < 10 ? 1 : 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const metres = m => m < .001 ? `${bare(m * 1e6)} 微米` : m < .01 ? `${bare(m * 1000)} 毫米` : m < 1 ? `${bare(m * 100)} 厘米` : m < 1000 ? `${bare(m)} 米` : m < 1e7 ? `${bare(m / 1000)} 公里` : `${bare(m / 1e7)} 万公里`;
  const big = v => { const [a, u] = GW.cn(v); return u ? `${a} ${u}` : a; }, show = v => v >= 9.95 ? (v >= 1e5 ? big(v) : fmt(v)) : String(v < .1 ? sig(v, 1) : +v.toFixed(1));

  GW.field('ladder', {
    zh: '尺阶', en: 'Scale ladder', face: 'paper',
    says: '一个大得没法想的数到底有多大：换成海报、足球场、湖、地球，一级一级退远了看',
    mark: '一格＝一个参照物（一张海报、一个足球场……）。一整堆的面积＝这一条记录的量',
    data: '{ what 量的是什么, per: 一个单位面积代表几（必给）, perUnit, unit:{ name, area }（不给就是平方毫米）, first:{ name, year, v }, rungs:[{ name, year, v, lo, hi, ref:{ name, w, h 或 area（平方米）, shape, from } }], from }　一到六级，小的在前，相邻两级至少差五倍',
    nums: ['per', 'unit.area', 'first.v', 'rungs.*.v', 'rungs.*.lo', 'rungs.*.hi', 'rungs.*.ref.w', 'rungs.*.ref.h', 'rungs.*.ref.area'],
    params: {
      per: { v: 694895, min: 300000, max: 2200000, step: 5, zh: '一平方毫米代表几次（只管示例数据）', u: '次', kind: 'data' },
      fill: { v: 740, min: 520, max: 780, step: 10, zh: '一堆铺满有多高', u: '像素', kind: 'look' },
      gap: { v: .07, min: 0, max: .3, step: .01, zh: '格和格隔多开', u: '格宽', kind: 'look' },
      line: { v: 1.6, min: .8, max: 3, step: .1, zh: '线多粗', u: '像素', kind: 'look' },
      hatch: { v: 7, min: 4, max: 14, step: .5, zh: '涂面积的横线隔多开', u: '像素', kind: 'look' },
      grid: { v: .5, min: 0, max: 1, step: .05, zh: '坐标纸多浓', u: '', kind: 'look' },
      dot: { v: 9, min: 4, max: 16, step: 1, zh: '上一级缩到看不见时，至少画多大', u: '像素', kind: 'look' },
      speed: { v: .6, min: .35, max: 1, step: .05, zh: '镜头每秒退几个十倍', u: '个', kind: 'time' },
      lay: { v: 2800, min: 1500, max: 4500, step: 100, zh: '铺一堆用多久', u: '毫秒', kind: 'time' },
    },
    notData: ['参照物摆成几行几列、先铺哪一个', '上一级摆在正中，只为比大小，不是说它真的在那个地方', '上一级小过几个像素时画大了，屏上写「放大」', '涂面积的横线有几道', '湖画成同面积的圆，省、非洲、整个地球都画成同面积的方块'],
    // 参照物的尺寸、原文和网址都在 kit/rulers.tsv
    sample: P => ({
      what: '训练计算量', per: P.per, perUnit: '次', from: 'Epoch AI，2026 年 11 月，CC BY 4.0',
      first: { name: '感知机', year: 1957, v: 694894.94 },
      rungs: [
        { name: 'LeNet-5', year: 1998, v: 2.8109376e12, ref: { name: '张 A2 海报', w: .42, h: .594, shape: 'poster', from: 'ISO 216' } },
        { name: 'AlexNet', year: 2012, v: 4.7e17, ref: { name: '个足球场', w: 105, h: 68, shape: 'pitch', from: 'FIFA 推荐尺寸' } },
        { name: 'AlphaGo Zero', year: 2017, v: 6.49439910290227e20, ref: { name: '个西湖', area: 6.38e6, shape: 'lake', from: '西湖管委会，2026' } },
        { name: 'GPT-3', year: 2020, v: 3.14e23, ref: { name: '个浙江', area: 1.055e11, shape: 'square', from: '商务部外资网，2019' } },
        { name: 'GPT-4', year: 2023, v: 2.1e25, lo: 8.2e24, hi: 4.4e25, ref: { name: '个非洲', area: 3.0311e13, shape: 'square', from: '联合国人口年鉴，2015' } },
        { name: 'GPT-6 Astra', year: 2026, v: 9.4e26, lo: 5e26, hi: 2e27, ref: { name: '个地球表面', area: 5.10072e14, shape: 'square', from: 'CIA 世界概况，2019' } },
      ],
    }),

    build(S, P, D) {
      const { M, text, num, col } = S, stop = s => { throw new Error('尺阶（ladder）：' + s); }, per = D.per, unit = D.unit || { name: '平方毫米', area: 1e-6 }, areaOf = v => v / per * unit.area;          // 量 → 平方米。per：一个单位面积代表几，unit：单位面积是哪个，不给就是平方毫米

      // ---------- 数据不对就在这里说清楚，不画出一张坏的 ----------
      const wide = (s, size, f = 'sans', w = 0) => { S.g.font = GW.font(f, size, w); if ('letterSpacing' in S.g) S.g.letterSpacing = '0px'; return S.g.measureText(String(s)).width; }, fit = (s, list, f, w) => list.find(z => wide(s, z, f, w) <= SIDE) || 0;
      if (!(per > 0) || !Number.isFinite(per)) stop(`${per == null ? '没有给 per' : `per 是 ${per}，要是一个大于 0 的数`}。在数据里写 per：1 ${unit.name}代表几${D.perUnit || '个'}，例如「1 平方米站 4 个人」就写 per: 4, unit: { name: '平方米', area: 1 }。不给就没法把数换成面积`);
      if (!unit.name || !(unit.area > 0)) stop("unit 要写 name 和 area：叫什么，合多少平方米。例如 { name: '平方厘米', area: 1e-4 }");
      if (!D.first || !(D.first.v > 0)) stop('first 要给一个大于 0 的 v'); if (!D.first.name) stop('first 没有写 name'); if (!D.rungs || !D.rungs.length) stop('rungs 是空的，至少要一级'); if (D.rungs.length > 6) stop(`最多六级，这里给了 ${D.rungs.length} 级，挑几级留下`); if (wide(D.from || '', 22) > 1000) stop('from（出处）太长，一行放不下');
      D.rungs.forEach((r, i) => {
        const p = i ? D.rungs[i - 1] : D.first, f = r.ref || {}; if (!r.name) stop(`rungs 第 ${i + 1} 项没有写 name`); if (!(r.v > 0)) stop(`「${r.name}」的 v 要大于 0`); if (r.v / p.v < 5) stop(`「${r.name}」只有「${p.name}」的 ${+(r.v / p.v).toPrecision(2)} 倍。小的放前面，相邻两级至少差五倍，不然红的那一堆会盖住新的`);
        if (!(f.area > 0) && !(f.w > 0 && f.h > 0)) stop(`「${r.name}」的参照物要给 area，或者 w 和 h（都用米）`); if (f.shape && !SHAPES[f.shape]) stop(`没有「${f.shape}」这种样子，只有 ${Object.keys(SHAPES).join('、')}`); if (f.shape === 'lake' && !(f.area > 0)) stop('lake 要给 area（平方米）');
      });
      for (const r of [D.first, ...D.rungs]) if (!fit(r.name, [28], 'serif', 500)) stop(`名字「${r.name}」太长，28 号也放不下，最多十五个字上下`); for (const r of D.rungs) { if (!fit(r.ref.name, [28])) stop(`参照物的名字「${r.ref.name}」太长，28 号也放不下`); if (wide(`${D.from || ''}　${r.ref.from || ''}`, 22) > 1728) stop(`「${r.name}」那一级的出处太长，一行放不下`); }

      // ---------- 一级一级排好 ----------
      const L = D.rungs.map(r => {
        const sh = shapeOf(r.ref), one = r.ref.area || sh.w * sh.h, n = areaOf(r.v) / one, each = n >= COUNT_FROM; let group = 1; if (each) while (n / group > MOST) group *= 10;
        if (n < .05) stop(`「${r.name}」还不到一个参照物的二十分之一（${sig(n, 2)} ${r.ref.name}），换一个小一点的参照物`);
        const cells = each ? Math.max(1, Math.round(n / group)) : Math.max(1, Math.ceil(n - .02)), sw = sh.w * Math.sqrt(group), shh = sh.h * Math.sqrt(group);
        // 几列最合适：屏上能画得最大，又不缺太多角
        let best = { s: -1 }; for (let c = 1; c <= cells; c++) { const q = Math.ceil(cells / c), k = Math.min(WIDE / (c * sw), P.fill / (q * shh)), s = k * (1 - .15 * (c * q - cells) / (c * q)); if (s > best.s + 1e-12) best = { s, c, q, k }; }
        const at = i => [(i % best.c - (best.c - 1) / 2) * sw, (Math.floor(i / best.c) - (best.q - 1) / 2) * shh], list = Array.from({ length: cells }, (_, i) => at(i)), near = list.slice().sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
        // 最靠近正中的那一格放在原点：上一级缩下来正好落在它里头。其余的由近到远
        const ox = -near[0], oy = -near[1], C = list.map(([x, y]) => ({ x: x + ox, y: y + oy, d: Math.hypot(x - near[0], y - near[1]) })).sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
        const x0 = -best.c / 2 * sw + ox, y0 = -best.q / 2 * shh + oy, x1 = x0 + best.c * sw, y1 = y0 + best.q * shh, last = cells - best.c * (best.q - 1);
        const lv = { ...r, sh, n, one, each, group, C, w: sw, h: shh, k: best.k, cam: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: S.W / best.k }, x0, x1, y0, y1, solid: [[x0, y0, best.c * sw, (best.q - 1) * shh], [x0, y1 - shh, last * sw, shh]] };      // solid：整堆拼起来是哪两块（满的几行，加最后一行）
        // 涂面积用的横线：一道一道从上往下排，记下涂到这一道一共多长。线的长短加起来就是面积
        if (!each) { const rows = Math.max(8, Math.round(shh * best.k / P.hatch)), dy = shh / rows; let sum = 0; lv.dy = dy; lv.rows = []; for (let i = 0; i < rows; i++) { const y = -shh / 2 + (i + .5) * dy; for (const [a, b] of cut(sh.edge, y)) { lv.rows.push({ y, a, b, from: sum }); sum += b - a; } } lv.long = sum; }
        // 屏上写的数：一格代表几个的，就写格数乘它，和画的对得上
        lv.total = each ? cells * group : n; lv.said = show(lv.total); lv.numSize = [200, 120, 96, 64].find(z => wide(lv.said, z, 'serif', 300) + z * .084 + wide('约', z >= 180 ? 64 : 40) <= SIDE) || 64; lv.unitSize = fit(r.ref.name, [64, 48, 40, 34, 28]);
        const same = r.ref.same == null ? !r.ref.w && (sh.kind === 'lake' || sh.kind === 'square') : r.ref.same; lv.notes = [r.hi ? `推算 ${show(areaOf(r.lo) / one)}—${show(areaOf(r.hi) / one)}` : '', group > 1 ? `一格＝${group >= 1e4 ? big(group) : fmt(group)}` : '', same ? `画成同面积的${sh.kind === 'lake' ? '圆' : '方块'}` : ''].filter(Boolean);
        return lv;
      });
      const side = Math.sqrt(areaOf(D.first.v)), CAM0 = { x: 0, y: 0, w: S.W * side / FIRST_PX }, FAR = { ...CAM0, w: CAM0.w * 4 };
      const zero = { name: D.first.name, w: side, h: side, x0: -side / 2, x1: side / 2, y0: -side / 2, y1: side / 2, cam: CAM0, first: true, ms: 2800 }, ALL = [zero, ...L];

      // ---------- 时间 ----------
      L.forEach((l, i) => {
        l.go = Math.max(MIN_CAM, Math.abs(Math.log10(l.cam.w / ALL[i].cam.w)) / P.speed * 1000); l.t0 = l.go + HOLD; l.t1 = l.t0 + DROP + ONE; l.t2 = l.t1 + P.lay; l.ms = Math.round(l.t2 + REST);
        if (l.each) l.C.forEach((c, j) => { c.at = j ? l.t1 + (P.lay - DROP) * few(j / Math.max(1, l.C.length - 1)) : l.t0; });                    // 先一个，再几个，最后一大片
      });

      // ---------- 画一格 ----------
      const SOFT = mix(col.bg, col.fg, .055), LW = P.line, shrink = 1 - P.gap;
      const outline = (sh, V, x, y, s, lw, a, c) => { for (const p of sh.edge) for (let i = 0, j = p.length - 1; i < p.length; j = i++) M.line(V.X(x + p[j][0] * s), V.Y(y + p[j][1] * s), V.X(x + p[i][0] * s), V.Y(y + p[i][1] * s), lw, a, c); };
      // 认得出是什么东西的那几笔：海报一个大字、两行小字，正中空着给红点。球场的线照足球规则，中圈半径 9.15 米，罚球区 16.5×40.32 米，球门区 5.5×18.32 米
      function marks(l, X, y, x, w, h, s, lw, a, c) {
        const kind = l.sh.kind, Y = y + h / 2, m = s * Math.sqrt(l.group);
        if (kind === 'poster') { M.glyph(l.ref.word || '观', X, y + h * .25, w * .52, a, c); M.rect(x + w * .1, y + h * .86, w * .8, Math.max(1, h * .008), a * .7, c); M.rect(x + w * .1, y + h * .91, w * .5, Math.max(1, h * .008), a * .7, c); }
        if (kind === 'pitch') { M.line(X, y, X, y + h, lw, a, c); M.ring(X, Y, 9.15 * m, lw, a, c); for (const [p, q] of AREAS) { M.box(x, Y - q * m / 2, p * m, q * m, lw, a, c); M.box(x + w - p * m, Y - q * m / 2, p * m, q * m, lw, a, c); } }
      }
      function cell(l, V, c, a, grow) {
        const s = shrink * grow * V.k, w = l.w * s, h = l.h * s, X = V.X(c.x), Y = V.Y(c.y), x = X - w / 2, y = Y - h / 2, fg = col.fg, kind = l.sh.kind; if (a <= 0 || X + w < 0 || X - w > S.W || Y + h < 0 || Y - h > S.H) return;
        if (Math.min(w, h) < 9) { kind === 'lake' ? M.dot(X, Y, w / 2, a * .7, fg) : M.rect(x, y, w, h, a * .7, fg); return; }                       // 太小了，细处画不出，就涂成一块
        const lw = clamp(w * .02, .8, LW);
        if (kind === 'lake') { M.dot(X, Y, w / 2, a, SOFT); for (const [q, d] of WAVES) M.ring(X, Y, w / 2 * q, q === 1 ? lw : lw * .7, a * d, fg); return; }                 // 一圈圈水线，老地图上湖的画法
        M.rect(x, y, w, h, a, SOFT); M.box(x, y, w, h, lw, a, fg);
        marks(l, X, y, x, w, h, s, lw, a, fg);
      }
      // 墨色还剩几分：红上来，墨很快退，不混成褐色。比屏幕还大的时候不画（半路按下一拍才会遇到，不然满屏大横线压着字）
      const extent = (l, V) => Math.max(l.x1 - l.x0, l.y1 - l.y0) * V.k, inkOf = (l, V, red) => (1 - red) * (1 - red) * (1 - smooth(900, 1500, extent(l, V)));
      // 照面积涂：v 涂了几个。red 0 是墨色横线，1 是连成一片的红。first 第一格的轮廓出来了多少
      function poured(l, V, v, red, first) {
        const plain = l.sh.kind !== 'poster' && l.sh.kind !== 'pitch', s = shrink + (1 - shrink) * red, ink = inkOf(l, V, red), flat4 = l.sh.edge[0].length === 4;                              // plain：上面还有画线的，横线就细一点，免得糊
        const dy = l.dy * V.k * s, melt = 1 - smooth(2.2, 4.2, dy * S.k), mid = clamp(dy * .34, .6, 3) * (plain ? 1 : .45);          // melt：横线密到分不开了，就化成一片匀的灰，不然会起一道道假条纹
        const bar = (cx, y, p, q, h, a) => { const H = lerp(h, dy, melt), x = V.X(cx + p * s); M.rect(x, y - H / 2, V.X(cx + q * s) - x, H, lerp(a, a * h / dy, melt) * ink, col.fg); };
        for (let i = 0; i < l.C.length; i++) {
          const c = l.C[i], on = i ? smooth(i - .12, i + .02, v) : first; if (on <= 0) break; const end = clamp(v - i) * l.long, w = l.w * V.k * s, h = l.h * V.k * s, X = V.X(c.x), Y = V.Y(c.y);
          outline(l.sh, V, c.x, c.y, s, LW, on * ink, col.fg); if (ink > 0 && w > 40) marks(l, X, Y - h / 2, X - w / 2, w, h, V.k * s, LW, on * ink, col.fg);
          if (red > 0) outline(l.sh, V, c.x, c.y, s, LW, on * red, col.hot);
          if (red > 0 && flat4) { const rows = Math.floor(end / l.w + 1e-9), part = end - rows * l.w; M.rect(X - w / 2, Y - h / 2, w, rows * dy, red, col.hot); if (part > 0) M.rect(X - w / 2, Y - h / 2 + rows * dy, part * V.k * s, dy, red, col.hot); }
          for (const r of l.rows) {
            if (r.from >= end) break; const b = Math.min(r.b, r.a + end - r.from), y = V.Y(c.y + r.y * s);
            if (red > 0 && !flat4) { const H = dy + .6 * red, x = V.X(c.x + r.a * s); M.rect(x, y - H / 2, V.X(c.x + b * s) - x, H, red, col.hot); }
            if (ink > 0) bar(c.x, y, r.a, b, mid, .9);
          }
        }
      }
      // 第 j 级自己的那一堆，放到它那一拍的第 t 毫秒。red：0 还是墨色，1 已经成了红的一块。返回现在数到几
      const redOf = (l, V) => l.first ? 1 : 1 - smooth(150, 420, extent(l, V));                // 缩到多小就红到几分：只看它在屏上多大
      function pile(l, V, t, red) {
        if (red >= 1 && (l.first || extent(l, V) < P.dot)) { const q = Math.max(P.dot, extent(l, V)); M.rect(V.X((l.x0 + l.x1) / 2) - q / 2, V.Y((l.y0 + l.y1) / 2) - q / 2, q, q, 1, col.hot); return 0; }
        const back = l.sh.kind === 'lake' || !l.each && l.sh.edge[0].length === 4; if (red > 0 && back) for (const [x, y, w, h] of l.solid) M.rect(V.X(x), V.Y(y), w * V.k, h * V.k, red, col.bg);          // 有空隙的，红的底下垫一层纸，不让后面的横线透上来
        if (!l.each) { const v = l.n * ease(seg(t, l.t1, l.t2)); poured(l, V, v, red, smooth(l.t0, l.t0 + DROP, t)); return v; }
        const ink = inkOf(l, V, red); let n = 0; for (const c of l.C) { const q = seg(t, c.at, c.at + DROP); if (q <= 0) continue; cell(l, V, c, clamp(q * 2) * ink, 1 + .3 * (1 - out(q))); if (q >= .5) n++; if (red > 0 && l.sh.kind === 'lake') M.dot(V.X(c.x), V.Y(c.y), l.w * V.k / 2, clamp(q * 2) * red, col.hot); }
        if (red > 0 && l.sh.kind !== 'lake') { const a = red * smooth(l.t1, l.t2, t); for (const [x, y, w, h] of l.solid) M.rect(V.X(x), V.Y(y), w * V.k, h * V.k, a, col.hot); } return n * l.group;
      }

      // 从红的那一块垂一根线下来，写上它的名字：l 是它现在待在哪一级里头。画得比真的大，名字后面写「放大」
      const tag = (who, l) => who.name + (extent(who, { k: l.k }) < P.dot * .7 ? '（放大）' : '');
      function plumb(who, l, V, grow, a, name) {
        if (grow <= 0 || a <= 0) return; const X = V.X((who.x0 + who.x1) / 2), Y = Math.max(V.Y(who.y1), V.Y((who.y0 + who.y1) / 2) + P.dot / 2), base = MID + (l.y1 - l.y0) * l.k / 2 + 58 - Math.max(0, P.fill - 740) / 2, end = base - 34;
        if (end > Y) M.line(X, Y, X, lerp(Y, end, grow), 1.4, grow * a, col.hot); if (name) text(tag(who, l), X, base, 28, { al: 'mid', c: S.c.hot, a: grow });
      }

      // ---------- 坐标纸、比例尺、离地 ----------
      function paper(V, w) {                                                                        // 十倍一层：太密的淡掉，太疏的也淡掉，总有两层在
        const top = Math.log10(w); for (let d = Math.floor(top - 2.6); d <= Math.ceil(top); d++) { const s = Math.pow(10, d) * V.k, a = P.grid * smooth(10, 130, s) * (1 - smooth(1300, 2600, s)); if (a < .01) continue; for (let x = V.X(0) % s; x < S.W; x += s) M.rect(x - .5, 0, 1, S.H, a, col.line); for (let y = V.Y(0) % s; y < S.H; y += s) M.rect(0, y - .5, S.W, 1, a, col.line); }
      }
      function scaleBar(k, pick, a) {                                                               // 长度只用 1、2、5 开头的整数。镜头一退它就缩短，短过 116 像素换下一档。pick：照哪个远近挑档
        const lo = 116, d0 = Math.floor(Math.log10(lo / pick)), y = 938; for (let d = d0; d < d0 + 3; d++) for (let i = 0; i < 3; i++) { const v = (i === 2 ? 5 : i + 1) * Math.pow(10, d), at = v * pick, before = at / (i === 2 ? 2.5 : 2), px = v * k; if (at < lo * .98 || before > lo * 1.02) continue; const b = a * smooth(lo * .98, lo * 1.02, at) * (1 - smooth(lo * .98, lo * 1.02, before)); M.rect(96, y, px, 2, b, col.fg); M.rect(96, y - 10, 2, 12, b, col.fg); M.rect(94 + px, y - 10, 2, 12, b, col.fg); if (at >= lo && before < lo) text(metres(sig(v, 2)), 96, y - 24, 28, { a, halo: 5 }); }
      }

      // ---------- 字 ----------
      const nameSize = new Map([D.first, ...D.rungs].map(r => [r.name, fit(r.name, [64, 48, 40, 34, 28], 'serif', 500)]));
      const who = (r, a) => { text(r.year, 96, NUM_Y - 78, 28, { f: 'mono', c: S.c.sub, a }); text(r.name, 94, NUM_Y, nameSize.get(r.name), { f: 'serif', w: 500, a }); };
      // 数的时候只写数，数完了前面才加「约」：没数完的时候，那个数不是这一条的量
      function amount(l, v, a, done) {
        const z = l.numSize, w = num(done > 0 ? l.said : show(v), l.ref.name, S.W - 96, NUM_Y, z, { al: 'right', below: true, unitSize: l.unitSize, a }); text('约', S.W - 96 - w - z * .084, NUM_Y, z >= 180 ? 64 : 40, { al: 'right', c: S.c.sub, a: a * done });
        l.notes.forEach((s, i) => text(s, S.W - 96, NUM_Y + 56 + l.unitSize * 1.5 + 40 * i, 28, { al: 'right', c: S.c.sub, a: done }));
      }
      const round1 = sig(per, 1), near = Math.abs(round1 / per - 1) < .015 ? round1 : sig(per, 2), RULE = `${D.what || ''}　1 ${unit.name}＝${near === per ? '' : '约 '}${big(near)}${GW.cn(near)[1] ? '' : ' '}${D.perUnit || ''}`; if (wide(RULE, 28) > 1300) stop('what、unit、perUnit 加起来太长，左上那一行放不下');
      const firstV = show(D.first.v / per), firstSize = [200, 120, 96, 64].find(z => wide(firstV, z, 'serif', 300) <= SIDE) || 64, firstUnit = fit(unit.name, [64, 48, 40, 34, 28]) || stop(`单位「${unit.name}」太长`);

      // 镜头：第 0 拍从四倍远处凑近那一点。以后每一拍从上一拍停下的那一刻退到这一级
      const camAt = (b, t, from) => b ? zoom(from == null || from >= ALL[b - 1].ms ? ALL[b - 1].cam : camAt(b - 1, from), L[b - 1].cam)(run(t / L[b - 1].go)) : zoom(FAR, CAM0)(ease(seg(t, 0, 1700)));

      return {
        beats: [{ ms: zero.ms, zh: `${D.first.name}：${firstV} ${unit.name}` }].concat(L.map(l => ({ ms: l.ms, zh: `${l.name}：约 ${l.said} ${l.ref.name}` }))), L,
        frame(b, t, from) {
          const l = ALL[b], cam = camAt(b, t, from), V = view(cam), k0 = b && t < FADE ? S.W / camAt(b, 0, from).w : V.k; paper(V, cam.w);           // k0：刚按下去那一会儿，离地和比例尺先写着上一拍的数，等旧字淡完再动，不然两个数叠着
          const cut0 = b && from != null && from < ALL[b - 1].ms ? from : null, early = b === 1 && cut0 != null ? lerp(smooth(300, 1000, cut0), 1, smooth(0, FADE, t)) : b ? 1 : smooth(300, 1000, t);
          if (!b) { const q = side * V.k; M.rect(V.X(0) - q / 2, V.Y(0) - q / 2, q, q, smooth(0, 500, t), col.hot); }
          else {
            const v = t > l.t0 ? pile(l, V, t, 0) : 0;
            // 上一拍没放完就按了：它从停下的那一刻快快铺完，镜头一边已经在退
            const p = ALL[b - 1], tp = cut0 == null ? p.ms : lerp(cut0, p.ms, smooth(0, l.go * .2, t));
            for (let j = b - 1; j >= 0; j--) { const q = ALL[j], red = redOf(q, V); if (q.first && b === 1 && tp < 500) { const w = Math.max(P.dot, extent(q, V)); M.rect(V.X(0) - w / 2, V.Y(0) - w / 2, w, w, smooth(0, 500, tp), col.hot); } else pile(q, V, j === b - 1 ? tp : q.ms, red); if (red >= 1) break; }
            // 红的是谁：从它身上垂一根线下来，写上名字。上一拍那根线慢慢退掉（上面的字由台子淡掉）
            plumb(p, l, V, smooth(.72, .95, run(t / l.go)), 1, true); if (b > 1) plumb(ALL[b - 2], p, V, cut0 == null ? 1 : smooth(.72, .95, run(cut0 / p.go)), 1 - smooth(0, FADE, t), false);
            const a = smooth(l.t0, l.t0 + DROP, t); who(l, a); amount(l, v, l.each ? smooth(l.t0 + DROP * .6, l.t0 + DROP * 1.2, t) : Math.min(smooth(.05, .25, v / Math.min(1, l.n)), smooth(l.t1, l.t1 + 300, t)), smooth(l.t2, l.t2 + 500, t));
          }
          if (!b) { const a = smooth(1500, 2200, t); who(D.first, a); num(firstV, unit.name, S.W - 96, NUM_Y, firstSize, { al: 'right', below: true, unitSize: firstUnit, a }); }
          text(RULE, 96, 110, 28, { c: S.c.sub, a: early, halo: 5 }); text(`离地 ${metres(sig(S.W / k0 / 2 / TAN, 2))}`, S.W - 96, 110, 28, { al: 'right', c: S.c.sub, a: early, halo: 5 }); scaleBar(V.k, k0, early);
          const w = S.source(D.from, early); if (b && l.ref.from) text((D.from ? '　' : '') + l.ref.from, 96 + w, GW.SAFE.base, 22, { c: S.c.sub, a: smooth(l.t0, l.t0 + DROP, t) });
        },
        // 声音：退远是一阵风。一个落下响一声，一秒超过 12 声就合成一阵。涂面积是笔划纸。数清了拨一下弦
        cues(b) {
          if (!b) return [[1700, 'dot', { p: 14, v: .5 }]]; const l = L[b - 1], c = [[0, 'whoosh', { d: l.go / 1000, v: .35, up: true }]];
          if (l.each) { const R = l.C.slice(1), busy = R.some((q, i) => i >= 12 && q.at - R[i - 12].at < 1000); c.push([l.t0 + DROP, 'wood', { p: 9, v: .45 }]); if (!busy) R.forEach((q, i) => c.push([q.at + DROP, 'wood', { p: 9 + i % 5, v: .3, pan: clamp((q.x - l.cam.x) * l.k / 500, -1, 1) }])); else c.push([R[0].at + DROP, 'rain', { d: (l.t2 - R[0].at - DROP) / 1000, n: R.length, p0: 6, p1: 13, v: .4 }]); }
          else c.push([l.t1, 'brush', { d: P.lay / 1000, v: .4, pan: -.3, pan2: .3 }]);
          c.push([l.t2, l.each ? 'pluck' : 'drum', { p: 5, v: .4 }]); return c;
        },
      };
    },
  });
})();
