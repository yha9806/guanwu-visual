# 出处

用了哪一样，就把哪一样的出处一起带上。

## 数据

| 数据 | 用在哪 | 出处 | 许可 |
|---|---|---|---|
| AI 模型的发布日期、类别、国家、训练计算量 | `pullback` `rain` `strata` `delta` `ladder` `nest`，`docs/cover.png` | Epoch AI, Data on AI models, https://epoch.ai/data/ai-models ，截到 2026-11-18 | CC BY 4.0 |
| 模型有一半把握做完多长的任务 | `hop` | METR, Time Horizons 1.1, https://metr.org/time-horizons/ | CC BY 4.0 |
| 肯尼亚小生意人用 AI 助手的实验 | `split` | Otis, Clarke, Delecourt, Holtz, Koning (2026). The Uneven Impact of Generative Artificial Intelligence on Entrepreneurial Performance: Evidence from a Field Experiment in Kenya. *Management Science*. https://doi.org/10.1287/mnsc.2024.06909 。作者稿在 https://escholarship.org/uc/item/0fb001r8 ，许可标在作者稿上 | CC BY 4.0 |
| 人和 AI 一起做的效果 | `dust` 说明里的例子 | Vaccaro, Almaatouq, Malone (2024). When combinations of humans and AI are useful: A systematic review and meta-analysis. *Nature Human Behaviour* 8(12), 2293–2303. https://doi.org/10.1038/s41562-024-02024-1 | CC BY 4.0 |
| 东太平洋海面温度，1950—2010 年 | `wave` | 美国国家海洋和大气管理局（NOAA）ERSST v3b，Niño 1+2 海区，经 Python 包 statsmodels 的 elnino 数据集 | 公有领域 |

写着 CC BY 4.0 的，许可全文在这里：https://creativecommons.org/licenses/by/4.0/legalcode

改过的地方：

- `pullback`：去掉没有写日期的 13 行，类别译成中文，日期存成和前一条差几天。
- `rain`：只留日期。`strata`：一个模型会几样，就在几行里各记一个。
- `delta`：国家的写法统一过，香港、澳门、台湾地区的都算在中国里，那里有三家机构的名字改成了中文。几家一起做的单列一支。`ladder`：GPT-4、GPT-6 Astra 的计算量是推算，感知机的数从图上读。
- `hop`：从 GPT-4 起，去掉超过 16 小时的 1 条。
- `split`：原文没给每一组几个人，这里把 640 人平分成四组。
- `wave`：乘 100 存成整数。

只引了数字，没有搬数据的：

- `disc`：OpenRouter, State of AI, https://openrouter.ai/state-of-ai 。页面没有标许可证。
- `nest`：英伟达 GB200 NVL72 产品页和 DGX GB 机柜用户手册。国家发改委、国家统计局。网址在 `kit/fields/nest.md`。
- `stream`：国家数据局、新华网、21 财经。网址在 `kit/fields/stream.md`。
- `wall`：Qwen2.5-1.5B 和 Qwen3.8-2.4T-A95B 的参数个数，https://huggingface.co/Qwen 。这里没有模型的权重。
- 参照物的尺寸和用电：`kit/rulers.tsv` 里一行一个网址。

别的示例数据都是编的或者程序造的，屏上写着「示例数据」。`drawer` 和 `trace` 的那只罐，坐标由程序算出，照着没有哪一件真的器物。

## 字体

这里没有带字体文件。网页会去 Google Fonts 取。四种都用 SIL Open Font License 1.1（ https://openfontlicense.org ）。

| 字体 | 版权 |
|---|---|
| Noto Serif SC | Copyright 2012 Google Inc. All Rights Reserved. |
| Noto Sans SC | Copyright 2014-2021 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source' |
| Geist Mono | Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font.git) |
| Instrument Serif | Copyright 2022 The Instrument Serif Project Authors (https://github.com/Instrument/instrument-serif) |

`kit/pack.py` 会把字体装进做出来的网页。把那个网页发出去，要附上 OFL 1.1 的全文和字体的版权行。下载的字体里带着 `OFL.txt` 的，附那一份。没有的，用上面这几行。

## 放映的办法

一拍一拍往下放，数据本身就是画面，这两样参考了公开的演示 The Last Boring Slide，https://claude.ai/artifact/Cy2d8Vn63CnzCtonA1LSah 。

## 算法

| 用在哪 | 出处 |
|---|---|
| 葵花点盘（`kit/gw.js`） | Vogel (1979). A better way to construct the sunflower head. *Mathematical Biosciences* 44, 179–189 |
| 群飞（`flock`） | Reynolds (1987). Flocks, herds and schools: A distributed behavioral model. *SIGGRAPH '87*, 25–34 |
| 分位数点图（`dust`，`kit/figures/guanwu_fig.py`） | Kay, Kola, Hullman, Munson (2016). When (ish) is My Bus? *CHI 2016*, 5092–5103 |
| 谱排序（`seriate`） | Atkins, Boman, Hendrickson (1998). A Spectral Algorithm for Seriation and the Consecutive Ones Problem. *SIAM Journal on Computing* 28(1), 297–310 |
| 最短路（`delta`） | Dijkstra (1959). A note on two problems in connexion with graphs. *Numerische Mathematik* 1, 269–271 |
| 拨弦的声音（`kit/gw-sound.js`） | Karplus, Strong (1983). Digital Synthesis of Plucked-String and Drum Timbres. *Computer Music Journal* 7(2), 43。调音准的办法：Jaffe, Smith (1983). Extensions of the Karplus-Strong Plucked-String Algorithm. *Computer Music Journal* 7(2), 56 |
| 随机数（`kit/gw-sound.js`） | Marsaglia (2003). Xorshift RNGs. *Journal of Statistical Software* 8(14) |
| 随机数（`kit/gw.js`） | Mulberry32，Tommy Ettinger，公有领域。JavaScript 的写法和 bryc 的一样，https://github.com/bryc/code ，公有领域 |
| 按编号打散（`kit/gw.js`） | 常数取自 MurmurHash3，Austin Appleby，公有领域 |
| 按编号打散（`wall`） | 三个大质数取自 Teschner, Heidelberger, Müller, Pomeranets, Gross (2003). Optimized Spatial Hashing for Collision Detection of Deformable Objects. *VMV 2003*。另一个常数取自 MurmurHash2，Austin Appleby，公有领域 |
| 过每一个点又不冲过头的曲线（`wave`） | Fritsch, Butland (1984). A Method for Constructing Local Monotone Piecewise Cubic Interpolants. *SIAM Journal on Scientific and Statistical Computing* 5(2), 300–304 |
| 匀着撒点（`kit/gw.js`） | R2 数列，Martin Roberts, The Unreasonable Effectiveness of Quasirandom Sequences, https://extremelearning.com.au |
| 正态分布的分位数（`dust`，`kit/figures/guanwu_fig.py`） | Peter J. Acklam, An algorithm for computing the inverse normal cumulative distribution function |
