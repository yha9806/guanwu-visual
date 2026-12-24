/* 侧光　东西一动不动，只换一盏灯。灯从正面打，平平一片。灯落到贴着面，刻痕浮出来。灯绕一圈，看得见的笔画跟着换。
   一个点＝面上一小块。亮度真算：环境光＋影子×法线·灯的方向（改灯只动方位、仰角两个数）。
   长度的单位：面宽永远算 180 份，下面的尺寸都用「份」，所以换点数不会改刻痕的样子。方位从右往上数（90＝正上方），仰角从面往外数（90＝正对着面）。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, few, run, fmt, hash } = GW, RAD = Math.PI / 180;
  const WORDS = ['观', '物', '永', '石', '光'];                      // 参数「刻哪个字」只能是数，在这里对成字。别的字从 data.word 给
  // ---------- 摆在哪 ----------
  const FACE_X = 96, FACE_Y = 84, FACE_W = 1440, FACE_H = 832;       // 面最多占这么大。右边留 288 给灯的小圆，下面留一行出处
  const DIAL = { x: 1716, r: 96 };                                   // 小圆：圆心＝正对着面，圆边＝贴着面
  // ---------- 灯 ----------
  const AZ0 = 156;                                                   // 先放左边偏上：笔画和灯一平行就看不见，横（180）和捺（约 130）的正当中是 156，四种笔画都留得住
  const TURN = [[90, 1900], [0, 2300], [-90, 2300], [-180, 2300], [AZ0 - 360, 1200]], REST = 1000;      // 第三拍顺时针走：上、右、下、左各停一秒，再回到起点。[走到几度, 走多久]
  const AMB = .035;                                                  // 环境光：影子里只剩这一点
  const FLAT = .42, DIM = .25;                                       // 正面打时平地多亮。灯越低平地越暗，按仰角正弦的 DIM 次方暗下去（全补回来就没有黑了，不补又太黑）
  const SOFT = .07, SOFTER = .02;                                    // 影子的边：近处多软、每走一格再软多少
  const TEXT_IN = 450;                                               // 小圆和字多久出来（毫秒）
  // ---------- 造一块面 ----------
  // 每个像素到「外面」最近有多远（精确的欧氏距离，两趟抛物线，Felzenszwalb 与 Huttenlocher 的做法）
  function distance(inside, w, h) {
    const INF = 1e12, D = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < w * h; i++) D[i] = inside[i] ? INF : 0;
    const pass = (len, get, put) => { for (let q = 0; q < len; q++) f[q] = get(q); let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let s; do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; put(q, (q - v[k]) * (q - v[k]) + f[v[k]]); } };
    for (let x = 0; x < w; x++) pass(h, q => D[q * w + x], (q, d) => { D[q * w + x] = d; });
    for (let y = 0; y < h; y++) pass(w, q => D[y * w + q], (q, d) => { D[y * w + q] = d; });
    for (let i = 0; i < w * h; i++) D[i] = Math.sqrt(D[i]); return D;
  }
  // 把字刻进去：先把字画大，量每一处离笔画边多远，再照圆底的样子往下挖
  function carve(word, cols, rows, cut, deep) {
    const Q = 5, w = cols * Q, h = rows * Q, u = w / 180, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });                  // Q：一格里量 5×5 处，不然斜笔画会有台阶
    g.font = GW.font('serif', 100, 500); g.textBaseline = 'alphabetic'; const m = g.measureText(word), bw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, bh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, k = Math.min(h * .8 / bh, w * .86 / bw);
    g.translate(w / 2, h / 2); g.scale(k, k); g.translate(-(m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); g.fillText(word, 0, 0); g.lineJoin = 'round'; g.lineWidth = cut * .7 * u / k; g.strokeText(word, 0, 0);                     // 宋体的横太细，刀口有多宽就描粗多少
    const A = g.getImageData(0, 0, w, h).data, I = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) I[i] = A[i * 4 + 3] > 127 ? 1 : 0; const D = distance(I, w, h), Z = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let s = 0; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const e = 1 - Math.min(1, D[(y * Q + j) * w + x * Q + i] / u / cut); s += 1 - e * e; } Z[y * cols + x] = -deep * s / (Q * Q); }
    return Z;
  }
  // 石面自己的起伏：大、中、小三层。[一个起伏多宽, 多高]，单位都是份。坡都很缓，正面看不出，侧光才看得出
  const BUMPS = [[46, .55], [13, .18], [2.6, .065]];
  function noise(x, y, k) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), q = (p, r) => hash((p + 500) * 7919 + (r + 500) * 104729 + k * 1299709); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); }
  // 外面给的面：点太多就几格并一格取平均，高度换成「格」。边上凑不满一格的那几行不画
  function given(D, most) {
    const no = s => { throw new Error('侧光（rake）：' + s); }, { w, h, step } = D, z = D.z; if (!(w > 0 && h > 0) || !z || z.length !== w * h) no(`z 要正好 w×h 个高度，现在 w=${w}、h=${h}，z 有 ${z && z.length} 个`);
    if (!(step > 0)) no('要给 step：一格多宽，和高度同一个单位'); for (let i = 0; i < z.length; i++) if (typeof z[i] !== 'number' || !isFinite(z[i])) no(`第 ${Math.floor(i / w) + 1} 行第 ${i % w + 1} 个高度是空的，先把缺口补好`);
    const o = shrink(D, most); if (o.cols * o.rows < 800) no(`只有 ${o.cols}×${o.rows} 格，看不出面，至少要 800 格`); return o;
  }
  function shrink(D, most) {
    const s = Math.max(1, Math.ceil(D.w / most), Math.ceil(D.h / most * 1.6)), w = Math.floor(D.w / s), h = Math.floor(D.h / s), Z = new Float32Array(w * h), z = D.z;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) a += z[(y * s + j) * D.w + x * s + i]; Z[y * w + x] = a / (s * s) / (s * D.step); } return { cols: w, rows: h, Z, s };
  }

  GW.field('rake', {
    zh: '侧光', en: 'Raking light', face: 'black',
    says: '东西没变，换一盏灯，就露出原来看不见的',
    mark: '一个点＝面上一小块', data: '{ word: "观" } 自己刻一个字。或 { w, h, z: [w×h 个高度，一行接一行，从左上角起], step: 一格多宽（和高度同一个单位）, from }，最少 800 格，几千格以上才好看。一行多于 220 格就自动并格',
    nums: ['w', 'h', 'step', 'z.*'],
    params: {
      word: { v: 0, min: 0, max: WORDS.length - 1, step: 1, zh: '刻哪个字', names: [...WORDS], u: '', kind: 'data' },
      cols: { v: 180, min: 120, max: 220, step: 10, zh: '一行几个点', u: '个', kind: 'data' },
      deep: { v: .35, min: .15, max: .6, step: .05, zh: '刻得多深', u: '份', kind: 'data' },
      cut: { v: 3.2, min: 1.6, max: 5, step: .2, zh: '刀口多宽', u: '份', kind: 'data' },
      rough: { v: 1, min: 0, max: 2, step: .1, zh: '石面多不平', u: '倍', kind: 'data' },
      low: { v: 4, min: 3, max: 15, step: 1, zh: '灯最低到几度', u: '度', kind: 'look' },
      far: { v: 3.4, min: 1.2, max: 8, step: .2, zh: '灯离多远', u: '个面宽', kind: 'look' },
      r: { v: .54, min: .4, max: .62, step: .02, zh: '最亮的点多大', u: '格', kind: 'look' },
      lap: { v: 40, min: 24, max: 60, step: 2, zh: '停住以后灯绕一圈', u: '秒', kind: 'time' },
    },
    notData: ['点亮起来的先后', '灯越低，整张跟着提亮一些（像相机开大光圈）', '灯走多快、在哪几处停', '示例里的石面起伏是随机造的'],
    sample: P => ({ word: WORDS[P.word], from: '示例数据' }),
    build(S, P, D) {
      const { M, text, num, col } = S, ext = 'z' in D || 'w' in D, no = s => { throw new Error('侧光（rake）：' + s); };
      // ---------- 面：Z 是每个点的高度，用「格」当单位 ----------
      let cols, rows, Z, s = 1; if (ext) ({ cols, rows, Z, s } = given(D, 220)); else {
        cols = Math.round(P.cols); rows = Math.round(cols / 1.8); const c = 180 / cols, k0 = Math.floor(S.rng() * 1e6); const word = D.word == null ? WORDS[P.word] : String(D.word).trim(); if (!word || [...word].length > 3) no('word 要一到三个字，再多笔画就糊在一起了'); Z = carve(word, cols, rows, P.cut, P.deep);
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { let h = 0; BUMPS.forEach(([w, a], q) => { h += a * noise(x * c / w, y * c / w, k0 + q); }); Z[y * cols + x] = (Z[y * cols + x] + P.rough * h) / c; }
      }
      const n = cols * rows, px = Math.min(FACE_W / cols, FACE_H / rows), X0 = FACE_X + (FACE_W - px * cols) / 2 + px / 2, Y0 = FACE_Y + (FACE_H - px * rows) / 2 + px / 2, TOP = Y0 - px / 2, BOT = TOP + px * rows, DY = TOP + DIAL.r + 2;
      // 每个点朝哪边斜（往右、往上各升多少），最陡有多陡，最高有多高
      const SX = new Float32Array(n), SY = new Float32Array(n), NZ = new Float32Array(n); let gx = 0, gy = 0, high = -1e9; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x, l = Math.max(0, x - 1), r = Math.min(cols - 1, x + 1), t = Math.max(0, y - 1), b = Math.min(rows - 1, y + 1); SX[i] = (Z[y * cols + r] - Z[y * cols + l]) / (r - l); SY[i] = (Z[t * cols + x] - Z[b * cols + x]) / (b - t); NZ[i] = 1 / Math.sqrt(1 + SX[i] * SX[i] + SY[i] * SY[i]); gx = Math.max(gx, Math.abs(Z[y * cols + r] - Z[i])); gy = Math.max(gy, Math.abs(Z[b * cols + x] - Z[i])); high = Math.max(high, Z[i]); } const steep = Math.hypot(gx, gy) + .06;          // 多留 .06：影子的软边也算在里面，灯走过这个角度时不会跳
      // 谁先亮：离正中越近越早。先一个，后一大片
      const cx = (cols - 1) / 2, cy = (rows - 1) / 2, R2 = cx * cx + cy * cy, ONE = 900, FILL = 2400, IN = 420, on = new Float32Array(n), first = Math.round(cy) * cols + Math.round(cx); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; on[i] = i === first ? 0 : ONE + FILL * few(((x - cx) ** 2 + (y - cy) ** 2) / R2); }
      const LAMP = P.far * cols;                                      // 灯离面正中多远（格）
      // ---------- 灯在（方位 az，仰角 el）时，整张面 ----------
      function light(az, el, clock) {
        const ce = Math.cos(el * RAD), se = Math.sin(el * RAD), lx = LAMP * ce * Math.cos(az * RAD), ly = LAMP * ce * Math.sin(az * RAD), lz = LAMP * se, gain = FLAT * Math.pow(se, DIM - 1), paper = S.face === 'paper', R = P.r * px; let k1 = 0;
        for (let y = 0, i = 0; y < rows; y++) for (let x = 0; x < cols; x++, i++) {
          const show = clock >= 1e6 ? 1 : smooth(on[i], on[i] + IN, clock); if (show <= 0) continue;
          const vx = lx - (x - cx), vy = ly + (y - cy), vz = lz - Z[i], hor = Math.sqrt(vx * vx + vy * vy), len = Math.sqrt(hor * hor + vz * vz); let lit = (vz - SX[i] * vx - SY[i] * vy) * NZ[i] / len;                     // 法线·灯的方向
          if (lit > 0) {
            const up = vz / Math.max(hor, 1e-6); if (up < steep) {                                                                // 光比最陡的坡还陡，就不可能有影子
              const dx = vx / hor, dy = -vy / hor, h0 = Z[i], wide = Math.abs(dx) >= Math.abs(dy), q = 1 / Math.max(Math.abs(dx), Math.abs(dy)), end = (high - h0) / up + 1; let sh = 1;          // 往灯的方向走，横着多就一列一列走，竖着多就一行一行走：每一步都正好落在格线上，一格宽的棱也不会跨过去
              for (let m = 1, s = q; s < end; m++, s += q) {
                let z; if (wide) { const a = dx > 0 ? x + m : x - m, b = y + dy * s; if (a < 0 || a >= cols || b < 0 || b > rows - 1) break; const j = Math.min(b | 0, rows - 2), v = b - j; z = Z[j * cols + a] * (1 - v) + Z[j * cols + cols + a] * v; }
                else { const b = dy > 0 ? y + m : y - m, a = x + dx * s; if (b < 0 || b >= rows || a < 0 || a > cols - 1) break; const j = Math.min(a | 0, cols - 2), v = a - j; z = Z[b * cols + j] * (1 - v) + Z[b * cols + j + 1] * v; }
                const o = .5 + (h0 + up * s - z) / (SOFT + SOFTER * s); if (o < sh) { sh = o; if (sh <= 0) { sh = 0; break; } }
              }
              lit *= sh;
            }
          } else lit = 0;
          const near = LAMP / len; let v = AMB + gain * lit * near * near; if (v > .5) v = 1 - .5 * Math.exp(1 - 2 * v);                  // 离灯近的亮，按距离平方。太亮的压一压，不死白
          const k = paper ? 1 - v : v, a = show * Math.min(1, .05 + 1.05 * k); if (a > .003) k1++; M.dot(X0 + x * px, Y0 + y * px, R * Math.sqrt(.16 + .84 * k), a, col.fg);     // 纸底上反过来：暗的地方墨多
        }
        return k1;
      }
      // ---------- 右边的小圆：灯现在在哪 ----------
      function dial(az, el, a, k, ae, ak) {                              // k：已经亮了几个点。ae、ak：两个数各多浓
        const q = DIAL.r * Math.cos(el * RAD), x = DIAL.x + q * Math.cos(az * RAD), y = DY - q * Math.sin(az * RAD);
        M.ring(DIAL.x, DY, DIAL.r, 1.5, .9 * a, col.line); M.dot(DIAL.x, DY, 2.5, .9 * a, col.mute); M.line(x, y, DIAL.x, DY, 2, .8 * a, col.mute); M.dot(x, y, 11, a, col.hot);
        text('灯高', DIAL.x - DIAL.r, DY + 176, 40, { a, c: S.c.sub }); num(Math.round(el) + '°', '', DIAL.x - DIAL.r, DY + 276, 96, { a: a * ae }); text(`${fmt(k)} 点`, DIAL.x - DIAL.r, BOT, 40, { a: a * ak, c: S.c.sub });
      }
      // ---------- 灯怎么走 ----------
      const WAIT = 900, FALL = 6200, drop = (e, u) => Math.exp(lerp(Math.log(e), Math.log(P.low), u));          // 按倍数往下落：越贴近面走得越慢，看得清哪一刻浮出来
      const down = t => drop(90, run(seg(t, WAIT, WAIT + FALL), .3)), T2 = TURN.reduce((s, q) => s + q[1] + REST, 0);
      function around(t) { let a = AZ0; for (const [to, ms] of TURN) { if (t < ms) return lerp(a, to, smooth(0, ms, t)); t -= ms + REST; a = to; if (t < 0) return a; } return a - 360 * (t - 3000 * (1 - Math.exp(-t / 3000))) / (P.lap * 1000); }                                // 停住以后从静止慢慢起步，三秒后到匀速
      const FULL = ONE + FILL + IN, from0 = ext ? D.from || '出处待补' : '示例数据', source = from0 + (s > 1 ? `　一个点＝${s * s} 格` : ''); S.g.font = GW.font('sans', 22); if (S.g.measureText(source).width > 1728) no('出处太长，一行写不下，删到七十个字以内');
      const beats = [{ ms: FULL + 700, zh: '灯从正面打' }, { ms: WAIT + FALL + 1500, zh: '灯落到贴着面' }, { ms: T2, zh: '灯绕一圈', loop: true }];
      return {
        beats, light,
        frame(b, t, from) {
          let az = AZ0, el = 90, clock = 1e6, ae = 1, ak = 1; if (b === 0) clock = t; if (b === 1) { el = down(t); if (from < beats[0].ms) clock = from + t; if (from < FULL) ak = smooth(340, 640, t); } if (b === 2) { el = drop(down(from), smooth(0, 1500, t)); az = around(t); if (from < WAIT + FALL) ae = smooth(340, 640, t); }                                   // 半路按下来：灯从那一刻的高度接着落。正在变的那个数，等台子把旧的淡完再出，不然两个数叠在一起
          const a = smooth(0, TEXT_IN, clock); dial(az, el, a, light(az, el, clock), ae, ak); S.source(source, a);          // 并过格的，写在屏上。自己刻的一律写「示例数据」
        },
        cues: b => b === 0 ? [[80, 'dot', { p: 10, v: .35 }], [ONE, 'swell', { d: 2.6, v: .25 }]] : b === 1 ? [[WAIT, 'whoosh', { d: 6, v: .22 }], [WAIT + FALL, 'bell', { p: 5, v: .35, d: 4 }]] : TURN.map((q, i) => [TURN.slice(0, i + 1).reduce((s, w) => s + w[1], 0) + i * REST, 'pluck', { p: 5 + i, v: .25, pan: Math.cos(q[0] * RAD) * .5 }]),
      };
    },
  });
})();
