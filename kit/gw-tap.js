/* 观物 kit · 用手点（gw-tap.js）。画出来以后加一句：GW.tap('#s', T)。连着放几种的，写 GW.tap('#s', SHOW)
   点一下往下放，点在画外面空着的地方也算。手指往左划是下一拍，往右划是上一拍。点在按钮、链接、面板和旁边的字上，不算。
   一页放了两张画，或者这一页能往下滚，就只有点在画上才算。
   键盘上的 → 和 ←，这一页自己接了的，听那一页的。没有接的，由它来接，归刚才点过的那一张画。
   第一拍放完了还没有人按，就写一行字，说怎么往下放。往下走了一拍就收掉。放到底了再按，写「放完了」，过五秒收掉。外面没有空处、画又还在动的，不写。全屏的时候都不写。
   不要这一行，写 GW.tap('#s', T, { hint: false })。画拆掉了，或者同一处换了一张画再接一次，上一次的自己收掉 */
(function (root) {
  'use strict';
  const GW = root.GW, page = document.documentElement, HEADLESS = /Headless/.test(navigator.userAgent), taps = new Map(); let front = null;      // 截图、录视频的时候不写那一行字。taps 是这一页上接了手点的画，front 是刚才点过的那一张
  const over = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top, inside = (a, b) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
  const cut = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const hidden = e => e.checkVisibility && !e.checkVisibility();                                                                        // 收在合着的折叠块里，看不见
  const side = e => { let s = 0; for (; e; e = e.parentElement) s += e.scrollLeft || 0; return s; };                                     // 左右拖到哪了
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgba = c => { paint.clearRect(0, 0, 1, 1); paint.fillStyle = '#0000'; paint.fillStyle = c; paint.fillRect(0, 0, 1, 1); return paint.getImageData(0, 0, 1, 1).data; };
  // 这一页自己接了 → ← 的，按下去画已经动了。都没有动，才替它走一拍。画滚到屏外面去了，不走
  const chosen = () => taps.size === 1 ? [...taps.values()][0] : front, typing = e => e.metaKey || e.ctrlKey || e.altKey || (e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|VIDEO|AUDIO)$/.test(e.target.tagName))), all = () => [...taps.values()].map(q => q.at()).join();
  root.addEventListener('keydown', e => { const go = { ArrowRight: 'next', ArrowLeft: 'prev' }[e.key], me = chosen(); if (!go || !me || me.T.stage || e.repeat || typing(e)) return; const r = me.host.getBoundingClientRect(), was = all(); if (r.bottom <= 0 || r.top >= innerHeight || hidden(me.host)) return; setTimeout(() => { if (!e.defaultPrevented && all() === was) me.T[go](); }); }, true);

  GW.tap = function (host, T, o = {}) {
    if (typeof host === 'string') host = document.querySelector(host);
    if (taps.has(host)) taps.get(host).destroy();
    const finger = root.matchMedia('(pointer: coarse)').matches, off = new AbortController(), kill = T.destroy, at = () => (T.stage ? T.i + '.' : '') + (T.stage || T).b;
    const on = (who, what, fn, how) => who.addEventListener(what, fn, { ...how, signal: off.signal }); let hush = () => { };
    const API = { T, host, at, destroy() { off.abort(); hush(); T.destroy = kill; if (taps.get(host) === API) taps.delete(host); if (front === API) front = null; } }; taps.set(host, API); T.destroy = () => { API.destroy(); kill(); };

    const alone = () => {                                                                  // 这一页就放这一张画，也不用往下滚。多出一百来像素的，是手机的地址栏
      if (hidden(host) || taps.size > 1 || (document.scrollingElement || page).scrollHeight > innerHeight + 160) return false;
      for (let e = host.parentElement; e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 160 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return false;       // 画放在自己会滚的一块里，也算
      return true;
    };
    const bare = q => { for (let e = host.parentElement; e; e = e.parentElement) for (const c of e.childNodes) if (c.nodeType === 3 && c.data.trim()) { const g = document.createRange(); g.selectNode(c); if (over(g.getBoundingClientRect(), q)) return true; } return false; };       // 这一处有没有直接写在网页上、没有标签包着的字
    const mine = e => { if (host.contains(e.target)) return !e.target.closest('.gw-panel,a,button,input,select,textarea,label,summary,video,audio'); if (!alone() || !e.target.contains(host)) return false; const { clientX: x, clientY: y } = e.touches ? e.touches[0] : e; return !bare({ left: x, right: x, top: y, bottom: y }); };      // 点的是画，或者画外面空着的地方
    page.style.touchAction = 'manipulation';                                               // 连着点两下，别把页面放大
    let down = true; const hit = e => mine(e) && (down || !e.detail);                      // 从旁边的字上按下去，拖到空白处松手，是在选字，不算
    on(root, 'pointerdown', e => { down = mine(e); }, { capture: true });
    on(page, 'click', e => { if (!hit(e)) return; front = API; if (!(T.stage && host.contains(e.target))) T.next(); });             // 连着放几种的，画上面的点击 GW.show 自己接了

    let from = null, stuck = () => { };                                                    // from：手指从哪里按下去的
    on(root, 'touchstart', e => { const f = e.touches[0]; from = e.touches.length === 1 && mine(e) ? { x: f.clientX, y: f.clientY, e: e.target, s: side(e.target) } : null; }, { passive: true });
    on(root, 'touchend', e => {
      const f = from; from = null; if (!f || (root.visualViewport && root.visualViewport.scale > 1.05) || side(f.e) !== f.s) return;       // 放大了在挪着看，或者画比屏宽、在拖着看，不算翻
      const to = e.changedTouches[0], dx = to.clientX - f.x, dy = to.clientY - f.y;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.6) { front = API; if (dx < 0) { stuck(); T.next(); } else T.prev(); }
    }, { passive: true });
    if (o.hint === false || HEADLESS) return API;

    // ── 那一行字 ──
    const last = () => T.stage ? T.last : T.b >= T.beats.length - 1, one = () => last() && !(T.stage ? T.i + T.j : T.b), busy = () => (T.stage || T).playing || T.crossing;
    let line = null, timer = 0, since = 0, till = 0, here = '', was = '', tried = 0, seen = 0, poor = 2;      // seen：画露出来几成。poor：这一处不够好（压着点，或者只写得下短的），露得比这个数多了，再挑一次
    hush = () => { clearInterval(timer); timer = 0; if (!line) return; const p = line; line = null; p.style.opacity = 0; setTimeout(() => p.remove(), 400); };
    const watch = ms => { hush(); here = at(); was = ''; since = 0; seen = shown(); till = ms && performance.now() + ms; timer = setInterval(look, 200); };
    const look = () => {
      const now = performance.now(); if (!host.isConnected) return API.destroy(); if (at() !== here || (till && now > till)) return hush();      // 走开了才收掉。碰一下屏幕、按 M，画面没有动，字还留着
      if (busy() || document.fullscreenElement || host.querySelector('gw-oops')) { since = 0; was = ''; if (line) line.style.opacity = 0; return; }          // 正在放、开了全屏、画上正写着哪里错了，不写
      if (!since) since = now; if (!till && now - since < 1000) return;
      if (!line) { line = document.createElement('gw-hint'); line.className = 'gw-hint'; line.style.cssText = 'all:initial;z-index:9;padding:.25em .5em;text-align:center;white-space:pre;font:400 16px/1.5 "Noto Sans SC",sans-serif;pointer-events:none;opacity:0;transition:opacity .4s'; }      // 不用 p 和 div，这一页给它们写的样式就管不到这一行
      const n = shown(), calm = Math.abs(n - seen) < .002; seen = n; if (!calm) return;      // 正在滚，停下来再挑地方。字写在画里的，跟着画走
      if (spot() === was && (line.style.opacity === '1' ? n < poor && fits() : now - tried < 2000)) return;       // 换了底、转了屏、画挪了地方、那里后来有了别的东西，重新找一处。找一遍要几十毫秒，找不到就隔两秒再找，不一直找
      const ok = place(); tried = now; line.style.opacity = ok ? 1 : 0; if (!ok) line.remove(); was = spot(); if (!ok && till) hush();
    };
    const within = () => line.parentNode === host, spot = () => { const r = host.getBoundingClientRect(); return [(T.stage || T).face, innerWidth, innerHeight, r.width, r.height, ...(within() ? [] : [r.left, r.top, ground(), ...Object.values(view())])].join(); }, fits = () => { const q = line.getBoundingClientRect(); return within() ? inside(q, view()) : free(q); };
    const shown = () => { if (hidden(host)) return 0; const r = host.getBoundingClientRect(), p = cut(r, view()); return Math.max(0, p.right - p.left) * Math.max(0, p.bottom - p.top) / (r.width * r.height || 1); };
    // 看得见的那一块：整个屏，去掉外面会滚、会裁的框挡住的
    const view = () => { let v = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; for (let e = host.parentElement; e && e !== document.body && e !== page; e = e.parentElement) if (getComputedStyle(e).overflow !== 'visible') v = cut(v, e.getBoundingClientRect()); return v; };
    const free = q => {                                                                    // 画外面的这一块在屏里，没有别的东西，也没有直接写在网页上的字
      for (const a of [0, .25, .5, .75, 1]) for (const b of [0, .5, 1]) { const e = document.elementFromPoint(q.left + 1 + (q.right - q.left - 2) * a, q.top + 1 + (q.bottom - q.top - 2) * b); if (!e || host.contains(e) || !e.contains(host)) return false; }
      return !bare(q);
    };
    const ground = () => { for (let e = host.parentElement; e; e = e.parentElement) { const s = getComputedStyle(e), c = rgba(s.backgroundColor); if (c[3] > 127) return c[0] + c[1] + c[2] < 384; if (s.backgroundImage !== 'none') return (T.stage || T).face === 'black'; } return false; };       // 画外面的底是不是黑的。底是一张图、一段渐变，认不出来，跟着画走
    // 在 box 里写 text：量好多大，spots 里一处一处试，ok 的就放在那里
    const put = (box, text, black, z, spots, ok) => {
      const f = GW.FACE[black ? 'black' : 'paper'], r = box.getBoundingClientRect(), pic = box === host; if (line.parentNode !== box) box.append(line); line.textContent = text; Object.assign(line.style, { color: f.sub, background: f.bg, position: pic ? 'absolute' : 'fixed', left: 0, top: 0, fontSize: 16 / z + 'px' });
      const { width: w, height: h } = line.getBoundingClientRect(); return spots.some(g => { const [x, y] = g(w, h); if (!ok({ left: x, top: y, right: x + w, bottom: y + h })) return false; line.style.left = (pic ? (x - r.left) / z - box.clientLeft : x) + 'px'; line.style.top = (pic ? (y - r.top) / z - box.clientTop : y) + 'px'; return true; });
    };
    // 画上这一刻哪里有东西：缩成 480×270 格，和底色不一样的格子算有。盖住几个点，盘就看着小了一圈
    const small = document.createElement('canvas'); small.width = 480; small.height = 270; const ink = s => { const x = small.getContext('2d', { willReadFrequently: true }), bg = rgba(GW.FACE[s.face].bg); x.clearRect(0, 0, 480, 270); for (const c of s.host.querySelectorAll('canvas')) x.drawImage(c, 0, 0, 480, 270); const D = x.getImageData(0, 0, 480, 270).data; const I = new Uint8Array(480 * 270); for (let i = 0, j = 0; i < I.length; i++, j += 4) I[i] = Math.abs(D[j] - bg[0]) + Math.abs(D[j + 1] - bg[1]) + Math.abs(D[j + 2] - bg[2]) > 24 ? 1 : 0; return I; };
    // 先写在画的外面：下面，再不行右边。外面没有空，就在画里挑一处看得见、没有字、没有点的地方。长的放不下，换短的。头一句总要写出来，挑盖得最少的地方。放完了那一句放不下就不写。最后一拍还在动的，也不往画里写：现在空着的地方，过一会儿有点走过来，而且画在动，看得出没有卡住
    const place = () => {
      const s = T.stage || T, end = last(), r = host.getBoundingClientRect(), p = cut(r, view()); poor = 2; if (hidden(host) || p.right <= p.left || p.bottom <= p.top) return false;       // p：画露在屏里的那一块。还没有滚到它，不写
      const act = end ? (finger ? '往右划' : '按 ←') : finger || root !== root.top || taps.size > 1 ? '点一下' : '按 →', whole = (end ? '放完了。' : '') + act + (/^按/.test(act) ? ' ' : '，') + (end ? '退回上一拍' : '往下放');      // 嵌在别的网页里，不先点一下，键盘不管用
      if (alone()) {
        const dark = ground(); if (put(document.body, whole + (finger && !end && innerHeight > innerWidth ? '。横过来看，图更大' : ''), dark, 1, [w => [(p.left + p.right - w) / 2, r.bottom + 20]], q => q.bottom + 16 <= innerHeight && free(q))) return true;
        if (put(document.body, end ? '放完了\n' + act + '\n退一拍' : act + '\n往下放', dark, 1, [(w, h) => [(r.right + innerWidth - w) / 2, (r.top + r.bottom - h) / 2]], q => q.left >= r.right && free(q))) return true;
      }
      if (end && s.beats[s.b].loop && s.busy) return false;
      const k = r.width / s.S.W, said = s.words.filter(v => v.a > .05).map(v => ({ left: r.left + v.x * k - 8, top: r.top + v.y * k - 8, right: r.left + (v.x + v.w) * k + 8, bottom: r.top + (v.y + v.h) * k + 8 }));
      const along = [1, .5, 0, ...Array.from({ length: 23 }, (_, i) => 1 - (i + 1) / 24)], corners = [r, p].flatMap(b => {                            // 先照整张画的四边挑，再照露出来的那一块挑。下边、上边，各离边 14，再离边 5，最后是右边、左边
        const x = (c, w) => b.left + 18 + c * (b.right - b.left - 36 - w); return [...[[1, 14], [0, 14], [1, 5], [0, 5]].flatMap(([low, m]) => along.map(c => (w, h) => [x(c, w), low ? b.bottom - m - h : b.top + m])), ...[.5, .75, .25].flatMap(v => [1, 0].map(c => (w, h) => [x(c, w), b.top + 14 + v * (b.bottom - b.top - 28 - h)]))];
      });
      const I = ink(s), dots = q => { let n = 0; const c = 480 / r.width, l = 270 / r.height; for (let y = Math.max(0, Math.floor((q.top - r.top) * l)); y < Math.min(270, (q.bottom - r.top) * l); y++) for (let x = Math.max(0, Math.floor((q.left - r.left) * c)); x < Math.min(480, (q.right - r.left) * c); x++) n += I[y * 480 + x]; return n; };          // 这一块里有几格是有东西的
      const z = r.width / (host.offsetWidth || r.width), black = s.face === 'black', clear = q => inside(q, p) && !said.some(a => over(a, q)), write = (text, ok) => put(host, text, black, z, corners, ok);      // z：画放在缩小的框里，字不跟着缩
      const blank = q => clear(q) && !dots(q), short = end ? '放完了' : act; if (write(whole, blank)) return true; poor = seen + .02; if (write(short, blank)) return true;
      if (!end) { let least = Infinity; write(short, q => { if (clear(q)) least = Math.min(least, dots(q)); return false; }); if (write(short, q => clear(q) && dots(q) === least)) return true; }
      return false;
    };
    if (!one()) watch(0);

    // 放到底了再按，画面不动，学生分不清是放完了还是卡住了
    stuck = () => { const a = at(); if (!line && last() && !one() && !busy()) setTimeout(() => { if (at() === a && !busy()) watch(5000); }); };
    on(root, 'click', e => { if (hit(e)) stuck(); }, { capture: true });
    on(root, 'keydown', e => { if (/^(ArrowRight| |PageDown)$/.test(e.key) && chosen() === API && !typing(e)) stuck(); }, { capture: true });
    return API;
  };
})(window);
