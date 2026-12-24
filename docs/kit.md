# kit：代码怎么用

只换数据的人，看最外层的 `README.md` 就够。这一份给要写页面、改代码的人。

代码在 `kit/`，不依赖别的库，双击 html 就能开。颜色和字号的真源是最外层的 `tokens.json`。

## 一、十行起步

页面要放在 `kit/` 旁边。要跑检查，`tokens.json` 也要在 `kit/` 旁边。连着放几种画法，照最外层的 `start.html` 写，见第八节。只放一种，照下面这段写。现成的在 `examples/`。按 → 或者点一下，放下一拍。按 ← 退回。

```html
<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>葵盘</title>
<style>body{margin:0;background:#060708}#s{width:min(100vw,177.7vh);width:min(100vw,177.7dvh);margin:auto}</style>
<div id="s"></div>
<script src="kit/gw.js"></script><script src="kit/gw-stage.js"></script><script src="kit/gw-tap.js"></script><script src="kit/fields/disc.js"></script>
<script>
try {
  window.T = GW.stage('#s', { field: 'disc', auto: true, params: { per: 10 }, data: {      // per：一个点代表几个。最大的数不到几百，就写 1
    items: [{ name: '去年', v: 1200, unit: '份' }, { name: '今年', v: 5400, unit: '份' }], from: '示例数据' } });
  GW.tap('#s', T);
  addEventListener('keydown', e => { if (e.key === 'ArrowRight') T.next(); if (e.key === 'ArrowLeft') T.prev(); });
} catch (e) { document.body.style.cssText = 'background:#efede7;color:#1a1a18;font:20px/1.8 sans-serif;padding:2em'; document.body.textContent = '画不出来。' + e.message; }
</script>
```

- 没写过网页的，别从这一段开始。抄一份 `examples/` 里的，抄出来的也放在 `examples/` 里。然后换四处：`field`，`data`，`params` 先写成 `{}`，`fields/` 那一行换成这种画法的文件名。葵盘（`disc`）和河（`stream`）还要写 `per`，一个点代表几个。数只有几十、几百的，写 1 就行。数大的，葵盘看最小的那个数，除以 `per` 要有十几个点，才看得出形。河看最大的那个数，除以 `per` 在 500 到 5,000 之间最好看。画不出来的，屏上会说写多少。换成纸底的画法，开头 `html, body` 那一行的底色也换，写 `#efede7`。写错了，那一页会把原因写在屏上。
- 抄出来的想放到 `kit/` 旁边，就把里面的 `../kit/` 都改成 `kit/`，一共四处。
- 上面这一段，数据不对也会把原因写在屏上。屏上写着 `GW is not defined` 的，是没有放在 `kit/` 旁边。打开是空的，一个字也没有，多半是引号、逗号用了中文的。按 F12（Mac 按 Option＋Command＋J），看「控制台」里红的那一行。
- `gw.js` 一定在最前，后面照这个次序写就行：`gw-sound.js`（要声音才载）→ `gw-stage.js` → `gw-show.js`（连着放几种才载）→ `gw-tap.js`（要用手点才载）→ `gw-panel.js`（要面板或扫一遍才载）→ `fields/名.js`。开台子的那段放最后。
- `GW.tap('#s', T)` 管用手点的。点一下往下放，点在画外面空着的地方也算。手指往左划是下一拍，往右划是上一拍。点在按钮、链接、面板和旁边的字上，不算。一页放了两张画，或者这一页能往下滚，就只有点在画上才算。键盘上的 → 和 ←，这一页自己接了的，听那一页的。没有接，由它来接，归刚才点过的那一张画。连着放几种的，写 `GW.tap('#s', SHOW)`。画拆掉了，它自己也收掉。同一处换一张画，再写一次就行。
- 第一拍放完了还没有人按，它会写一行字。电脑上写「按 → 往下放」，手机上写「点一下，往下放」。手机竖着拿，再加一句「横过来看，图更大」。电脑上嵌在别的网页里的，也写「点一下」，不先点一下，键盘不管用。它先找画的外面，下面有空写在下面，右边有空写在右边。外面没有空，就在画里挑一处没有字、没有点的地方。往下走了一拍就收掉。打开就停在最后一拍的，写「放完了」和怎么退回去。一路放到底再按，也写这一句，过五秒收掉。外面没有空、最后一拍又还在动的，这一句不写。全屏的时候都不写。不要这一行，写 `GW.tap('#s', T, { hint: false })`。
- 手机上要看得清，有两处不能少。一处是第一行的 `viewport`，没有它，手机照电脑的宽度排，字小得看不见。一处是 `#s` 的宽写两遍，后一遍用 `dvh`。只写 `vh`，手机横过来的时候，上下两条会被地址栏挡住。
- 换画法就换 `field`、`data`、`params` 和那一行 script。每种的数据格式在 `kit/fields/名.md`。主场是纸底的（`drawer hop ladder ring split trace`），body 的底色也换成 `#efede7`。
- 字体要自己载，那行 `<link>` 在 `kit/guanwu.css` 开头。不载也能看，用的是系统宋体和苹方。

## 二、台子：`T = GW.stage(放在哪, {…})`

| 参数 | 不写时 | 管什么 |
|---|---|---|
| `field` | 必填 | 哪种画法 |
| `data` | 这种画法的示例数据 | 自己的数据 |
| `params` | 登记的默认值 | 只写要改的几个 |
| `seed` | 7 | 随机种子（seed）：同一个数画出同一张 |
| `face` | 画法的主场 | `'black'` 或 `'paper'` |
| `auto` | 否 | 一开就放第 0 拍。不写就停在第 0 拍放完的样子（第 0 拍会循环的画法，比如 `stream`，会接着循环，要全停写 `still: true`） |
| `still` | 否 | 全程不动，印刷和截图用。开着时停在第一拍，要最后一张再写一句 `T.go(T.beats.length - 1)` |
| `sound` | 否 | 出声，要先载 `gw-sound.js` |
| `k` | 照显示宽度算，0.25—2 | 固定像素倍数，1 是 1920×1080 |
| `least` | 0，都画 | 屏上小于几像素的字不画。手机上写 `least: 8`，那几句话改用网页的字写在画的下面 |
| `onbeat(b, T)`、`ondone(T)` | 无 | 换拍时、放完一拍时叫一次。静帧时没有 `ondone` |

| 方法 | 做什么 |
|---|---|
| `T.next()` `T.prev()` | 放下一拍的动画，直接跳回上一拍。到头返回 `false` |
| `T.go(b)` | 跳到第 b 拍放完的样子，会循环的拍接着动 |
| `T.replay()` `T.play()` `T.pause()` | 重放这一拍。接着放。停 |
| `T.scrub(ms)` | 拖到这一拍的某一刻 |
| `T.at(b, ms)` | 只画这一刻然后停住，不写 `ms` 就是放完那张 |
| `T.set({…})` | 换参数，留在原地重画 |
| `T.load(data, params)` | 换数据，停在第 0 拍放完的样子，会循环的拍接着动。要动就接 `T.replay()` |
| `T.turnFace('paper')` | 换底 |
| `T.png(type, q)` | 返回这一刻的图，写成一长串字（data URI），能直接放进 `<img>` |
| `T.redraw()` `T.destroy()` | 重画。收掉，还显卡，声音一起停 |
| `T.stat()` | 上次问过以后每帧算了几毫秒（不含显卡）、隔了几毫秒 |
| `T.marks(b, ms)` | 这一刻的每一笔、每一行字，抄成一张单子：`{ pens, words, many }`。接场、导出 SVG 时用 |

数据不对，参数的名字写错了，画不出来的，原因直接写在放画的地方，开头是「画不出来」。数加了引号的照样认，`'1200'` 当 1200 用。写成 `'1,200'`、`'1200份'` 的，会说是哪一处、该写成多少。用面板把参数拨过了头也一样，拨回来就收掉。代码那边照样抛一个错，要自己接的写 `try`。

能读的：`T.b` 第几拍，`T.t` 第几毫秒，`T.beats`，`T.params`，`T.words`（屏上每一行字）。拍号从 0 数。面板按钮上写的从 1 数。

## 三、面板、扫一遍、录图

```js
const P = GW.panel('#p', T, { onsweep: (key, p) => {…} });   // 滑杆分三组：数据、样子、快慢
const stop = GW.sweep(T, 'per', { n: 5, k: .3, one: (i, v, url, p, b) => {…}, end: skip => {…} });   // b＝截在第几拍，skip＝画不出来的那几个值
T.at(1, 2000).png('image/jpeg', .9);   // 第 1 拍第 2 秒那一张
```

- 面板给做的人用，观众那一版不放。要载 `kit/guanwu.css`，黑底页面写成 `<div id="p" data-face="black">`，不然浅色系统上是黑字压黑底。双击一行，这一行回到打开时的那个数，「回到默认」是全部回去。「复制参数」只抄改过的几个。
- 不给 `onsweep`，面板上就没有「扫一遍」。
- `GW.sweep` 在 `gw-panel.js` 里，不放面板也要载它。它把一个参数从最小拨到最大，别的不动，一张一张交给 `one`（第几张、值、图、这个参数、第几拍）。这份数据画不出来的值，跳过去，`end` 收到的就是那几个值。`k: .3` 是图的大小，576×324。先扫再定数。
- 截在哪一刻不用你挑：每个参数都量过，截在它最看得出差别的那一拍，表在 `gw-panel.js` 里，`node see.mjs` 量的。管快慢的，几张截在同一毫秒。拨到两头也看不出的（多半是循环一圈多久），面板上不出「扫一遍」，`GW.sees(T, 'per')` 能查。
- 数旁边的字用 `GW.readout(p, v)` 念，单位和小数位照登记的来。
- 图的大小跟着台子走：台子宽 960，图就是 960×540（普通屏）。要 1920×1080 就开台子时写 `k: 1`。

## 四、写一种新画法

写法、六种笔和规矩全在 `kit/画法合同.md`。位置、先后、浓淡用什么规则，看 `params.md`。次序是：

1. 答完合同里的八个问题。答不出就先别画。
2. 抄 `kit/fields/disc.js` 的架子。要逐步推的模拟抄 `flock.js`。
3. 填合同的头：`zh en face says mark data params notData`。少一项测试不过。
4. 写 `sample`：公开的真数据，或者写明「示例数据」。
5. 写 `build`：位置和时间只算一次，返回 `beats`、`frame(b, t, from)`、`cues`。
6. 边写边跑 `--fast`，两张截图自己看过，至少改一轮。
7. 全查一遍，写 `fields/名.md`。

`gw.js`、`gw-stage.js`、`gw-sound.js`、`gw-show.js`、`gw-tap.js` 不改，别的画法都靠它们。

## 五、小工具

| 名字 | 干什么 |
|---|---|
| `GW.ruler('area', 平方米)`、`('time', 秒)` | 换成身边的尺子。`ruler('area', 1e6)` 得 `{text:'140', unit:'个足球场', from}` |
| `GW.RULERS` | 面积六把：A2 海报、足球场、西湖、浙江、非洲、地球，时间六把：秒、分钟、小时、天、年、辈子（按 80 年）。原文在 `kit/rulers.tsv` |
| `GW.fmt(n, 小数位)` | `12,345`。不写小数位，1.5 会写成 2 |
| `GW.asis(n)` | 照原样写，1.5 就是 1.5，12345 是 `12,345`。算出来的一长串小数，只留三位有效数字 |
| `GW.cn(n)` | `cn(1.54e9)` 得 `['15.4','亿']`，数和单位分开给 |
| `GW.rng(种子)` | 返回一个函数，每叫一次给一个 0—1 的数。不用 `Math.random`，不然两次画的不一样 |
| `GW.hash(i)` `GW.gold(i)` `GW.r2(i)` `GW.gauss(r)` | 排匀和错开，`gauss` 的 r 是 `GW.rng` 给的那个函数。用了就写进 `notData` |
| `GW.seg(t, a, b)` `GW.smooth(a, b, x)` | t 在 a、b 之间走了几分，头尾放缓 |
| `GW.ease(u)` `GW.run(u)` | 先慢后快再慢。头尾慢、中间匀，镜头用 |
| `GW.few(r)` `GW.mid(r)` | 排第 r 的什么时候出，r 和结果都是 0—1：先几个后一片。当中密 |
| `GW.disc(i, c)` `GW.grid(n, {w, h})` | 葵花点盘，n 格排进一个框 |
| `GW.exactly(n, gen)` | 正好 n 个：`gen(疏密)` 撒出大概那么多，它调疏密，再匀着剔到正好。凑不到就报错 |
| `GW.hill(r, c, n)` `GW.layer(a, 层数)` | 差得很远的数怎么定明暗。很多层叠着，一层画多浓 |
| `S.cloud(n, 填)` | 几万到几十万个点，一次交给显卡，见 `params.md` 第九节 |
| `GW.flat(c)` `GW.tilt({…})` | 给 `S.cloud` 用的镜头：平的，把地面放倒往远处看。`.at(x, y)` 问一个点落在屏上哪里 |
| `GW.zoom(a, b)(u)` `GW.view(c)` | 平的镜头，`{x, y, w}`，按倍数匀着推 |
| `GW.track(keys, {log})` `GW.cam3({…})` | 关键帧 `[[秒, 值], …]` 连成线，用秒，不用毫秒。立体镜头 |
| `GW.mix(a, b, u)` `GW.TYPE` `GW.SAFE` | 中间色。十档字号。左 96、右 1824、底 1016 |

## 六、声音：`GW.snd`

声音全是现场合成的，没有声音文件。哪一刻响由画法的 `cues` 定。

| 名字 | 像什么 | 名字 | 像什么 |
|---|---|---|---|
| `dot` | 一个点 | `brush` | 笔划过纸 |
| `pluck` | 拨弦 | `whoosh` | 一阵风 |
| `bell` | 磬 | `swell` | 涨起来再收 |
| `wood` | 木鱼 | `rain` | 一阵密的，`n` 颗 |
| `drum` | 低鼓 | `buzz` | 蜂 |
| `thud` | 沉一下 | `tick` | 很轻的一下 |

一直垫着的五种：`wind hum air flock space`。画法返回 `bed: b => ['air', { v: .5 }]` 就会垫上。
参数：`p` 音高（五声音阶第几个，0 是 110 赫兹），`v` 多响（0—1），`d` 几秒，`pan` 左右（−1 到 1）。`rain` 的音高用 `p0 p1`，从哪到哪。一秒超过 12 声就改用一个 `rain`。
不是每种都认：`d` 只管 `pluck bell brush whoosh swell rain buzz`。`p` 只管 `dot pluck bell wood swell`。`drum` 和 `swell` 没有 `pan`。写了不认的，不报错，也没效果。

- 开：台子写 `sound: true`。半路开：`T.sound = true; T.replay()`。
- 浏览器要等人按过一下键或点过一下，才许出声。
- 音量默认 0.3。地址后面加 `?svol=0.6` 改，加 `?mute` 静音。
- M 静音、- 和 = 调音量要自己接：`addEventListener('keydown', e => GW.snd.key(e))`。用 `GW.show` 就不用接。
- 试一声：`GW.snd.play('bell', { p: 10 })`。

## 七、命令

只换数据，不用跑这些命令。改了画法的代码才要跑。先装 Node 和 Chrome。Chrome 的位置只认 Mac 的「应用程序」。在最外层、有 `README.md` 的那个文件夹里打开终端，输入 `cd kit`。下面的命令都在 kit 里跑，外面的网页前面要写 `../`。图存到别处，别留在 kit 里。

```bash
node test.mjs --field disc --fast --shots /tmp/看   # 边写边查，每拍存两张
node test.mjs --field disc   # 交之前全查，再加参数两头、换底、种子、声音，几秒
node test.mjs --plant   # 种八处错，都报出来才算过。改了 test.mjs 先跑它
node show.mjs ../start.html --shots /tmp/场   # 整场：查每条接缝，每一拍截一张。加 --strip 9 把接缝截成一条
node show.mjs ../start.html --video /tmp/成片.mp4   # 一帧一帧画出来录成 mp4，没有声音，用 Chrome 自己的编码器，不用装别的
node show.mjs --pairs pullback,drawer,disc   # 几种画法先试着接一遍，用示例数据
node test.mjs --field disc --wav /tmp/声   # 每一拍的声音存成 WAV，自己听
node snap.mjs --field disc --beat 1 --ms 2000 --params '{"per":50}' --face paper --out /tmp/a.png
node snap.mjs --field disc --beat 1 --sweep --out /tmp/扫.jpg   # 每个参数最小、默认、最大各一张，要 ImageMagick
node see.mjs --field disc   # 改了参数或拍子就跑：重新量「扫一遍」截在哪一刻，写回 gw-panel.js
node snap.mjs --thumbs /tmp/清单.json --out /tmp/缩略图   # 清单＝[{"field":"disc","beat":1,"as":"名"}]
python3 look.py /tmp/a.png   # 要 numpy 和 PIL。亮度、红、前景，对着这套风格的范围报「过／看一眼／不过」
```

**截自己的那张。** `show.mjs` 只认用 `GW.show` 写的页面，比如 `start.html`。`我的第一张.html` 用系统截屏。要用命令截，就把表另存成 `我的.json`，放在最外层，写成这样：

```json
{
  "unit": "张", "from": "示例数据", "pick": "静物",
  "rows": [
    { "when": "2026-09-01", "cat": "人像" },
    { "when": "2026-09-04", "cat": "风景" },
    { "when": "2026-09-20", "cat": "静物" }
  ]
}
```

`pick` 是点亮哪一类，`rows` 从早到晚排。再跑：

```bash
node snap.mjs --field pullback --beat 2 --data ../我的.json --out /tmp/图.png
```

`--beat` 从 0 数。选项写错，`test.mjs` 会把能用的列出来，不会闷头全跑。`test.mjs` 和 `snap.mjs` 都认 `--data 我的.json` 和 `--params`，用自己的数据。`snap.mjs --beat 1 --from 900 --ms 0` 截的是上一拍放到 900 毫秒就被按走、这一拍刚接上的样子，不写 `--ms` 截到的还是放完那张。`look.py` 要整张 1920×1080 的图，它只查像不像这一套，查不出构图和意思。

## 八、连着放几种：`GW.show`

一场就是一串画法。上一种的东西变成下一种的东西，不用自己写接缝。

```js
window.SHOW = GW.show('#s', [
  { field: 'pullback', data: 甲 },                    // 每一样的写法和 GW.stage 一样
  { field: 'drawer', data: 乙, face: 'paper' },        // 换底：新的底从红的那一个身上长开
  { field: 'pullback', data: 甲, beats: [0] },          // 只用第 0 拍。不写 beats 就是全部
], { sound: true });
```

| `seam`（写在下一种身上） | 怎么接 | 什么时候 |
|---|---|---|
| 不写 | 两边个数一样就 `all`，不然就 `one` | 先别写，看一遍再说 |
| `'one'` | 镜头推到红的那一个跟前，别的出了画，它成了下一种的第一个 | 下一种从一个讲起，多半是这一种 |
| `'all'` | 一个不少全搬过去，各到各的位置。个数不一样，会几个并成一个、一个分成几个 | 同一批东西换个看法 |
| `'melt'` `'cut'` | 化开，直接换 | 两边没关系，或者点太多抄不下来 |

- `all` 是照画的先后一个对一个。同一张表画两遍，第几条还是第几条。两张不同的表，只是样子，别说「这一个去了那里」。
- 直接搬到下一种第一拍放完的样子，加 `land: 'end'`，那一拍自己的动画就不放了。
- 要让红的真是同一个，两种画法都得指到同一条。哪几种能指，看 `fields.md` 第六节。
- 键：→ 空格 PageDown 下一拍，← PageUp 上一拍，1—9 跳到第几种，R 重放，F 全屏，M - = 管声音。点一下也是下一拍。地址 `#b=2.1` 是第 3 种的第 2 拍，刷新还在原处。
- 接缝走到一半又按了，从那一刻化开，直接往下。
- `{ onstep: (i, j, 场) => {…} }` 每到一拍叫一次，要自己接着走、要给讲的人看进度，写在这里。
- 后面几种放到跟前才开。哪一种画不出来，原因写在画上。想写在别处，给 `{ onfail: 话 => {…} }`，话是原因，给了它，画上就不写。`start.html` 就是这样，把原因写满一页。
- `SHOW.next() .prev() .go(第几种, 第几拍)`。`SHOW.last` 是不是放到底了。`.at(第几种, 第几拍, 毫秒)` 只画那一刻。

## 九、放进别的地方

**发成一个文件。** 脚本、样式、图、用到的字都装进去，断网也能放。发给别人也只发这一个文件。

```bash
python3 pack.py ../start.html --out /tmp/一个文件.html   # 要 fonttools。`start.html` 那三场约 1.1 MB。做出来的文件里嵌了字体，发出去时附上 OFL 1.1 全文，见 `CREDITS.md`
```

**嵌进别的幻灯片。** 翻到这一页才开台子，离开就收掉。

```js
T = GW.stage(el, { field: 'disc', data, auto: true });   // 进来
if (!T.next()) 翻到下一页();   // 按右键：先走完这几拍
T.destroy();   // 离开
```

放不了 html 的（PowerPoint、Keynote、PDF），用 `show.mjs --video` 出片子，或者用 `snap.mjs`、`T.at(b, ms).png()` 出静帧。

**没有 WebGL**（浏览器用显卡画图的那一套）。台子自己换成普通画布，慢一些，一头粗一头细的线变成一样粗。`T.S.M.gl` 是 `null` 就说明换了。

## 十、坑和做不到的

| 现象 | 为什么 | 怎么办 |
|---|---|---|
| 一页开了 17 个台子，最早的那个变慢了 | 浏览器最多给 16 块显卡画布，被收走的自己换成普通画布接着画 | 看不见的 `destroy()`。同时最多留 7 块 |
| 半路按下一拍，画面先化开一下 | 这种画法接不上那一刻，台子拿之前那张垫着，260 毫秒化开 | 要接得更顺，画法里用 `from`，抄 `disc.js` |
| 报「字太多，放不下」 | 那张图只放 256 个字 | 长句用 `S.text`，`M.glyph` 只画反复出现的字 |
| 哪一拍都不动，也没声音 | 系统开了「减少动态效果」 | 本来就该这样，静帧也要看得懂 |
| 换成 Safari，群飞停的地方和 Chrome 不一样 | 两个浏览器算正弦、余弦，末几位有时不同。群飞一步接一步往下算，越差越大 | 要两处一样，就在同一个浏览器里出图。别的 21 种在 Mac 的 Safari 引擎里逐拍比过，看不出差别 |
| 葵盘的 `per` 写在 `data` 里没用 | 它只认 `params.per` | 写进 `params` |
| 换台机器，命令跑不起来或字体变了 | Chrome 写死在 macOS 的「应用程序」里，没有给字体目录 | 改 `kit/chrome.mjs` 里的 Chrome 路径。字体放进 `kit/` 旁边的 `fonts/`，或者用环境变量 `GW_FONTS` 指，文件名要像 `NotoSerifSC-300.ttf` |

这里没有提词、讲者窗口、带声音的视频。要带声音，用系统的录屏录一遍。论文图和海报走 `kit/figures/`。
