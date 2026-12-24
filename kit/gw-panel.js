/* 观物 kit · 调参数的面板（gw-panel.js）
   GW.panel(放在哪, 台子) → 按这种画法登记的 params 自动出滑杆，分三组：数据　样子　快慢。
   面板给做的人用，不给观众看。「复制参数」复制出一段能直接贴回代码里的 JSON，只含改过的几个。 */
(function (root) {
  'use strict';
  const GW = root.GW, KIND = [['data', '数据', '从数据来，改了就是换了一份数据'], ['look', '样子', '只管好不好看清'], ['time', '快慢', '只管多久']];
  const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
  // 数怎么念：有名字的念名字（刻哪个字），年份不加千分号，别的照这一档的小数位写，后面跟单位
  GW.readout = (p, v) => p.names ? p.names[v] : p.u === '年' && v >= 1000 ? `${v} 年` : `${GW.fmt(+v, String(p.step).includes('.') ? String(p.step).split('.')[1].length : 0)}${p.u ? ' ' + p.u : ''}`;
  /* 每个参数在哪一刻最看得出差别：[第几拍（从 0 数）, 这一拍放到几成]。0＝拨到两头也看不出，不扫。这张表是 see.mjs 量出来写进来的，别用手改。哪个参数想自己定，在它的 params 里写 see: [拍, 几成] */
  const SEE = /* see:begin */{
    bundle: { n: [1,1], layers: [1,1], nodes: [1,1], pick: [2,1], fill: [1,1], bend: [1,1], ink: 0, weave: [1,0.75], trip: 0 },
    delta: { top: [1,1], rough: [1,1], bend: [1,1], gap: [3,1], open: [1,1], thick: [1,1], land: [1,1], dim: [2,0.25], grow: [1,0.5] },
    disc: { per: [1,1], gap: [1,1], r: [1,1], g: [1,0.25], spread: [1,0.5] },
    drawer: { lean: [2,1], tol: [1,1], bow: [1,1], rows: [1,1], fill: [1,1], w: [1,1], each: [1,0.25], fly: [1,0.25] },
    dust: { n: [1,1], r: [1,1], tall: [1,1], scale: [0,1], dim: [2,1], spread: [1,0.5], turn: 0 },
    fan: { n: [1,1], dirs: [4,1], w: [1,1], ink: [2,1], glow: [2,1], size: [2,1], dim: [3,1], gather: [2,0.75] },
    flock: { n: [0,1], sep: [1,1], ws: [1,1], wp: [1,1], wa: [1,1], wc: [1,1], v: [1,1], roost: [1,1], len: [3,0.5] },
    hop: { fold: [1,1], merge: [1,1], walk: [1,0.75], rest: [1,0.75], rise: [2,1], w: [2,1], pit: [1,1] },
    ladder: { per: [1,1], fill: [2,1], gap: [2,1], line: [1,1], hatch: [5,0.75], grid: [1,0.25], dot: 0, speed: [2,0.75], lay: [5,0.75] },
    nest: { double: [3,1], rest: 0, fill: [3,1], apart: [3,1], vary: [0,1], lift: [4,0.5], tilt: [4,1], uneven: [4,0.5], block: [4,1] },
    pullback: { near: [1,0.75], pull: [1,0.75], dotAt: [1,1], size: [1,1], weave: [1,1], pick: [1,0.75], dim: [2,1], scan: [4,0.75], whole: [4,1] },
    rain: { year: [1,0.75], first: [1,0.75], slow: [0,0.75], fall: [1,0.75], ring: [0,0.75], dot: [1,1], mark: [1,1], el: [1,1] },
    rake: { word: [1,1], cols: [0,1], deep: [1,1], cut: [1,1], rough: [1,1], low: [1,1], far: [1,1], r: [0,1], lap: 0 },
    ring: { per: [3,1], dec: [1,1], R: [1,1], edge: [1,1], dim: [2,1], thick: [3,1], pace: [1,1], open: [3,0.75] },
    seriate: { rows: [0,1], cols: [0,1], noise: [1,1], way: [2,1], kr: [0,1], kc: [0,1], dot: [0,1], span: [2,0.5] },
    slips: { long: [2,1], near: [4,1], air: [4,1], thick: [1,1], dim: [3,1], write: [0,0.5], pull: [1,0.75], sort: [2,0.25] },
    split: { per: [0,1], fill: [4,1], rows: [5,1], r: [2,1], thread: [5,0.5], v: [5,0.5], drift: 0, lap: 0 },
    strata: { pick: [3,1], cut: [2,1], left: [2,1], cell: [2,1], gap: [2,1], slip: [2,1], ring: [2,0.5], near: [4,1], sweep: [2,0.75] },
    stream: { per: [4,1], wide: [4,1], r: [4,1], tail: [4,1], bend: [4,1], dark: [4,1], slow: [4,0.5], flow: [4,1], surge: [4,1] },
    trace: { few: [0,1], stop: [4,0.5], by: [3,1], draw: [1,0.5], rest: [2,0.75], cool: [2,0.5], pen: [2,1], near: [0,0.25], pale: [4,1] },
    wall: { n: [0,1], big: [3,1], at: [1,1], gap: [0,1], hi: [1,1], near: [2,0.25], speed: [1,0.75], lay: [0,0.75] },
    wave: { n: [1,1], tie: [1,1], gap: [1,1], tall: [1,1], r: [2,1], el: [2,1], lay: [1,0.75], sweep: [3,0.5] },
  }/* see:end */;
  const moment = (T, key) => { const s = T.def.params[key].see || (SEE[T.field] && SEE[T.field][key]); return s === 0 ? null : s && s[0] < T.beats.length ? { b: s[0], f: s[1] } : { b: T.b, f: Math.min(1, T.t / T.beats[T.b].ms) }; };
  GW.sees = (T, key) => !!moment(T, key);
  /* 扫一遍：一个参数从最小拨到最大，别的都不动，各截一张。截在这个参数最看得出差别的那一刻。管快慢的，几张都截在同一毫秒，不然拨多少都一样。
     one(第几张, 值, 图, 参数, 第几拍) 画好一张叫一次。end(画不出来的那几个值) 都画完了叫一次。返回一个能叫停的函数 */
  GW.sweep = function (T, key, { n = 5, k = .3, one, end } = {}) {
    const p = T.def.params[key], h = document.createElement('div'); h.style.cssText = 'position:fixed;left:-9999px;top:0;width:576px;height:324px'; h.setAttribute('aria-hidden', 'true'); document.body.appendChild(h); const skip = []; let i = 0, off = false, t = null; const w = moment(T, key), ref = w ? w.f * T.beats[w.b].ms : 0;
    const vs = [...new Set(Array.from({ length: n }, (_, j) => +(p.min + Math.round((p.max - p.min) * j / (n - 1) / p.step) * p.step).toFixed(4)))], stop = () => { if (off) return; off = true; if (t) t.destroy(); h.remove(); if (end) end(skip); };
    const go = () => { if (off) return; if (!w || i >= vs.length) return stop(); const v = vs[i]; try { if (!t) t = GW.stage(h, { field: T.field, params: { ...T.params, [key]: v }, data: T.given, seed: T.seed, face: T.face, still: true, k }); else t.set({ [key]: v }); } catch { skip.push(v); i++; return setTimeout(go, 30); } const b = Math.min(w.b, t.beats.length - 1), ms = t.beats[b].ms; t.at(b, p.kind === 'time' ? Math.min(ref, ms) : w.f * ms); if (one) one(i, v, t.png('image/jpeg', .84), p, b); i++; setTimeout(go, 30); };
    setTimeout(go, 30); return stop;
  };
  GW.panel = function (host, T, o = {}) {
    if (typeof host === 'string') host = document.querySelector(host); const F = T.def, box = el('div', 'gw-panel'); host.appendChild(box); let dragging = false; const safe = f => { try { f(); } catch { } };       // 这份数据用这个数画不出来的，原因已经写在画上，拨回来就好
    // 一拍一个按钮，下面一根能拖的时间线
    const bar = el('div', 'gw-bar'); let beats = []; const lay = () => { beats.forEach(x => x.remove()); beats = T.beats.map((b, i) => { const x = el('button', 'gw-beat', String(i + 1)); x.type = 'button'; x.title = b.zh || ''; x.setAttribute('aria-label', `第 ${i + 1} 拍 ${b.zh || ''}`); x.onclick = () => { if (i === T.b + 1) T.next(); else if (i === T.b) T.replay(); else T.go(i); }; bar.insertBefore(x, go); return x; }); };
    const go = el('button', 'gw-go', '下一拍'); go.type = 'button'; go.onclick = () => { if (!T.next()) T.go(0); }; bar.appendChild(go); lay();
    const face = el('button', 'gw-ghost', '换底'); face.type = 'button'; face.onclick = () => safe(() => T.turnFace(T.face === 'black' ? 'paper' : 'black')); bar.appendChild(face); box.appendChild(bar);
    const line = el('div', 'gw-line'), sl = el('input'); sl.type = 'range'; sl.min = 0; sl.max = 1000; sl.setAttribute('aria-label', '这一拍放到哪'); const now = el('span', 'gw-now'); line.append(sl, now); box.appendChild(line);
    sl.oninput = () => { dragging = true; T.scrub(T.beats[T.b].ms * sl.value / 1000); }; sl.onchange = () => { dragging = false; };
    // 滑杆
    const rows = {}; for (const [k, zh, why] of KIND) { const L = Object.entries(F.params || {}).filter(([, p]) => p.kind === k); if (!L.length) continue; const g = el('fieldset', 'gw-group'), h = el('legend', '', zh); g.append(h, el('p', 'gw-why', why)); for (const [n, p] of L) { const r = el('label', 'gw-row'), a = el('span', 'gw-name', p.zh), i = el('input'), v = el('output', 'gw-val'); i.type = 'range'; const v0 = T.first[n], tail = x => (String(+x.toFixed(6)).split('.')[1] || '').length, u = (v0 - p.min) / p.step; i.min = Math.min(p.min, v0); i.max = Math.max(p.max, v0); i.step = Math.abs(u - Math.round(u)) < 1e-6 ? p.step : 10 ** -Math.max(tail(v0), tail(p.step)); i.value = T.params[n]; r.title = n; const show = () => { v.textContent = GW.readout(p, +i.value); r.classList.toggle('on', +i.value !== p.v); }; let q = 0; const R = rows[n] = { i, show, p, wait: false }; i.oninput = () => { show(); R.wait = true; cancelAnimationFrame(q); q = requestAnimationFrame(() => { safe(() => T.set({ [n]: +i.value })); R.wait = false; }); }; r.ondblclick = () => { i.value = T.first[n]; i.oninput(); }; show(); if (o.onsweep && GW.sees(T, n)) { const b = el('button', 'gw-sweep', '扫一遍'); b.type = 'button'; b.setAttribute('aria-label', `${p.zh}：从小到大画一排`); b.onclick = e => { e.preventDefault(); o.onsweep(n, p); }; r.append(a, b, v, i); } else r.append(a, v, i); g.appendChild(r); } box.appendChild(g); }
    const foot = el('div', 'gw-foot'), copy = el('button', 'gw-ghost', '复制参数'), back = el('button', 'gw-ghost', '回到默认'); back.title = '回到这一页打开时的那几个数'; copy.type = back.type = 'button';
    copy.onclick = async () => { const d = Object.fromEntries(Object.entries(T.params).filter(([k, v]) => rows[k] && v !== rows[k].p.v)), s = JSON.stringify(d); try { await navigator.clipboard.writeText(s); copy.textContent = '复制好了'; setTimeout(() => copy.textContent = '复制参数', 1600); } catch { let b = box.querySelector('.gw-json'); if (!b) { b = el('code', 'gw-json'); foot.after(b); } b.textContent = s; const r = document.createRange(); r.selectNodeContents(b); const S = getSelection(); S.removeAllRanges(); S.addRange(r); copy.textContent = '没复制成，下面选好了，自己拷'; setTimeout(() => copy.textContent = '复制参数', 4000); } };
    back.onclick = () => { for (const k in rows) { rows[k].i.value = T.first[k]; rows[k].show(); } safe(() => T.set(T.first)); }; foot.append(copy, back); box.appendChild(foot);
    if (F.notData && F.notData.length) { const n = el('div', 'gw-not'); n.append(el('b', '', '不是数据的'), ...F.notData.map(s => el('p', '', s))); box.appendChild(n); }
    const ob = T.onbeat; T.onbeat = (b, t) => { if (ob) ob(b, t); mark(); }; const mark = () => { beats.forEach((x, i) => x.setAttribute('aria-current', i === T.b ? 'step' : 'false')); go.textContent = T.b + 1 < T.beats.length ? '下一拍' : '从头'; };
    let dead = false; const loop = () => { if (dead) return; const B = T.beats[T.b], u = Math.min(1, T.t / B.ms); if (!dragging) sl.value = u * 1000; now.textContent = `${(Math.min(T.t, B.ms) / 1000).toFixed(1)} / ${(B.ms / 1000).toFixed(1)} 秒`; for (const k in rows) if (!rows[k].wait && +rows[k].i.value !== T.params[k]) { rows[k].i.value = T.params[k]; rows[k].show(); } if (beats.length !== T.beats.length) { lay(); mark(); } requestAnimationFrame(loop); }; mark(); loop();      // 参数在别处改了、换了数据，这里跟着变
    return { box, destroy() { dead = true; box.remove(); } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
