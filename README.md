# 观物（guanwu-visual）

[English below](#english)

这里有一套把数据画成动画的办法，还有能直接放的代码。比如你有一张表，每一行画成一个点。先看清其中一个点，再把所有的点一起放出来，退远了看它们合起来是什么形状，最后回到开头那个点。

![一个点是一个 AI 模型，一共 3,717 个，照发布日期从里往外排](docs/cover.png)

*一个点是一个 AI 模型，红的那个最早，1950 年。数据：Epoch AI，CC BY 4.0。*

**先看一遍**：[点这里，在浏览器里直接看](https://yha9806.github.io/guanwu-visual/start.html)。电脑上按 → 键，手机上点一下画面，就放一段动画，这一段叫一拍。点过头了，电脑上按 ←，手机上往右划，退回上一拍。手机横过来，图更大。电脑上按 F 全屏。这一页有声音，电脑上按 M 静音，手机上把音量调小。

**想改成自己的**：[下载整包](https://github.com/yha9806/guanwu-visual/archive/refs/heads/main.zip)，解压，照下面「十分钟，换上自己的数据」一步一步做。没有网也能放，字体换成电脑里有的。

## 四条规矩

1. **底只有纸和黑两种。** 放一件东西、字、要印的，用纸色 `#efede7`。放成千上万个点，用黑色 `#060708`。因为纸底上看得清细节，黑底上看得清一大片亮点。内容变了才换底，看的人就知道换了一件事。
2. **朱砂只指一处。** 朱砂就是画面上的那种红。一屏里红的只指一样东西，前后几拍多半也指同一样。因为眼睛容易先看红的，红的指了两样，看的人就不知道看哪一样。有几种画法的红会往前走，比如起伏（wave）的红走到哪一年，就指哪一年。
3. **一个点就是一条数据。** 有 60 张画，就画 60 个点，多一个、少一个，图上的数就错了。随手指一个点，要说得出它是哪一张画。点太多画不下，可以让一个点代表 10 条，把「一个点＝10 条」写在屏上。
4. **位置和先后听数据的。** 靠左靠右、谁先出来，由日期、数量、远近来定。因为看的人会把位置和先后当成意思。也有一些位置和动作只为看得清、看着顺，和数据没有关系，比如葵盘里哪个点坐哪一格。每种画法的说明里，「七个问题」的第 7 条把它们列出来，讲的时候别当数据讲。

自己造的数，屏上写「示例数据」。用了别人的数，屏上写出处。

## 十分钟，换上自己的数据

要准备两样：Chrome 浏览器，和一个能改代码的编辑器，比如 VS Code（免费）。Mac 自带的「文本编辑」会把网页当文章打开，看不到代码，别用它。

1. **备一张表。** 在 Excel 里排两列：日期、类别。一行是一条记录，比如哪天画了一张什么画。最好有几十行。只有十来行也放得出来，可是点太少，看不出多，不如直接列一张表。

   | 日期 | 类别 |
   |---|---|
   | 2026-09-01 | 风景 |
   | 2026-09-03 | 静物 |

   日期写成 `2026-09-01`、`2026/9/1`、`2026年9月1日` 都行，只写年份也行。Excel 里显示的是「9月1日」，就先把格式改成带年份的日期。日期只留年月日，后面不要带几点几分。先后不用排，它自己排。想写名字，再加第三列。屏上只写红的那一格的名字，别的格子不写。从 Excel 贴过来，格子里有空格、逗号都行。自己打字，列和列中间放一个英文逗号，格子里面就别再放逗号。

2. **打开 `我的第一张.html` 的代码。** 在 VS Code 里打开这个文件，找到「从这里开始换」。
3. **贴上去。** 在 Excel 里选中这几列，复制。回到代码里，把两个 `` ` `` 中间原来的表整个盖掉，两头的 `` ` `` 留着。
4. **改三行字。** `单位` 写一条记录叫什么，`出处` 写数据从哪来，`点亮` 写要数哪一类。只改引号里面的字，引号用英文的 `'`，行末的 `;` 留着。
5. **存盘，看图。** 用 Chrome 打开这个文件，按 → 一拍一拍放。改了再存盘，回到 Chrome 刷新。

画不出来的时候，屏上会写哪里错了。先查两处：引号有没有打成中文的 `‘ ’`，`点亮` 写的字和表里是不是一模一样。

## 把图存下来

按 F 全屏，停在要的那一拍，截屏。Mac 按 Shift＋Command＋4，再框选。Windows 按 Win＋Shift＋S。

## 换一种画法

先写半句话：「我要让人看出……」。照这半句找。

| 手里有什么 | 想让人看出 | 用哪种，例子在哪 |
|---|---|---|
| 两三个总数 | 差几倍 | 葵盘（disc）<br>[`examples/1-disc.html`](https://yha9806.github.io/guanwu-visual/examples/1-disc.html) |
| 每年一个数 | 哪年多，哪年少 | 年轮（ring）<br>[`examples/2-ring.html`](https://yha9806.github.io/guanwu-visual/examples/2-ring.html) |
| 每年十二个月的数 | 哪里年年都高，哪一年不一样 | 起伏（wave）<br>[`examples/3-wave.html`](https://yha9806.github.io/guanwu-visual/examples/3-wave.html) |
| 一堆东西和一条分类的规则 | 哪类多，哪几个说不准 | 进抽屉（drawer）<br>[`examples/4-drawer.html`](https://yha9806.github.io/guanwu-visual/examples/4-drawer.html) |
| 一串日期 | 从哪年开始密起来 | 落雨（rain）<br>[`examples/5-rain.html`](https://yha9806.github.io/guanwu-visual/examples/5-rain.html) |
| 一张带日期和类别的表 | 一条在全部里的哪里 | 退远（pullback）<br>[`我的第一张.html`](https://yha9806.github.io/guanwu-visual/%E6%88%91%E7%9A%84%E7%AC%AC%E4%B8%80%E5%BC%A0.html) |

一共二十二种，全在 [`docs/fields.md`](docs/fields.md)。每一种另有一页说明，放在 [`kit/fields/`](https://github.com/yha9806/guanwu-visual/tree/main/kit/fields) 里，文件名就是括号里的英文，比如葵盘是 [`kit/fields/disc.md`](kit/fields/disc.md)。里面写着数据怎么给、参数调大调小会怎样、什么时候别用。

例子要留在 `examples/` 里打开。想挪到别处，就把 `kit/` 整个文件夹拷到例子旁边，再把例子代码里的 `../kit/` 都改成 `kit/`，一共四处。

## 五个词

- **画法（field）**：一种把数据变成画面的办法，比如葵盘。
- **台子（stage）**：放画面的那一块，比例是 16:9。
- **拍（beat）**：按一次 → 放的那一段。
- **数据（data）**：你给的表。
- **参数（params）**：点多大、隔多开、放多快，这些能拨的数。

## 让 AI 帮你改

把整个文件夹交给能读文件的 AI 编程助手，让它先读 [`docs/给AI助手.md`](docs/给AI助手.md)，再说你有什么数据、想让人看出什么。AI 改完以后，你自己再查两样：屏上的个数和你的表对不对得上，出处写了没有。

## 文件夹里有什么

| 在哪 | 是什么 |
|---|---|
| `start.html` | 一张表接着看三遍，打开就能放 |
| `我的第一张.html` | 换自己的数据，从这里开始 |
| `examples/` | 五个例子，一个一种画法 |
| `docs/` | 说明。挑画法看 [`fields.md`](docs/fields.md)，排版和海报看 [`layout-print.md`](docs/layout-print.md)，动效看 [`motion.md`](docs/motion.md)，参数和粒子看 [`params.md`](docs/params.md)，镜头和尺度看 [`camera-scale.md`](docs/camera-scale.md)，交之前看 [`checks.md`](docs/checks.md)，写页面看 [`kit.md`](docs/kit.md) |
| `kit/` | 代码。`kit/fields/` 是二十二种画法，`kit/figures/` 是出海报和论文图的 Python 脚本 |
| [`kit/画法合同.md`](kit/画法合同.md) | 想自己写一种新画法，读这一份 |
| `tokens.json` | 颜色、字号、间距、时长的总表。海报脚本从这里取。网页不读它，网页的颜色和字号写在 `kit/gw.js` 里，要改就两处一起改 |

`kit/` 里还有几个检查和截图用的命令，改了画法的代码才用得上。它们要装 Node 和 Chrome，现在只在 Mac 上跑过，用法在 [`docs/kit.md`](docs/kit.md)。

## 字体

网页会去 Google Fonts 取字体，取不到就用电脑里的。想和这里的图一模一样，或者要跑 `kit/pack.py`、`kit/figures/` 里的脚本，就自己下载这几种，都是免费的：[Noto Serif SC](https://fonts.google.com/noto/specimen/Noto+Serif+SC)、[Noto Sans SC](https://fonts.google.com/noto/specimen/Noto+Sans+SC)、[Geist Mono](https://fonts.google.com/specimen/Geist+Mono)、[Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif)。

装进电脑，网页就能用。要跑脚本，在 `kit/` 旁边建一个 `fonts/`，把每个字重单独的 ttf 放进去，名字改成：

```
NotoSerifSC-200.ttf
NotoSerifSC-300.ttf
NotoSerifSC-400.ttf
NotoSerifSC-500.ttf
NotoSansSC-400.ttf
NotoSansSC-500.ttf
GeistMono-400.ttf
GeistMono-500.ttf
InstrumentSerif-Italic.ttf
```

## 数据和许可

- 屏上写着「示例数据」的，都是编的或者程序造的，不代表任何一次调查。`kit/fields/` 的说明里也用这四个字，那里指画法自带的那一份，有真有编，看屏上写的是什么。
- 屏上写着别人的出处的，用的是公开的数，出处和许可在 [`CREDITS.md`](CREDITS.md)。拿出去用，把出处一起放上屏。
- 代码用 MIT 许可（[`LICENSE`](https://github.com/yha9806/guanwu-visual/blob/main/LICENSE)）。文字和图用 CC BY 4.0（[`LICENSE-docs.md`](LICENSE-docs.md)）：可以用、可以改，写上出处。

---

## English

**guanwu-visual** is a small design system for showing data as individual marks: look at one, step back to see them all, read the shape, then return to the one you started with. It comes with a dependency-free JavaScript kit (WebGL canvas) and 22 ready-made ways to draw data.

**Try it.** [Open it in your browser](https://yha9806.github.io/guanwu-visual/start.html). Press → on a computer, or tap the picture on a phone. Each press plays one short step of the animation, called a beat. To go back a step, press ← on a computer, or swipe right on a phone. Turn the phone sideways for a bigger picture. On a computer, press F for full screen. This page has sound. On a computer, press M to mute. On a phone, turn the volume down.

**Make it yours.** [Download the whole folder](https://github.com/yha9806/guanwu-visual/archive/refs/heads/main.zip), unzip it, and follow "Use your own data" below. It also works offline, with the fonts your computer already has.

**Four rules.**
1. Two grounds only: paper `#efede7` for single objects, type and print; near-black `#060708` for thousands of points. Change the ground only when the subject changes.
2. Cinnabar red marks one thing per screen, because the eye goes to red first.
3. One dot is one record. If a dot stands for ten, say so on screen.
4. Position and order come from the data, because viewers read meaning into both. Some placement and motion is only there for clarity, and the notes for each method list it.

**Use your own data.** Open `我的第一张.html` ("my first one") in a code editor. Copy two columns from a spreadsheet: date, then category. Find the sample table between the two backticks and paste over all of it. Just above the table, edit the text inside the quotes on three lines: `单位` (what one record is called), `出处` (where the data comes from) and `点亮` (which category to highlight, spelled exactly as in the table). Keep the straight quotes. Save, then reload the page in Chrome. If the page cannot draw, it shows an error message in Chinese. Look for a curly quote mark, a missing backtick, or a category name that does not match the table.

**More.** All documentation, code comments and on-screen labels are in Chinese. `examples/` has five single-page examples. [`docs/fields.md`](docs/fields.md) helps you choose among the 22. The test and rendering scripts in `kit/` need Node and Chrome, and have only been run on macOS.

**Licence.** Code: MIT. Text and images: CC BY 4.0. Third-party data keep their own licences, listed in [`CREDITS.md`](CREDITS.md). Anything labelled 示例数据 ("sample data") on screen is made up.
