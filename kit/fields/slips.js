/* 竹简　一竖行＝一句话，垂下来多长＝几个字。先读一句，再一镜退到几篇、几稿并排，看谁的句子长、谁的短。
   镜头只有一个量在变：一个字在屏上多大（像素）。字大读得出。小一点只剩方格，一格还是一个字。再小连成一根细条。
   退到底以后把每一行从长到短重排，长句有几句、正中间那一句多长，都看得见。最后推回开头那一句：左右站着的，都是和它差不多长的。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, run, zoom, view, fmt } = GW;
  const fail = s => { throw new Error('竹简：' + s); };

  // ---------- 版面（1920×1080 上的像素） ----------
  const BOX = { x: 240, y: 88, right: 1462, h: 848 };                    // 几篇退到底以后排在这一块。左边写名字，右边写数
  const SPOT = { x: 640, y: 132 }, NUM = { x: 1824 };                    // 最近看的时候，那一句从哪儿垂下来。右边的数靠右
  const READ = [24, 34], CELL = [2.4, 5.5];                              // 一个字多大（像素）：READ 从方格变成字，CELL 从细条变成方格
  const LEAD = 900, HOLD = 900, LOOP = 36000;                            // 退远之前先露出左右几句。停住静多久。循环一圈
  const MARKS = '。！？，、；：';

  // 一个字、一个数、一个外文词都算一格。标点不占格，记在前一个字上：古书的句读也写在字的旁边
  const cells = s => { const o = []; for (const m of String(s).matchAll(/[\u4e00-\u9fff]|[A-Za-z]+|[0-9][0-9,.]*|[。！？，、；：]/g)) { if (!MARKS.includes(m[0])) o.push([m[0], '']); else if (o.length) o[o.length - 1][1] = m[0]; } return o; };

  // ---------- 示例数据：一段编的话，和用随机数造的五稿 ----------
  const SAY = ['先看这只碗。', '边上有一道裂。', '裂是后来磕的，不是烧的时候开的。', '没有动它，只把灯放到碗里面。', '灯转了一圈。', '有三个地方透光。', '别的地方都不透。', '拿卡尺量，透光的那几处只有两毫米。', '那几处薄，因为做碗的人用拇指按过。', '三个印子的间距一样。', '所以是一只手按的，一次按完。', '再看碗底。', '底下有一圈线，是从台子上割下来的时候留的。', '线往左边斜。', '转盘是往右转的。', '一只碗上，手做过什么，都还在。'];
  function drafts(rng) {
    const rows = [], N = 166, at = 74, who = 8, g = () => GW.gauss(rng); let near = null;
    [[31, .62], [29, .6], [30, .55], [24, .5], [15.3, .42]].forEach(([mid, sd], r) => {
      const k = 2 * Math.round(N * (r === 4 ? .75 : .5 - .03 * r)) + 1, n = Array.from({ length: k }, () => clamp(Math.round(mid * Math.exp(sd * g())), 3, 118)); if (r === 4) { near = {}; SAY.forEach((s, i) => { near[at - who + i] = s; n[at - who + i] = cells(s).length; }); } rows.push({ name: `第 ${r + 1} 稿`, n });
    });
    return { rows, pick: [4, at], near, unit: '字', what: '句', from: '示例数据' };
  }

  // ---------- 把数据理好，缺什么当场说 ----------
  function table(D) {
    const L = D && D.rows; if (!Array.isArray(L) || !L.length) fail('没有数据。要给 rows: [{ name, n: [每一句几个字] }] 或 [{ name, s: [\'原文\', …] }]'); if (L.length > 14) fail(`有 ${L.length} 行，一屏最多 14 行`);
    const rows = L.map((r, j) => { const T = r.s ? r.s.map(cells) : null, n = T ? T.map(t => t.length) : (r.n || []).slice(); if (!n.length) fail(`第 ${j + 1} 行是空的`); n.forEach((v, i) => { if (!(v >= 1)) fail(`第 ${j + 1} 行第 ${i + 1} 句的字数是 ${v}，要是 1 或更多`); }); return { name: String(r.name == null ? j + 1 : r.name), n, T }; });
    const [pr, pi] = D.pick || [rows.length - 1, 0]; if (!rows[pr] || !(rows[pr].n[pi] >= 1)) fail('pick 要写 [第几行, 第几句]，都从 0 数，还得真有这一句');
    const T = new Map(); if (rows[pr].T) rows[pr].T.forEach((t, i) => T.set(i, t)); for (const k in D.near || {}) { const t = cells(D.near[k]), v = rows[pr].n[+k]; if (v !== t.length) fail(`near 里第 ${k} 句数出来 ${t.length} 个字，n 里写的是 ${v}`); T.set(+k, t); }
    if (!T.has(pi)) fail('挑出来的那一句要给原文：near: { 第几句: \'原文\' }，不然近看没有字');
    return { rows, pr, pi, T };
  }
  const middle = a => { const b = a.slice().sort((x, y) => x - y), h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };

  GW.field('slips', {
    zh: '竹简', en: 'Hanging slips', face: 'black',
    says: '一篇文字是长句多还是短句多。几篇、几稿并排，差在哪里',
    mark: '一竖行＝一句话，一格＝一个字',
    data: '{ rows: [{ name, n: [每一句几个字，照先后] }], pick: [第几行, 第几句], near: { 第几句: 原文 }, unit, what, from }　1 到 14 行。n 也可以换成 s: [原文, …]，字数自己数',
    nums: ['rows.*.n.*', 'pick.*'],
    params: {
      long: { v: 40, min: 20, max: 60, step: 1, zh: '多少个字算长句', u: '字', kind: 'data' },
      near: { v: 46, min: 38, max: 56, step: 1, zh: '最近看的时候一个字多大', u: '像素', kind: 'look' },
      air: { v: 2.8, min: 2, max: 4, step: .1, zh: '两句之间隔多开', u: '个字', kind: 'look' },
      thick: { v: .62, min: .35, max: .9, step: .01, zh: '退远以后一根条占多宽（0—1，1 是占满）', u: '', kind: 'look' },
      dim: { v: .26, min: .1, max: .5, step: .01, zh: '没点到的还剩多亮（0—1）', u: '', kind: 'look' },
      write: { v: 150, min: 60, max: 320, step: 10, zh: '一个字写多久', u: '毫秒', kind: 'time' },
      pull: { v: 8000, min: 4000, max: 14000, step: 250, zh: '退远用多久', u: '毫秒', kind: 'time' },
      sort: { v: 3600, min: 1800, max: 7000, step: 200, zh: '从长到短排好用多久', u: '毫秒', kind: 'time' },
    },
    notData: ['左右几句露出来的先后（离红的近的先出）', '重排时谁先走（长的先走，只为看得清）', '停住以后慢慢走过去的那道亮（走的次序是先后，快慢不是）', '红的那一根退远以后画得宽一点（只为找得到）', '没点到的压暗多少'],
    sample: (P, G, rng) => drafts(rng),
    build(S, P, D) {
      const { M, g, text, num, col } = S, A = table(D), { rows, pr, pi, T } = A, R = rows.length, unit = D.unit || '字', what = D.what || '句', size = (s, z, f, w) => { g.font = GW.font(f, z, w); return g.measureText(s).width; };
      const all = rows.reduce((s, r) => s + r.n.length, 0), most = Math.max(...rows.map(r => r.n.length)); if (all > 40000) fail(`一共 ${fmt(all)} 句，超过 40,000 句一根条就细得看不见了，先挑几篇`);

      // ---- 退到底是什么样：一行一篇，一根条一句 ----
      const X0 = Math.max(BOX.x, 96 + Math.ceil(Math.max(...rows.map(r => size(r.name, 28, 'sans')))) + 26), W = BOX.right - X0, RP = Math.min(BOX.h / R, 280), flat = rows.flatMap(r => r.n).sort((a, b) => a - b), p97 = flat[Math.floor((flat.length - 1) * .97)], far = flat[flat.length - 1], tall = far > p97 * 1.7 ? p97 / .9 : far / .96;      // 一行多高照最长的那一句定。只有零星几句长得离谱的时候，才让它们垂进下一行
      const k0 = Math.min(W / (most * P.air), RP / tall), air = W / (most * k0), rp = RP / k0, Y0 = BOX.y + (BOX.h - RP * R) / 2;                                    // k0：退到底一个字高几个像素。air、rp：两句之间、两行之间隔几个字
      const near = Math.min(P.near, 830 / rows[pr].n[pi]), FULL = { x: (960 - X0) / k0, y: (540 - Y0) / k0, w: 1920 / k0 }, cx = i => (i + .5) * air;
      const close = i => ({ x: cx(i) + (960 - SPOT.x) / near, y: pr * rp + (540 - SPOT.y) / near, w: 1920 / near }), NEAR = close(pi), OUT = zoom(NEAR, FULL);

      // ---- 从长到短的次序。同样长的照先后。红的那一句站在和它一样长的那几句正当中 ----
      const rank = rows.map((r, j) => { const o = r.n.map((_, i) => i).sort((a, b) => r.n[b] - r.n[a] || a - b); if (j === pr) { const same = o.filter(i => r.n[i] === r.n[pi]), a = o.indexOf(same[0]), rest = same.filter(i => i !== pi); const mid = (r.n.length - 1) / 2 - a; rest.splice(clamp(mid > -1 && mid < same.length ? Math.round(mid) : rest.length >> 1, 0, rest.length), 0, pi); o.splice(a, same.length, ...rest); } const at = new Float64Array(r.n.length); o.forEach((i, q) => { at[i] = q; }); return at; });
      const over = rows.map(r => r.n.filter(v => v > P.long).length), mids = rows.map(r => middle(r.n)), HOME = close(rank[pr][pi]), BACK = zoom(FULL, HOME);

      // ---- 近看的时候写得出原文的有哪几句：字太多，一张字表放不下，就从最远的开始只画方格 ----
      const readable = new Set(), seen = new Set(); for (let d = 0; d < 60; d++) for (const i of d ? [pi - d, pi + d] : [pi]) { const t = T.get(i); if (!t) continue; const add = t.map(c => c[0]).filter(c => c.length === 1 && !seen.has(c)); if (seen.size + add.length > 230) { d = 99; break; } add.forEach(c => seen.add(c)); readable.add(i); }
      const ink = (s, x, y, z, a, c) => { if (s.length === 1) return M.glyph(s, x, y, z, a, c, 'serif'); g.font = GW.font('serif', z); const w = g.measureText(s).width, q = Math.min(1, z * 1.5 / w); g.save(); g.translate(x, y); g.scale(q, q); g.globalAlpha = a; g.fillStyle = GW.css(c); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };      // 数和外文词横着挤进一格

      // ---- 画一屏：镜头 c。col0(r, i) 第 i 句站在第几列。tone(r, i, x) 多浓。k 句还没写完的只画前 done 个字，only：只有红的那一句写得出字 ----
      function hang(c, place, tone, { done = 1e9, only = false } = {}) {
        const V = view(c), k = V.k, aRead = smooth(...READ, k), aCell = smooth(...CELL, k), wide = k * lerp(P.thick * air, .58, smooth(1.6, 7, k)); let n = 0;
        const one = (r, i, hot) => {
          const x = V.X(cx(place(r, i))), v = rows[r].n[i], y = V.Y(r * rp); if (x < -60 || x > 1920 || y > 1090 || y + v * k < -10) return; const right = 1 - smooth(1330, 1430, x) * smooth(k0 * 1.05, k0 * 1.6, k), a = (hot ? 1 : tone(r, i)) * right; if (a <= .003) return; n++;
          const C = hot ? col.hot : col.fg, w = hot ? Math.max(wide, 5) : wide, t = r === pr && (hot || (!only && readable.has(i))) ? T.get(i) : null, m = Math.min(v, done), read = t ? aRead : 0;
          if (aCell < 1) M.rect(x - w / 2, y, w, Math.max(.8, m * k), a * (1 - aCell), C);
          if (aCell > 0 && read < 1) for (let q = Math.max(0, Math.floor(-y / k) - 1); q < m; q++) { const Y = y + (q + .19) * k; if (Y > 1085) break; M.rect(x - w / 2, Y, w, k * .62, a * aCell * (1 - read) * (t || hot ? 1 : lerp(1, .5, aRead)), C); }
          if (read > 0) for (let q = Math.max(0, Math.floor(-y / k) - 1); q < m; q++) { const Y = y + (q + .5) * k; if (Y > 1110) break; ink(t[q][0], x, Y, k * .94, a * read, C); const p = t[q][1]; if (p) p === '。' ? M.ring(x + k * .72, Y + k * .34, k * .085, Math.max(1.2, k * .035), a * read * .8, C) : M.dot(x + k * .72, Y + k * .34, k * .05, a * read * .8, C); }
        };
        rows.forEach((r, j) => { for (let i = 0; i < r.n.length; i++) if (j !== pr || i !== pi) one(j, i, false); }); one(pr, pi, true); return n;
      }

      // ---- 时间 ----
      const len = rows[pr].n[pi], WRITE = 400 + len * P.write, B0 = WRITE + 1300, PULL = LEAD + P.pull, ROW = 110, FLY = P.sort * .5, GO = (r, i) => (P.sort - FLY) * rank[r][i] / rows[r].n.length, LIT = P.sort + 300, B2 = LIT + 700 + R * ROW + 1200, B3 = 700 + R * ROW + 1500, B4 = Math.round(P.pull * .75) + 1500;
      const base = .78, wake = (i, t) => { const d = 120 + 80 * Math.min(12, Math.abs(i - pi)); return smooth(d, d + 400, t); }, u1 = t => run(seg(t, LEAD, PULL), .35), told = k => smooth(k0 * 1.5, k0 * 1.05, k);
      const drift = (t, i, n, a) => { if (t <= 0) return a; const q = (t % LOOP) / LOOP * 1.2 - .1, d = (i / n - q) / .035; return a + (1 - a) * Math.exp(-d * d) * smooth(0, 2500, t); };
      const move = (r, i, t) => ease(seg(t, GO(r, i), GO(r, i) + FLY)), lit = t => smooth(LIT, LIT + 600, t);
      const mine = j => j === pr && Math.abs(len - mids[j]) < 1;                 // 红的那一句正好就是正中间那一档
      const names = a => rows.forEach((r, j) => text(r.name, 96, Y0 + j * RP + 24, 28, { a, c: j === pr ? null : S.c.sub }));
      const side = (j, s, a, c) => text(s, NUM.x, Y0 + j * RP + Math.min(RP * .5 + 12, 40), 48, { f: 'serif', w: 300, al: 'right', a, c });
      const head = (s, a) => text(s, NUM.x, 64, 28, { al: 'right', a, c: S.c.sub });
      const count = (v, u, a) => num(v, u, NUM.x, 610, 200, { al: 'right', a }), key = a => text(`一竖行＝一${what}话，一格＝一个${unit}`, NUM.x, 1012, 28, { al: 'right', a, c: S.c.sub });
      const beats = [{ ms: B0, zh: '一句话，几个字' }, { ms: PULL + HOLD, zh: '退远：每一稿的每一句', loop: true }, { ms: B2, zh: '从长到短排：长句有几句' }, { ms: B3, zh: '正中间那一句多长' }, { ms: B4, zh: '回到那一句' }];
      return {
        beats,
        frame(b, t, from) {
          const at = q => q === b ? t : q === b - 1 ? from : S.froms[q + 1] != null ? S.froms[q + 1] : beats[q].ms, join = smooth(0, 700, t); let src = 1;
          if (b === 0) { const m = clamp((t - 400) / P.write, 0, len); hang(NEAR, (r, i) => i, () => 0, { done: Math.floor(m) }); if (m >= 1) count(fmt(Math.floor(m)), `个${unit}`, 1); key(smooth(WRITE + 100, WRITE + 700, t)); src = smooth(300, 900, t); }
          if (b === 1) {
            const m = Math.floor(lerp(clamp((from - 400) / P.write, 0, len), len, smooth(0, 500, t)) + 1e-6), u = u1(t), c = OUT(u), k = 1920 / c.w, n = hang(c, (r, i) => i, (r, i) => drift(t - beats[1].ms, i, rows[r].n.length, base * (r === pr ? wake(i, t) : 1)), { done: t < 500 ? m : 1e9 });
            names(told(k)); if (t > LEAD) num(fmt(u >= 1 ? all : n), `${what}话`, NUM.x, 610, 96, { al: 'right', a: smooth(LEAD, LEAD + 500, t) }); key(1); src = 1;
          }
          if (b === 2) {
            const c1 = OUT(u1(from)), c = u1(from) < 1 ? zoom(c1, FULL)(ease(seg(t, 0, 700))) : FULL, L = lit(t), w = from - beats[1].ms;
            hang(c, (r, i) => lerp(i, rank[r][i], move(r, i, t)), (r, i) => { const a = lerp(w > 0 ? drift(w, i, rows[r].n.length, base) : base * (r === pr ? wake(i, from) : 1), base, join); return lerp(a, rows[r].n[i] > P.long ? 1 : P.dim, L); });
            names(1); head(`${P.long} 个${unit}以上`, L); over.forEach((v, j) => side(j, fmt(v), smooth(LIT + 400 + j * ROW, LIT + 700 + j * ROW, t))); key(1);
          }
          if (b === 3) {
            const q = from + t * 2, L = lit(from) * (1 - join); hang(FULL, (r, i) => lerp(i, rank[r][i], move(r, i, q)), (r, i) => lerp(lerp(base, rows[r].n[i] > P.long ? 1 : P.dim, L), P.dim, join));
            rows.forEach((r, j) => { const a = smooth(500 + j * ROW, 900 + j * ROW, t); if (a > 0 && !mine(j)) M.rect(X0 + r.n.length / 2 * air * k0 - 2.5, Y0 + j * RP, 5, mids[j] * k0, a, col.fg); side(j, String(mids[j]), a, mine(j) ? col.hot : null); });
            names(1); head(`正中间那一${what}，几个${unit}`, smooth(400, 900, t)); key(1);
          }
          if (b === 4) {
            const q = run(seg(t, 200, 200 + P.pull * .75), .35), c = BACK(q), k = 1920 / c.w; hang(c, (r, i) => rank[r][i], (r, i) => lerp(P.dim, r === pr ? .4 : P.dim, smooth(.2, .8, q)), { only: true });
            const a = 1 - smooth(k0 * 1.02, k0 * 1.6, k); names(a); if (a > 0) rows.forEach((r, j) => { if (!mine(j)) M.rect(view(c).X(r.n.length / 2 * air) - 2.5, view(c).Y(j * rp), 5, mids[j] * k, a * smooth(500 + j * ROW, 900 + j * ROW, from), col.fg); });
            count(fmt(len), `个${unit}`, smooth(200 + P.pull * .5, 200 + P.pull * .75, t)); key(1);
          }
          S.source(D.from, src);
        },
        cues: b => b === 0 ? [...Array.from({ length: Math.min(len, 40) }, (_, q) => [400 + (q + 1) * P.write, 'tick', { v: .3, p: 12 + q % 5 }]), [WRITE + 120, 'bell', { p: 7, v: .28, d: 3 }]]
          : b === 1 ? [[LEAD, 'whoosh', { d: P.pull / 1000 * .7, v: .3 }], [PULL - 1600, 'rain', { d: 1.5, n: Math.min(260, all), p0: 14, p1: 9, v: .3 }]]
            : b === 2 ? [[100, 'rain', { d: P.sort / 1000, n: 220, p0: 6, p1: 14, v: .32 }], [LIT, 'thud', { v: .35 }]]
              : b === 3 ? [[500 + pr * ROW + 200, 'bell', { p: 7, v: .32, d: 3 }]] : [[200, 'whoosh', { d: P.pull / 1000 * .6, v: .3 }], [200 + P.pull * .75, 'bell', { p: 7, v: .28, d: 3 }]],
      };
    },
  });
})();
