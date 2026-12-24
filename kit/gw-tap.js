/* 观物 kit · 用手点（gw-tap.js）。画出来以后加一句：GW.tap('#s', T)。连着放几种的，写 GW.tap('#s', SHOW)
   点一下往下放，点在画的外面也算。手指往左划是下一拍，往右划是上一拍。点在面板、按钮、链接上的不算。
   第一拍放完了还没有人按，就写一行字，说怎么往下放。往下走了一拍就收掉，全屏的时候不写。不要这一行，写 GW.tap('#s', T, { hint: false }) */
(function (root) {
  'use strict';
  const GW = root.GW, HEADLESS = /Headless/.test(navigator.userAgent);                    // 截图、录视频的时候不写那一行字
  GW.tap = function (host, T, o = {}) {
    if (typeof host === 'string') host = document.querySelector(host);
    const page = document.documentElement, finger = root.matchMedia('(pointer: coarse)').matches;
    const own = e => e.target.closest && e.target.closest('.gw-panel,a,button,input,select,textarea,label,summary,video,audio');      // 点的是面板、按钮、链接
    page.style.touchAction = 'manipulation';                                               // 连着点两下，别把页面放大
    page.addEventListener('click', e => { if (!own(e) && !(T.stage && host.contains(e.target))) T.next(); });                         // 连着放几种的，画上面的点击 GW.show 自己接了

    let from = null;                                                                       // 手指从哪里按下去的
    addEventListener('touchstart', e => { from = e.touches.length === 1 && !own(e) ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
    addEventListener('touchend', e => {
      if (!from || (root.visualViewport && root.visualViewport.scale > 1.05)) return;      // 放大了在挪着看，不算翻
      const to = e.changedTouches[0], dx = to.clientX - from[0], dy = to.clientY - from[1]; from = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.6) { if (dx < 0) T.next(); else T.prev(); }
    }, { passive: true });

    if (o.hint === false || HEADLESS) return;
    let line = null, since = 0;
    const end = () => { const s = T.stage || T; return s.b >= s.beats.length - 1 && (!T.stage || T.i >= T.count - 1); };               // 已经是最后一拍
    const place = () => {                                                                  // 先写在画的外面：下面，再不行右边。外面都放不下，就在画里挑一处没有字的地方
      const r = host.getBoundingClientRect(), s = T.stage || T, no = end(), key = finger ? (no ? '往右划' : '点一下') : no ? '按 ←' : '按 →';
      const say = (text, black) => { const f = GW.FACE[black ? 'black' : 'paper']; line.textContent = text; Object.assign(line.style, { color: f.sub, background: f.bg, left: 0, top: 0 }); const w = line.offsetWidth, h = line.offsetHeight; return [w, h, (x, y) => Object.assign(line.style, { left: x + 'px', top: y + 'px' })]; };
      const dark = getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).reduce((s, v) => s + +v, 0) < 384, whole = no ? '放完了。' + key + (finger ? '，' : ' ') + '退回上一拍' : key + (finger ? '，' : ' ') + '往下放';
      let [w, h, put] = say(whole + (finger && !no && innerHeight > innerWidth ? '。横过来看，图更大' : ''), dark); if (innerHeight - r.bottom > h + 36) return put((innerWidth - w) / 2, r.bottom + 20);
      [w, h, put] = say((no ? '放完了\n' + key + '\n退一拍' : key + '\n往下放'), dark); if (innerWidth - r.right >= w) return put((innerWidth + r.right - w) / 2, (r.top + r.bottom - h) / 2);
      [w, h, put] = say(whole, s.face === 'black'); const k = r.width / s.S.W, said = s.words.filter(v => v.a > .05).map(v => [r.left + v.x * k - 8, r.top + v.y * k - 8, r.left + (v.x + v.w) * k + 8, r.top + (v.y + v.h) * k + 8]);
      const spot = [r.bottom - h - 14, r.top + 14].flatMap(y => [r.right - w - 18, (r.left + r.right - w) / 2, r.left + 18].map(x => [x, y])).find(([x, y]) => !said.some(v => v[0] < x + w && v[2] > x && v[1] < y + h && v[3] > y)); if (spot) put(...spot); else line.textContent = '';
    };
    const at = () => (T.stage ? T.i + '.' : '') + (T.stage || T).b, first = at();
    const over = () => { clearInterval(watch); removeEventListener('resize', place); if (line) { line.style.opacity = 0; setTimeout(() => line.remove(), 400); } };
    const watch = setInterval(() => {
      if (!host.isConnected || at() !== first) return over();                              // 往下走过了才收掉。碰一下屏幕、按 M，画面没有动，字还留着
      const now = performance.now(); if ((T.stage || T).playing || T.crossing || document.fullscreenElement) { since = 0; if (line) line.style.opacity = 0; return; }      // 正在放、开了全屏，不写
      if (!since) since = now; if (now - since < 1000 || (end() && !(T.stage || T).b)) return;
      if (!line) { line = document.createElement('p'); line.style.cssText = 'position:fixed;z-index:9;margin:0;padding:4px 8px;text-align:center;white-space:pre;font:400 16px/1.5 "Noto Sans SC",sans-serif;pointer-events:none;opacity:0;transition:opacity .4s'; document.body.append(line); addEventListener('resize', place); }
      if (line.style.opacity !== '1') { place(); line.style.opacity = 1; }
    }, 200);
  };
})(window);
