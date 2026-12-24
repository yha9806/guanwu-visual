/* 起伏　一行一次记录，一行一行往后排，排成一面有山有谷的点阵。
   横是一个量（几月），纵深是另一个量（哪一年），高低是值（海面几度）。平着看先认住一行，再铺成一面，镜头转低看山脊和谷。最后一行朱砂往里扫，扫到哪一年，最前面就画出那一年的线。
   大点是真的记录，小点和细线只是把相邻两个大点顺着连起来。远近只靠大小和浓淡，不发光。 */
(function () {
  'use strict';
  const { clamp, lerp, seg, smooth, ease, out, run, fmt } = GW;
  const WIDE = 1400, UNIT = 100;                                      // 一行多宽。示例数据存成整数，除以 100 才是度
  const NEAR = 1500;                                                  // 镜头离第一行多远：等于焦距，这时一个单位正好一个像素
  const FOG = .5, SMALL = .42, FAINT = .8, THREAD = .55;               // 最远那一行还剩几成浓。小点是大点的几成大、几成浓。串着点的那根细线几成浓
  const LOWA = .18;                                                   // 谷底压到几成浓：高的亮、低的暗，和高低说的是同一个数。山脊和谷全靠它分开
  const DIM3 = .72, DIM4 = .6, YAW = 38;                                        // 朱砂出来以后，整块布退到几成浓
  const AHEAD = 600;                                                  // 前面那条线离第一行多远（和一行的宽同一个单位）
  const VEIL = .5;                                                    // 前面的坡把后面的遮掉几成：0 是纱，1 是山。留一半，前后分得开，每一年也都还看得见
  const MOST = 24000, FEW = 18000, DEEPEST = 2700;                    // 最多放多少个真的数。连小点一起最多画多少个（再多一帧就超过 10 毫秒）。整块布最深多少。行数太多就先减小点、再把行距收紧

  const FULL = 61;                                                    // 拨到这个数就是全画。自己的数据比它多，也是全画，不会悄悄少几行

  // 公开的真数据：每行 12 个月，61 行＝1950—2010 年，单位是百分之一度
  const SEA = [
    '2311 2420 2537 2386 2303 2157 2063 2015 1967 2003 2002 2180,2419 2528 2560 2537 2479 2469 2386 2232 2144 2177 2233 2289,2452 2621 2637 2473 2371 2234 2089 2002 1963 2040 2077 2239',
    '2415 2634 2736 2703 2547 2349 2220 2145 2125 2095 2160 2244,2302 2500 2533 2297 2173 2077 1952 1933 1895 1911 2027 2130,2375 2482 2514 2422 2216 2120 2046 1963 1924 1916 1984 2119',
    '2324 2471 2590 2466 2314 2204 2147 2055 1989 1969 2057 2158,2313 2630 2763 2715 2672 2504 2383 2234 2180 2180 2239 2369,2489 2655 2709 2637 2471 2323 2231 2072 2062 2105 2152 2250',
    '2397 2590 2694 2584 2423 2257 2150 2015 2023 2086 2188 2255,2440 2559 2601 2466 2353 2183 2073 2010 2056 2027 2093 2274,2458 2666 2595 2517 2360 2236 2052 1997 1970 2007 2109 2211',
    '2402 2535 2447 2343 2303 2181 2060 2017 2002 2014 2099 2182,2381 2536 2602 2467 2397 2241 2180 2131 2100 2113 2164 2255,2415 2508 2530 2461 2193 2144 2025 1948 1967 1979 2088 2183',
    '2422 2617 2671 2701 2609 2460 2326 2254 2126 2157 2229 2335,2515 2588 2535 2426 2292 2180 2085 2017 2004 2051 2103 2225,2366 2554 2555 2498 2377 2204 2110 1984 1908 1947 2020 2128',
    '2319 2488 2511 2397 2244 2170 2125 2097 2123 2112 2168 2320,2467 2556 2709 2666 2607 2439 2247 2106 2088 2174 2247 2360,2502 2576 2553 2476 2294 2127 1969 1927 1950 2016 2061 2177',
    '2333 2458 2524 2495 2329 2160 2101 1997 1974 1988 2094 2199,2451 2666 2709 2625 2547 2501 2411 2342 2212 2258 2332 2489,2603 2648 2627 2487 2344 2176 2084 1947 1949 1980 2071 2174',
    '2329 2487 2569 2528 2435 2248 2158 2073 2015 1988 2068 2141,2355 2495 2606 2553 2371 2184 2105 1997 1914 1917 1944 2105,2351 2536 2588 2572 2511 2446 2330 2191 2156 2169 2214 2329',
    '2493 2579 2613 2529 2388 2270 2163 2025 1982 2061 2129 2247,2432 2577 2539 2473 2315 2189 2101 1966 1998 2022 2162 2294,2471 2560 2593 2558 2452 2328 2179 2105 2115 2143 2195 2297',
    '2435 2573 2646 2571 2446 2288 2126 2057 2045 2043 2123 2234,2298 2490 2594 2489 2390 2257 2110 2003 2009 2058 2126 2260,2436 2542 2540 2496 2421 2335 2250 2189 2204 2288 2457 2589',
    '2725 2823 2885 2882 2837 2743 2573 2388 2226 2222 2221 2319,2432 2512 2575 2540 2358 2230 2153 2064 2073 2062 2170 2247,2384 2483 2560 2428 2267 2184 2075 1990 1986 2026 2097 2249',
    '2431 2590 2578 2486 2335 2203 2164 2107 2113 2146 2217 2353,2560 2702 2789 2695 2596 2404 2300 2192 2200 2254 2284 2351,2476 2574 2571 2468 2318 2166 2059 1963 1944 1983 2096 2225',
    '2436 2602 2621 2554 2336 2214 2127 2086 2017 2052 2144 2261,2422 2617 2615 2515 2414 2276 2136 2070 2028 2040 2119 2229,2399 2559 2631 2515 2444 2328 2239 2139 2122 2173 2240 2375',
    '2502 2662 2772 2758 2644 2386 2184 2087 2085 2115 2184 2279,2468 2646 2707 2684 2560 2411 2261 2165 2111 2171 2207 2286,2456 2589 2575 2449 2352 2231 2117 2022 2065 2204 2227 2375',
    '2548 2625 2609 2432 2337 2243 2142 2046 2050 2062 2149 2203,2381 2552 2628 2400 2311 2166 2072 2023 2043 2052 2077 2168,2370 2608 2717 2674 2677 2615 2559 2495 2469 2464 2585 2708',
    '2812 2882 2924 2845 2736 2519 2361 2227 2131 2137 2160 2281,2423 2573 2647 2453 2364 2209 2136 2067 2008 2046 2062 2242,2401 2538 2567 2553 2427 2293 2147 2007 2064 2090 2067 2208',
    '2424 2611 2689 2599 2398 2271 2148 2024 1973 2014 2068 2173,2409 2623 2739 2644 2529 2328 2164 2132 2142 2185 2285 2405,2501 2627 2691 2541 2324 2215 2150 2125 2075 2170 2233 2360',
    '2509 2647 2612 2527 2344 2254 2126 2079 2083 2156 2288 2339,2461 2509 2523 2521 2431 2260 2161 2047 2000 1989 2061 2220,2476 2652 2622 2429 2384 2282 2220 2189 2193 2246 2261 2415',
    '2582 2681 2641 2496 2305 2161 2105 1995 1985 1931 1982 2115,2424 2639 2691 2568 2443 2319 2302 2214 2160 2139 2154 2273,2439 2553 2548 2584 2495 2409 2309 2203 2148 2164 2199 2321',
    '2470 2616 2654 2604 2475 2326 2111 1949 1928 1973 2044 2207',
  ].join(',').split(',').map(r => r.trim().split(' ').map(v => v / UNIT));

  // 过每一个真的点、又不冲过头的曲线（Fritsch 和 Butland，1984，出处见 CREDITS.md）：峰和谷永远落在真的点上，不会凭空多出一个更高的
  function smoothRow(v, k) {
    const n = v.length, d = v.slice(1).map((a, i) => a - v[i]), m = v.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])), o = [];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j <= k; j++) { const u = j / (k + 1), w = u * u, c = w * u; o.push((2 * c - 3 * w + 1) * v[i] + (c - 2 * w + u) * m[i] + (3 * w - 2 * c) * v[i + 1] + (c - w) * m[i + 1]); }
    o.push(v[n - 1]); return o;
  }

  GW.field('wave', {
    zh: '起伏', en: 'Relief of rows', face: 'black',
    says: '同一件事一次一次记下来，叠在一起，看得出哪里年年都高、哪一年不一样',
    mark: '一个大点＝一条记录（示例里是一个月的平均海温），一行＝一次（一年）。小点和细线只是把大点连起来',
    data: "{ rows: [{ name: '1950', v: [一行的数] }], cols: ['1 月', …], what: '东太平洋海面温度', unit: '℃', per: '年', rec: '个月', ticks: [标哪几列], one: 最后挑哪一行, from }　16—300 行，每行 8—200 个数，每行一样多，不能有空，一共不超过 24,000 个数",
    nums: ['rows.*.v.*', 'ticks.*'],
    params: {
      n: { v: FULL, min: 16, max: FULL, step: 1, zh: '画几行（从第一行数起，拨到头＝全画）', u: '行', kind: 'data' },
      tie: { v: 14, min: 4, max: 24, step: 1, zh: '两个大点中间连几个小点', u: '个', kind: 'look' },
      gap: { v: 30, min: 20, max: 44, step: 1, zh: '行和行隔多远', u: '单位', kind: 'look' },
      tall: { v: 300, min: 140, max: 420, step: 10, zh: '最低到最高画多高', u: '单位', kind: 'look' },
      r: { v: 5, min: 3, max: 7, step: .25, zh: '最近的大点多大', u: '像素', kind: 'look' },
      el: { v: 16, min: 10, max: 26, step: 1, zh: '镜头最后转到多低', u: '度', kind: 'look' },
      lay: { v: 8000, min: 4000, max: 12000, step: 500, zh: '一共多久铺完', u: '毫秒', kind: 'time' },
      sweep: { v: 11000, min: 6000, max: 15000, step: 500, zh: '朱砂那一行多久扫到底', u: '毫秒', kind: 'time' },
    },
    notData: ['小点和细线（连相邻两个月，不是记录）', '行和行的间距、起伏画多高', '谷底暗、山脊亮：和高低是同一个数，只为看得清', '前面的坡把后面的压暗一半', '朱砂走在两年中间时的样子（前后两年匀着过渡）', '镜头从哪边看'],
    sample: () => ({
      rows: SEA.map((v, i) => ({ name: String(1950 + i), v })), cols: Array.from({ length: 12 }, (_, i) => `${i + 1} 月`), what: '东太平洋海面温度', unit: '℃', per: '年', rec: '个月', ticks: [0, 2, 8, 11],
      from: '美国国家海洋和大气管理局（NOAA），ERSST v3b，Niño 1+2 海区月平均，1950—2010 年，公有领域',
    }),

    build(S, P, D) {
      const { M, text, num, col } = S, G = D && D.rows;
      const stop = m => { throw new Error('起伏（wave）：' + m); };
      const lack = [['what', '量的是什么，比如 气温'], ['per', '一行是一什么，比如 年'], ['rec', '一个点是一什么，比如 个月']].filter(([k]) => !(D && D[k])).map(([k, s]) => `${k}（${s}）`); if (lack.length) stop('还缺 ' + lack.join('、'));      // 这三个字要印在屏上
      if (!Array.isArray(G) || G.length < 2) stop('至少要两行，每行是 { name, v: [数] }');
      const nc = G[0].v.length; if (nc < 8) stop(`一行至少要 8 个数，才看得出起伏，现在是 ${nc} 个。这么少就直接画几根长短`);
      G.forEach((r, j) => { if (r.name == null || r.name === '') stop(`第 ${j + 1} 行没有写 name`); if (r.v.length !== nc) stop(`第 ${j + 1} 行（${r.name}）有 ${r.v.length} 个数，第 1 行有 ${nc} 个，要一样多`); r.v.forEach((v, i) => { if (typeof v !== 'number' || !isFinite(v)) stop(`第 ${j + 1} 行（${r.name}）第 ${i + 1} 个不是数。有空缺不能连，先补好并写明`); }); });
      if ((D.cols || []).length !== nc) stop(`cols 要写 ${nc} 个列名，现在是 ${(D.cols || []).length} 个`);
      const RW = P.n >= FULL ? G : G.slice(0, Math.max(2, Math.round(P.n))), n = RW.length; if (n * nc > MOST) stop(`一共 ${fmt(n * nc)} 个数，超过 ${fmt(MOST)}：点会粘成一片。先把几行并成一行`);
      const K = nc > 60 ? 0 : clamp(Math.floor((FEW / n - 1) / (nc - 1)) - 1, 0, Math.round(P.tie)), m = (nc - 1) * (K + 1) + 1, GAP = Math.min(P.gap, DEEPEST / (n - 1));     // 一行本来就有 60 个以上的数，就不用小点了
      let lo = Infinity, hi = -Infinity; for (const r of RW) for (const v of r.v) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const Z = v => (v - lo) / (hi - lo || 1) * P.tall, unit = D.unit || '', dec = D.dec == null ? 1 : D.dec;
      const H = RW.map(r => Float32Array.from(smoothRow(r.v, K), Z)), X = Float32Array.from({ length: m }, (_, i) => (i / (m - 1) - .5) * WIDE), DX = WIDE / (m - 1), big = i => i % (K + 1) === 0, RB = Math.min(P.r, DX * (K + 1) * .36);      // RB：点密的时候大点自动收小，不粘在一起
      const mean = RW[0].v.map((_, i) => RW.reduce((a, r) => a + r.v[i], 0) / n), HM = Float32Array.from(smoothRow(mean, K), Z);                                                       // 每一列的平均：前面那条灰线
      const peak = RW.map(r => r.v.indexOf(Math.max(...r.v))), one = D.one != null && D.one < n ? D.one : RW.reduce((b, r, j) => r.v[peak[j]] > RW[b].v[peak[b]] ? j : b, 0);              // 没指定就挑最高的那一行
      const p0 = peak[0], q0 = RW[0].v.indexOf(Math.min(...RW[0].v)), DEEP = (n - 1) * GAP, ticks = [];
      for (const i of D.ticks || [0, nc - 1, p0, q0]) if (i >= 0 && i < nc && ticks.every(q => Math.abs(q - i) >= (nc - 1) * .12)) ticks.push(i);                                       // 挨得太近的不标，字会叠
      const NOTE = [.42, .55, .3, .68, .82].map(u => Math.round((nc - 1) * u)).map(i => [i, Math.min(...ticks.concat(peak[one]).map(q => Math.abs(q - i)))]).sort((x, y) => y[1] - x[1])[0][0];          // 「几年平均」写在第几列底下：离月份和要写数的那个峰最远的地方
      const wide = (s, z, f) => { S.g.font = GW.font(f, z, f === 'serif' ? 300 : 0); return S.g.measureText(s).width; }, NAMES = RW.map(r => String(r.name)), longest = Math.max(...NAMES.map(s => wide(`${NAMES[0]}—${s}`, 100, 'serif'))) / 100;
      const HEAD = [96, 64, 48].find(z => longest * z < 1500); if (!HEAD) stop(`行的名字太长（${NAMES[0]}），屏上放不下，写短一点`); for (const i of ticks) if (wide(D.cols[i], 28, 'sans') > 170) stop(`列的名字太长（${D.cols[i]}），最多写六个字`);
      const LOWEST = Float32Array.from({ length: m }, (_, i) => H.reduce((a, h) => Math.min(a, h[i]), Infinity));                                                                                        // 每一列最低到过哪里：前面那排月份写在它下面，线怎么动都压不到字

      // 布前面那排月份：镜头转低以后，后面几行会从左边滑到第一行底下来，写在它们里头最低的那一处下面
      const UNDER = i => { const R = Math.PI / 180, a = Math.tan(YAW * R) * GAP / DX, b = Math.tan(P.el * R) / Math.cos(YAW * R) * GAP; let q = H[0][i]; for (let j = 1; j < n; j++) { const k = Math.round(i - j * a); if (k < 0) break; q = Math.min(q, H[j][k] + j * b); } return q; }, FOOT = new Map(ticks.map(i => [i * (K + 1), UNDER(i * (K + 1))]));

      // ---------- 时间 ----------
      const DOT0 = 700, DOT1 = 3300, LET = 700, go = i => lerp(DOT0, DOT1, i / (m - 1));                                                                                            // 第一行从 1 月长到 12 月：几时开始、几时到头。一个点长出来要多久
      const LAG = 700, at = j => 500 + (P.lay - LAG - 500) * Math.pow((j - 1) / Math.max(1, n - 2), .55);                                                                            // 第 j 行几时离开前一行：头几行看得清一行一行，后面越来越密
      const TURN = 5200, SHIFT = 1800, BACK = 2600, PAUSE = 1200, SWAY = 40000, SWING = 13;                                                                                          // 转低、挪开、往回走各要多久。揭晓前停多久。循环一圈多久、来回各摆几度

      // ---------- 镜头 ----------
      const cam = c => GW.cam3({ T: [0, c.y, c.z], ax: c.ax, ay: c.ay, dist: c.dist, el: c.el, az: c.az });
      // 自动取景：推远拉近、上下左右挪，直到整块布（和前面那条线）正好放进这个框。所以行数、间距、高低怎么改都不出边
      const BOX = [150, 1770, 250, 900], o = [0, 0, 0, 0];
      function fit(c, azs, front) {
        c = { ...c }; const ys = [0, .25, .5, .75, 1].map(u => Math.round(u * (n - 1))), pts = []; for (const j of ys) for (let i = 0; i < m; i += K + 1) pts.push([X[i], j * GAP, H[j][i]]); for (let i = 0; i < m; i += K + 1) front ? pts.push([X[i], -AHEAD, P.tall], [X[i], -AHEAD, LOWEST[i]]) : 0;
        for (let k = 0; k < 120; k++) {                                                                                                                                                // 近的点比中心挪得多，每次只挪一半，不然会来回荡、收不住
          let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const az of azs) { const V = cam({ ...c, az }); for (const p of pts) { V.at(p[0], p[1], p[2], o); x0 = Math.min(x0, o[0]); x1 = Math.max(x1, o[0]); y0 = Math.min(y0, o[1]); y1 = Math.max(y1, o[1]); } }
          c.dist *= clamp(1 + .6 * (Math.max((x1 - x0) / (BOX[1] - BOX[0]), (y1 - y0) / (BOX[3] - BOX[2])) - 1), .9, 1.15); c.ax += (BOX[0] + BOX[1] - x0 - x1) / 4; c.ay += (BOX[2] + BOX[3] - y0 - y1) / 4;
        } return c;
      }
      const pose = (el, az, front, sw = 0) => fit({ y: DEEP * .4, z: P.tall * .4, ax: 960, ay: 560, dist: 3200 + DEEP, el, az }, [az, az + sw, az + 2 * sw], front);
      const FLAT = { y: 0, z: P.tall / 2, ax: 960, ay: 560, dist: NEAR, el: 0, az: 0 };                                                                                             // 正对着第一行，像看一条线
      const HIGH = pose(32, -12, false), LOW = pose(P.el, -YAW, false, SWING), SIDE = pose(P.el + 9, -20, true), PICK = pose(P.el + 6, -22, true);
      const move = (a, b, u) => { const r = {}; for (const k in a) r[k] = k === 'dist' ? Math.exp(lerp(Math.log(a[k]), Math.log(b[k]), u)) : lerp(a[k], b[k], u); return r; };
      const sway = t => SWING * (1 - Math.cos(t / SWAY * Math.PI * 2));                                                                                                             // 从停住的地方慢慢起步，摆过去再回来
      const T1 = P.lay + 900, T2 = TURN + 500, T3 = SHIFT + P.sweep + 400;
      const see1 = t => { const c = move(FLAT, HIGH, run(seg(t, 300, P.lay + 600), .4)); c.el = lerp(FLAT.el, HIGH.el, ease(seg(t, 200, P.lay * .7))); return c; };         // 先抬高再退远：头几行一离开就看得见前后
      const see2 = (t, from) => { const c = move(see1(from), LOW, run(seg(t, 0, TURN), .4)); if (t > T2) c.az += sway(t - T2); return c; };
      const see3 = (t, from) => move(see2(from, T1), SIDE, ease(seg(t, 0, SHIFT)));
      const see4 = (t, from) => move(see3(from, T2), PICK, ease(seg(t, 0, BACK)));
      const cutAt = t => (n - 1) * run(seg(t, SHIFT, SHIFT + P.sweep), .12);                                                                                                         // 朱砂走到第几行

      // ---------- 画 ----------
      const valley = t => lerp(1, LOWA, ease(seg(t, 300, P.lay * .6))), valley2 = (t, from) => lerp(valley(from), LOWA, seg(t, 0, 1200));
      const Hj = new Float32Array(m), TMP = RW.map(() => new Float32Array(m));                                                                                                         // 草稿纸，每一帧都重写
      let C, ce, d0, d1, LW = LOWA; const fog = d => lerp(1, FOG, clamp((d - d0) / (d1 - d0))), lit = z => lerp(LW, 1, smooth(.1, .75, z / P.tall));                    // LW：谷底几成浓。只有第一行的时候整行都亮，铺开以后谷才暗下去
      function look(c) { C = cam(c); ce = Math.cos(c.el * Math.PI / 180); d0 = C.at(0, 0, 0, o)[2]; d1 = Math.max(d0 + 1, C.at(0, DEEP, 0, o)[2]); }
      function row(h, y, a, g = null) {                                                                       // 一行：先用底色把它身后被挡住的压暗，再画细线，再点上它自己。g(i)：第 i 个点长出来几分
        let qx = 0, qy = 0; for (let i = 0; i < m; i++) { C.at(X[i], y, h[i], o); const x = Math.round(o[0]), v = o[1], z = h[i] * o[3] * ce; if (i && x > qx) M.rect(qx, (qy + v) / 2 + 1, x - qx, z + 1, VEIL, col.bg); qx = x; qy = v; }     // 一条一条紧挨着，不重不漏，不然会压出梳子一样的竖纹
        let px = 0, py = 0, pa = 0; for (let i = 0; i < m; i++) { C.at(X[i], y, h[i], o); const c = THREAD * a * (g ? g(i) : 1) * fog(o[2]) * lit(h[i]), w = Math.max(1, RB * .4 * o[3]); if (i) M.line(px, py, o[0], o[1], w, Math.min(pa, c), col.fg, w, c); px = o[0]; py = o[1]; pa = c; }
        for (let i = 0; i < m; i++) { const v = g ? g(i) : 1, B = big(i); if (v <= 0) continue; C.at(X[i], y, h[i], o); M.dot(o[0], o[1], Math.max(.55, RB * o[3] * (B ? 1 : SMALL)) * v, a * fog(o[2]) * (B ? 1 : FAINT) * lit(h[i]), col.fg); }
      }
      function wire(h, y, w, a, c, r) { let px = 0, py = 0; for (let i = 0; i < m; i++) { C.at(X[i], y, h[i], o); if (i) M.line(px, py, o[0], o[1], w, a, c); px = o[0]; py = o[1]; if (r && big(i)) M.dot(px, py, r * o[3], a, c); } }      // 连成一条线，大点压在上面
      function cloth(a, e, p = -1, pa = 0, g = null) {                                                          // e(j)：第 j 行离开前一行走了几分，不给就是全铺好了，p：朱砂切在第几行，pa 多浓
        const L = [[H[0], 0]]; let y = 0, h = H[0];
        for (let j = 1; j < n; j++) { const u = e ? e(j) : 1; if (u <= 0) break; y += GAP * u; if (u < 1) { const q = TMP[j], z = H[j]; for (let i = 0; i < m; i++) q[i] = lerp(h[i], z[i], u); h = q; } else h = H[j]; L.push([h, y]); }
        for (let j = L.length - 1; j >= 0; j--) {
          if (pa && p > j && p <= j + 1) wire(cut(p), p * GAP, 4, pa, col.hot, 0); row(L[j][0], L[j][1], a, j ? null : g);
        }
        if (pa) wire(cut(p), p * GAP, 4, pa * (p <= 0 ? 1 : .6), col.hot, 0);                                     // 被前面的坡挡住的那一段也透出来一点，不会断
        return L.filter((l, j) => !e || j === 0 || e(j) > .5).length;                                    // 走过一半才算铺上
      }
      const cut = p => { const i = clamp(Math.floor(p), 0, n - 1), u = p - i, A = H[i], B = H[Math.min(n - 1, i + 1)]; for (let k = 0; k < m; k++) Hj[k] = lerp(A[k], B[k], u); return Hj; };   // 切在两行中间的时候，前后两行匀着过渡
      function ahead(p, g, u, gm) {                                                                   // 前面那条线：灰的是平均，红的是切到的那一行。两头各一根细线连回布上。u：从布上抽出来几分，gm：灰线多浓
        const h = cut(p), y = p * GAP, AT = -AHEAD * u; for (const i of [0, m - 1]) { C.at(X[i], y, h[i], o); const x = o[0], v = o[1]; C.at(X[i], AT, h[i], o); M.line(x, v, o[0], o[1], 1.5, .8 * g, col.line); }
        wire(HM, AT, 2.5, .9 * gm, col.mute, 0); wire(h, AT, 5, g, col.hot, K ? RB + 3 : 0);
        const k = NOTE * (K + 1); C.at(X[k], AT, HM[k], o); const v = o[1]; C.at(X[k], AT, LOWEST[k], o); M.line(o[0], v + 6, o[0], o[1] + 30, 2, gm, col.mute); text(`${n} ${D.per}平均`, o[0], o[1] + 62, 28, { al: 'mid', c: S.c.sub, a: gm });      // 一根短线把名字拴在灰线上，不会当成月份
      }
      const head = (s, a = 1) => num(s, D.per, 96, 168, HEAD, { a }), under = (s, a = 1, first = 1) => { const w = text(D.what, 96, 226, 28, { c: S.c.sub, a: first }); text(s, 96 + w + 28, 226, 28, { c: S.c.sub, a }); };      // 量的名字一直在，后半句换
      const tags = (y, z, a = () => 1, low = 0) => ticks.forEach(i => { const k = i * (K + 1); let v = 0; if (low) { C.at(X[k], y, HM[k], o); v = o[1] + 88 * low; } C.at(X[k], y, z(k), o); text(D.cols[i], o[0], Math.min(968, Math.max(o[1] + 68, v)), 28, { al: 'mid', c: S.c.sub, a: a(k) }); });                       // 月份永远在自己那个点的正下方
      const span = k => k > 1 ? `${NAMES[0]}—${NAMES[k - 1]}` : NAMES[0], so = k => `${fmt(k * nc)} ${D.rec}`;
      const deg = (v, x, y, size, a, c) => text(`${fmt(v, dec)} ${unit}`, x, y, size, { al: 'mid', a, c, halo: 6 });

      const beats = [{ ms: DOT1 + LET + 1000, zh: `一行＝一${D.per}` }, { ms: T1, zh: '一行一行往后铺' }, { ms: T2, zh: '镜头转低，看山脊和谷', loop: true }, { ms: T3, zh: `朱砂往里扫，前面画出那一${D.per}的线` }, { ms: BACK + PAUSE + 1300, zh: '停在最高的那一行' }];
      return {
        beats,
        frame(b, t, from) {
          let src = b ? 1 : smooth(0, 600, t);
          if (b === 0) {
            look(FLAT); LW = 1; row(H[0], 0, 1, i => out(seg(t, go(i), go(i) + LET)));
            const a = smooth(0, 600, t); head(NAMES[0], a); under(`一个${K ? '大' : ''}点＝一${D.rec}`, a, a); tags(0, () => 0, k => smooth(go(k), go(k) + 500, t));
            for (const i of p0 === q0 ? [p0] : [p0, q0]) { C.at(X[i * (K + 1)], 0, H[0][i * (K + 1)], o); deg(RW[0].v[i], o[0], o[1] - 34, 40, smooth(DOT1 + LET, DOT1 + LET + 500, t)); }
          }
          if (b === 1) {                                                                              // 第一行没长完就按了：先赶快长完，再往后铺
            look(see1(t)); LW = valley(t); const s = lerp(from, DOT1 + LET, seg(t, 0, 450)), u = ease(seg(t, 0, 2500)), k = cloth(1, j => ease(seg(t, at(j), at(j) + LAG)), -1, 0, s < DOT1 + LET ? i => out(seg(s, go(i), go(i) + LET)) : null); const A = Math.max(smooth(0, 600, from), smooth(0, 340, t)); src = A; head(span(k), A); under(so(k), smooth(340, 680, t), A); tags(0, i => FOOT.get(i) * u, i => Math.max(smooth(go(i), go(i) + 500, s), smooth(0, 340, t)));
          }
          if (b === 2) { look(see2(t, from)); LW = valley2(t, from); const s = lerp(from, T1, seg(t, 0, TURN)), k = cloth(1, j => ease(seg(s, at(j), at(j) + LAG))); head(span(k)); under(so(k), Math.max(smooth(340, 680, from), smooth(0, 340, t))); tags(0, i => FOOT.get(i) * lerp(ease(seg(from, 0, 2500)), 1, ease(seg(t, 0, 1200)))); }
          if (b === 3) {                                                                              // 朱砂先落在第一行上，从布里抽到最前面，再往里扫
            look(see3(t, from)); LW = lerp(valley2(from, T1), LOWA, seg(t, 0, SHIFT)); const g = smooth(0, 500, t), u = ease(seg(t, 400, SHIFT - 100)), gm = smooth(SHIFT - 500, SHIFT, t), p = cutAt(t); cloth(lerp(1, DIM3, u), null, p, g); ahead(p, g, u, gm);
            head(NAMES[Math.round(p)], smooth(100, 440, t)); under(''); tags(-AHEAD * u, i => lerp(FOOT.get(i), LOWEST[i], u), () => 1, u);
          }
          if (b === 4) {
            look(see4(t, from)); LW = LOWA; const v = ease(seg(t, 0, BACK)), g = Math.max(v, smooth(0, 500, from)), u = Math.max(v, ease(seg(from, 400, SHIFT - 100))), gm = Math.max(v, smooth(SHIFT - 500, SHIFT, from)), p = lerp(cutAt(from), one, v); cloth(lerp(lerp(1, DIM3, u), DIM4, v), null, p, g); ahead(p, g, u, gm);
            head(NAMES[Math.round(p)], Math.max(smooth(100, 440, from), smooth(0, 340, t))); under(''); tags(-AHEAD * u, i => lerp(FOOT.get(i), LOWEST[i], u), () => 1, u);
            const k = peak[one], x = k * (K + 1), a = smooth(BACK + PAUSE, BACK + PAUSE + 600, t); C.at(X[x], -AHEAD, H[one][x], o); deg(RW[one].v[k], o[0], o[1] - 34, 40, a); C.at(X[x], -AHEAD, HM[x], o); deg(mean[k], o[0], o[1] + 44, 28, a, S.c.sub);
          }
          S.source(D.from, src);
        },
        // 声音的高低＝那一个数的高低
        cues: b => b === 0 ? nc > 30 ? [[DOT0, 'rain', { d: (DOT1 - DOT0) / 1000, n: nc, p0: 7, p1: 12, v: .3 }]] : RW[0].v.map((v, i) => [Math.round(go(i * (K + 1)) + 120), 'dot', { p: Math.round(6 + 9 * Z(v) / P.tall), v: .3 }]) : b === 1 ? [[at(1) + LAG, 'pluck', { p: 5, v: .35 }], [at(2) + LAG, 'pluck', { p: 7, v: .3 }], [at(3) + LAG, 'rain', { d: (P.lay - at(3) - LAG) / 1000, n: n - 3, p0: 7, p1: 13, v: .35 }]] : b === 2 ? [[0, 'whoosh', { d: 5, v: .22 }]] : b === 3 ? [[SHIFT, 'swell', { d: P.sweep / 1000, v: .22 }]] : [[0, 'whoosh', { d: 2.4, v: .25 }], [BACK, 'dot', { p: 9, v: .4 }], [BACK + PAUSE, 'bell', { p: 12, v: .35, d: 4 }]],
      };
    },
  });
})();
