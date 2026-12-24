/* 观物 kit · 底座（gw.js）
   一个粒子＝一条数据。每一帧都是「第 b 拍、第 t 毫秒 → 画面」的一个函数：放完那一刻和直接跳到这一拍是同一张画。
   不依赖别的库，经典脚本，file:// 也能开。先载 gw.js，再载 gw-stage.js，然后载用得到的 fields/*.js。 */
(function (root) {
  'use strict';
  const GW = root.GW = root.GW || {};
  GW.version = '2.1.0';
  GW.fields = GW.fields || {};
  GW.W = 1920; GW.H = 1080;

  // ---------- 颜色：和 tokens.json 逐个对得上（test.mjs 会核） ----------
  GW.C = {
    paper: '#efede7', ink: '#1a1a18', ink2: '#5a5852', rule: '#b8b5ac', grey: '#8a877f', cin: '#b23f2a', cinSoft: '#cf8a7a',
    black: '#060708', dim: '#a5a39b', hot: '#ec5f3e', human: '#f3e6dc', archive: '#e4e6e1',
  };
  // 两面：纸底放实物、文字、对照。黑底放很多个点、尺度和动的东西。同一件东西在两面上换的是颜色，不是意思
  GW.FACE = {
    paper: { bg: '#efede7', fg: '#1a1a18', sub: '#5a5852', line: '#b8b5ac', mute: '#8a877f', hot: '#b23f2a' },
    black: { bg: '#060708', fg: '#efede7', sub: '#a5a39b', line: '#5a5852', mute: '#8a877f', hot: '#ec5f3e' },
  };
  // 字号只有这十档（1920×1080 上的像素）。一屏最多三档、三组字
  GW.TYPE = { source: 22, tag: 28, tick: 34, note: 40, name: 48, column: 64, main: 96, line: 120, number: 200, word: 260 };
  GW.SAFE = { left: 96, right: 1824, base: 1016 };                                    // 左边、右边、最低那一行字的基线
  const RGB = new Map();
  GW.rgb = h => { if (Array.isArray(h)) return h; let v = RGB.get(h); if (!v) { const n = parseInt(h.slice(1), 16); v = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; RGB.set(h, v); } return v; };
  GW.mix = (a, b, u) => { a = GW.rgb(a); b = GW.rgb(b); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
  GW.css = c => typeof c === 'string' ? c : `rgb(${c.map(v => Math.round(v * 255)).join(',')})`;

  // ---------- 时间：先慢后快再慢，不弹 ----------
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, u) => a + (b - a) * u;
  GW.clamp = clamp; GW.lerp = lerp;
  GW.seg = (t, a, b) => b > a ? clamp((t - a) / (b - a)) : t >= b ? 1 : 0;           // t 在 a 到 b 之间走了几分
  GW.smooth = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  GW.ease = u => { u = clamp(u); return u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
  GW.out = u => 1 - Math.pow(1 - clamp(u), 3);
  GW.run = (u, a = .3) => { u = clamp(u); return u < a ? u * u / (2 * a) / (1 - a) : u > 1 - a ? 1 - (1 - u) * (1 - u) / (2 * a) / (1 - a) : (u - a / 2) / (1 - a); };   // 头尾各慢一点，中间匀速：镜头、飞行用它
  GW.few = r => Math.cbrt(clamp(r));                                                 // 排第 r（0—1）的在什么时候出：先几个，后一大片
  GW.mid = r => .5 - Math.sin(Math.asin(1 - 2 * clamp(r)) / 3);                       // 开头稀，当中密，末尾稀
  // 关键帧连成一条平滑的线：keys = [[秒, 值], …]，log：按倍数走（尺度、镜头远近一定用它），sd：抹匀多少秒
  GW.track = (keys, { log = false, sd = .4 } = {}) => {
    const K = keys.map(([t, v]) => [t, log ? Math.log(v) : v]), at = t => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return lerp(K[i - 1][1], K[i][1], (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0])); return K[K.length - 1][1]; };
    return t => { let s = 0, w = 0; for (let i = -6; i <= 6; i++) { const x = i / 2.4, g = Math.exp(-x * x / 2); s += g * at(t + x * sd); w += g; } return log ? Math.exp(s / w) : s / w; };
  };

  // ---------- 排得匀，但不是数据：凡是用到下面几样来错开的，都要在 notData 里写明 ----------
  // 随机数：Mulberry32，Tommy Ettinger，公有领域。下一行的混合常数取自 MurmurHash3，Austin Appleby，公有领域。出处见 CREDITS.md
  GW.rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  GW.hash = i => { let x = Math.imul(i ^ 0x9E3779B9, 0x85EBCA6B); x ^= x >>> 13; x = Math.imul(x, 0xC2B2AE35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  GW.gold = i => i * .6180339887498949 % 1;
  GW.r2 = i => [(.5 + i * .7548776662466927) % 1, (.5 + i * .5698402909980532) % 1];
  GW.gauss = r => Math.sqrt(-2 * Math.log(1 - r() * .999999)) * Math.cos(6.283185307 * r());

  // ---------- 排法 ----------
  GW.GA = Math.PI * (3 - Math.sqrt(5));
  // 正好 N 个：gen(疏密) 只给得出大概几个，先把疏密调到 N 和 1.01N 之间，再匀着剔掉多出来的。少一个都报错
  GW.exactly = (N, gen, g = 1) => { let a = []; for (let k = 0; k < 12; k++) { a = gen(g); if (a.length >= N && a.length < N * 1.01 + 1) break; g *= Math.sqrt(Math.max(1, a.length) / (N * 1.004)); } const n = a.length, d = n - N; if (d < 0) throw new Error(`凑不到 ${N} 个：只有 ${n} 个`); return a.filter((_, i) => Math.floor((i + 1) * d / n) === Math.floor(i * d / n)); };
  // 数差得很远时怎么定明暗：r 是这个数的大小，c 是「半亮点」（放在多数数的附近），n 越大越陡
  GW.hill = (r, c, n = 2.3) => { const a = Math.pow(Math.abs(r), n); return a / (a + Math.pow(c, n)) || 0; };
  // 很多层叠在一起，要让叠起来是 a：一层画多浓
  GW.layer = (a, n) => 1 - Math.pow(1 - clamp(a, 0, .999), 1 / Math.max(1, n));
  GW.disc = (i, c) => { const r = c * Math.sqrt(i + .5), a = i * GW.GA; return [r * Math.cos(a), r * Math.sin(a)]; };      // 葵花点盘：点数＝面积，n 个点半径约 c√n
  // n 个格子放进 w×h：返回几列几行、一格多大、第 i 个在哪（左上角）
  GW.grid = (n, { x = 0, y = 0, w, h, aspect = 1, cols = 0, gap = 0 }) => {
    if (!cols) { cols = Math.max(1, Math.round(Math.sqrt(n * w / (h * aspect)))); while (cols < n && Math.ceil(n / cols) * (w / cols) / aspect > h + 1e-6) cols++; }
    const rows = Math.ceil(n / cols), cw = w / cols, ch = cw / aspect;
    return { cols, rows, cw, ch, w: cw - gap, h: ch - gap, W: cols * cw, H: rows * ch, at: i => [x + (i % cols) * cw + gap / 2, y + Math.floor(i / cols) * ch + gap / 2] };
  };

  // ---------- 镜头 ----------
  // 平的：{x, y, w}＝画面正中看着哪一点、整个画面有多宽（用数据自己的单位）。推拉按倍数匀着变，中心跟着宽度走，看着的那一点不会漂
  GW.zoom = (a, b) => u => { const w = Math.exp(lerp(Math.log(a.w), Math.log(b.w), u)), s = Math.abs(b.w - a.w) < 1e-9 * a.w ? u : (w - a.w) / (b.w - a.w); return { x: lerp(a.x, b.x, s), y: lerp(a.y, b.y, s), w }; };
  GW.view = (c, W = GW.W, H = GW.H) => { const k = W / c.w; return { k, X: x => W / 2 + (x - c.x) * k, Y: y => H / 2 + (y - c.y) * k, x: X => c.x + (X - W / 2) / k, y: Y => c.y + (Y - H / 2) / k }; };
  // 立体的：让 T 这一点落在屏上 (ax, ay)，离镜头 dist。el 往下看几度，az 朝哪边看
  GW.cam3 = ({ T = [0, 0, 0], ax = 960, ay = 540, dist = 1000, el = 20, az = 0, foc = 1500 }) => {
    const R = Math.PI / 180, sa = Math.sin(az * R), ca = Math.cos(az * R), se = Math.sin(el * R), ce = Math.cos(el * R), r = [ca, -sa, 0], f = [sa * ce, ca * ce, -se], u = [sa * se, ca * se, ce];
    const X = (ax - 960) * dist / foc, Y = (540 - ay) * dist / foc, C = [0, 1, 2].map(i => T[i] - f[i] * dist - r[i] * X - u[i] * Y);
    return { C, r, f, u, foc, at(x, y, z, o = [0, 0, 0, 0]) { const a = x - C[0], b = y - C[1], c = z - C[2], d = a * f[0] + b * f[1] + c * f[2], s = foc / Math.max(1e-3, d); o[0] = 960 + s * (a * r[0] + b * r[1] + c * r[2]); o[1] = 540 - s * (a * u[0] + b * u[1] + c * u[2]); o[2] = d; o[3] = s; return o; } };
  };

  // 一大片点（S.cloud）用的镜头。flat：平的，tilt：把地面放倒 el 度往远处看，(x0,y0) 落在屏上 (ax, ay)，那里一个单位＝k 像素。返回 { H, ks }，直接传给 draw。at(x, y) 告诉你一个点落在屏上哪里、多大
  const plane = (H, ks) => ({ H, ks, at: (x, y) => { const z = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / z, (H[3] * x + H[4] * y + H[5]) / z, ks / z]; } });
  GW.flat = c => { const k = GW.W / c.w; return plane([k, 0, GW.W / 2 - c.x * k, 0, k, GW.H / 2 - c.y * k, 0, 0, 1], k); };
  GW.tilt = ({ x = 0, y = 0, ax = 960, ay = 540, k = 1, el = 0, foc = 1500 }) => { const d = foc / k, s = Math.sin(el * Math.PI / 180), c = Math.cos(el * Math.PI / 180); return plane([foc / d, -ax * s / d, ax - foc * x / d + ax * s * y / d, 0, foc * c / d - ay * s / d, ay - foc * c * y / d + ay * s * y / d, 0, -s / d, 1 + s * y / d], k); };     // y 往下是走近

  // ---------- 数怎么写 ----------
  GW.fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  // 照原样写：1.5 就是 1.5，整数加逗号。算出来的一长串小数（65.33333）只留三位有效数字。tail 是小数点后面有几位
  GW.asis = n => { n = +n; const s = String(n), d = /e-/.test(s) ? 9 : (s.split('.')[1] || '').length; return n.toLocaleString('en-US', { maximumFractionDigits: d <= 3 ? d : Math.max(0, Math.min(12, 2 - Math.floor(Math.log10(Math.abs(n))))) }); }; GW.tail = n => (GW.asis(n).split('.')[1] || '').length;
  GW.cn = n => { const a = Math.abs(n), [k, u] = a >= 1e12 ? [1e12, '万亿'] : a >= 1e8 ? [1e8, '亿'] : a >= 1e4 ? [1e4, '万'] : [1, '']; const v = n / k; return [u ? (Math.abs(v) >= 100 ? GW.fmt(v) : String(+v.toFixed(1))) : GW.fmt(n), u]; };   // → ['15.4', '亿']
  // 换成身边的尺子。哪几把查得到原文、哪两把是自己定的约数，写在 rulers.tsv
  GW.RULERS = {
    area: [[.42 * .594, '张 A2 海报', 'ISO 216'], [105 * 68, '个足球场', 'FIFA 105×68 米'], [6.38e6, '个西湖', '西湖管委会 6.38 平方千米'], [1.055e11, '个浙江', '浙江陆域 10.55 万平方公里'], [3.0311e13, '个非洲', '联合国人口年鉴 2015'], [5.10072e14, '个地球表面', 'CIA 世界概况 5.10072 亿平方公里']],
    time: [[1, '秒', ''], [60, '分钟', ''], [3600, '小时', ''], [86400, '天', ''], [86400 * 365.25, '年', ''], [86400 * 365.25 * 80, '辈子', '一辈子按 80 年']],
  };
  GW.ruler = (kind, v) => { const L = GW.RULERS[kind]; let q = L[0]; for (const r of L) if (v >= r[0] * .95) q = r; const n = v / q[0]; return { n, text: n >= 100 ? GW.fmt(n) : n >= 9.95 ? GW.fmt(n) : String(+n.toFixed(1)), unit: q[1], from: q[2] }; };

  // ---------- 登记一种画法 ----------
  /* GW.field('disc', {
       zh, en, face:'black'|'paper', says:'这一种能说清什么事', mark:'一个点＝什么', data:'数据长什么样',
       params: { 名字: { v 默认, min, max, step, zh, u 单位, kind:'data'|'look'|'time' } },    // data 要从数据来。look 只管样子。time 只管快慢
       notData: ['哪几样只是样子'],
       sample(P, GW) → 示例数据（可省）,
       build(S, P, D) → { beats:[{ ms, zh, loop }], frame(b, t, from), cues(b) } })
     frame 的 t 可以大于这一拍的 ms：loop 为真的拍，放完接着往后数，画面一直动。t＝ms 时必须是一张站得住的静帧。 */
  GW.field = (name, def) => { def.name = name; GW.fields[name] = def; return def; };
  GW.defaults = name => Object.fromEntries(Object.entries(GW.fields[name].params || {}).map(([k, p]) => [k, p.v]));
})(typeof window !== 'undefined' ? window : globalThis);
