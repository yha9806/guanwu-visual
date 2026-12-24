"""观物 kit · 论文图（matplotlib）。静的那一面：同一套颜色、同一套规矩，尺寸按期刊的毫米来。

例子，从头到尾能抄（先写 import sys; sys.dont_write_bytecode = True，不然会在 kit 里留一个 __pycache__）：
        import numpy as np, guanwu_fig as gw
        rng = np.random.default_rng(1); T = rng.normal([13, 21, 33], 3, (24, 3)); T[6] = [14, 25, 17]      # 24 个人，三种说明，每人看了几秒
        d = np.c_[T[:, 2] - T[:, 1], rng.normal(.4, 1, 24)]                                               # 多看几秒，多说对几处
        f, ax = gw.fig(178, 68, cols=2, gridspec_kw=dict(left=.05, right=.97, top=.86, bottom=.18, wspace=.42))      # 双栏宽 178 毫米。单栏 86
        gw.pairs(ax[0], T, ['无', '短', '长'], pick={6: '读者 7'}); gw.tag(ax[0], 'a  每件看了几秒')
        gw.scatter(ax[1], d[:, 0], d[:, 1], pick={6: '读者 7'}); ax[1].set_xlabel('多看几秒，长减短'); gw.tag(ax[1], 'b  多说对几处')
        gw.save(f, 'fig1')                       # 存 PDF 和 600 dpi PNG，存之前先查一遍，见 check()

七种：cells 一格一条记录｜dust 有多说不准｜pairs 同一个人在几种条件下怎么变｜scatter 两样东西的散点｜seriate 加 dots 重排过的点阵｜tag 分图号。每一种的例子写在函数里，都能照抄。
三种底：journal（白底，给期刊用，默认）　paper（纸色，网页和海报用）　black（投影用）。
规矩：只留真在量东西的那根轴。不要外框、网格、图例框。名字直接写在东西旁边。一张图里朱砂只指一样。
说不准的画空心或散开。中文图注另配，图里的字越少越好。
线只有三档：HAIR .6 磅（每个人、零线、轴）、LINE .9 磅（点到的那几位）、BOLD 1.8 磅（中位数、合起来的那一根）。
刻度上的数带千分位，不写成 1e6。上百万的先换成万再画，单位写进轴名。
字体只认思源黑体、思源宋体、Geist Mono 的静态字重。缺一种就报错停下，不拿别的字体顶。目录写进环境变量 GW_FONTS。
只画二维的数据图。三维的换专门的软件。
"""
from __future__ import annotations
import os
import re
import warnings
from dataclasses import replace
import numpy as np
import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from matplotlib.backends.backend_agg import RendererAgg
from matplotlib.collections import LineCollection, PathCollection
from matplotlib.patches import Rectangle
from matplotlib.ticker import MaxNLocator, ScalarFormatter

C = dict(paper='#efede7', ink='#1a1a18', ink2='#5a5852', rule='#b8b5ac', grey='#8a877f', cin='#b23f2a', cin_soft='#cf8a7a', black='#060708', dim='#a5a39b', hot='#ec5f3e')
FACE = {
    'journal': dict(bg='#ffffff', fg=C['ink'], sub=C['ink2'], line=C['rule'], mute='#8a877f', hot=C['cin']),
    'paper': dict(bg=C['paper'], fg=C['ink'], sub=C['ink2'], line=C['rule'], mute=C['grey'], hot=C['cin']),
    'black': dict(bg=C['black'], fg=C['paper'], sub=C['dim'], line='#5a5852', mute=C['grey'], hot=C['hot']),
}
MM = 1 / 25.4
F = dict(FACE['journal'])                       # 现在用哪一种底
MIN_PT = 6.5                                    # 印出来最小的字，磅


HAIR, LINE, BOLD = .6, .9, 1.8                   # 三档线宽，磅
FONT_DIR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'fonts'))          # 没写 GW_FONTS 就找这里


def _fonts():
    """思源黑体、思源宋体、Geist Mono：先找 GW_FONTS 指的目录，再找系统里装的。缺哪一种就报错，不换别的字体：换了，字宽和粗细全变，图还看不出来。"""
    d = os.environ.get('GW_FONTS') or FONT_DIR; full = {'NotoSansSC': 'Noto Sans SC', 'NotoSerifSC': 'Noto Serif SC', 'GeistMono': 'Geist Mono'}; L = fm.fontManager.ttflist
    if os.path.isdir(d):
        for f in sorted(os.listdir(d)):
            if f.endswith(('.ttf', '.otf')):
                fm.fontManager.addfont(os.path.join(d, f)); m = re.fullmatch(r'(\w+) \d{3}', L[-1].name)      # 切出来的静态字重，有的把自己叫「GeistMono 400」，改回本名才找得到
                if m and m[1] in full:
                    L[-1] = replace(L[-1], name=full[m[1]])
    have = {f.name for f in L}; lack = [n for n in full.values() if n not in have]
    if lack:
        raise RuntimeError(f'缺字体：{"、".join(lack)}。在「{d}」和系统里都没找到。把静态字重放进一个目录，再 export GW_FONTS=那个目录')
    for n in full.values():                       # 可变字体在 matplotlib 里只会用它最细的那一档，看着像印坏了
        p = fm.findfont(fm.FontProperties(family=n, weight=400))
        with open(p, 'rb') as h:
            head = h.read(1024)
        if b'fvar' in head:
            raise RuntimeError(f'{n} 找到的是可变字体（{p}），粗细会错。换成静态字重，再 export GW_FONTS=那个目录')
    return tuple([n] for n in full.values())


SANS, SERIF, MONO = _fonts()


def use(face: str = 'journal', size: float = 7.5):
    """定底色和基准字号（磅）。journal 7—8，海报按比例放大，投影 16 以上。"""
    F.clear(); F.update(FACE[face])
    mpl.rcParams.update({
        'font.family': 'sans-serif', 'font.sans-serif': SANS, 'font.serif': SERIF, 'font.monospace': MONO, 'font.size': size, 'axes.unicode_minus': True,
        'axes.titlesize': size, 'axes.titleweight': 'normal', 'axes.titlelocation': 'left', 'axes.labelsize': size, 'xtick.labelsize': size - .5, 'ytick.labelsize': size - .5,
        'figure.facecolor': F['bg'], 'axes.facecolor': F['bg'], 'savefig.facecolor': F['bg'], 'text.color': F['fg'], 'axes.labelcolor': F['sub'], 'axes.edgecolor': F['fg'], 'xtick.color': F['sub'], 'ytick.color': F['sub'],
        'axes.linewidth': .6, 'xtick.major.width': .6, 'ytick.major.width': .6, 'xtick.major.size': 2.5, 'ytick.major.size': 2.5, 'lines.linewidth': .9, 'patch.linewidth': .6,
        'axes.grid': False, 'axes.spines.top': False, 'axes.spines.right': False, 'legend.frameon': False, 'pdf.fonttype': 42, 'ps.fonttype': 42, 'svg.fonttype': 'none', 'figure.dpi': 150,
        'axes.prop_cycle': mpl.cycler(color=[F['fg'], F['hot'], F['mute'], F['line']]),
    })


def fig(w=178, h=60, rows=1, cols=1, face='journal', size=7.5, **k):
    """宽高写毫米。常用：单栏 86，一栏半 120，双栏 178。"""
    use(face, size)
    f, ax = plt.subplots(rows, cols, figsize=(w * MM, h * MM), **k)
    f.gw_face = face
    return f, ax


def only(ax, keep='bottom'):
    """只留真在量东西的轴。keep：bottom／left／both／none"""
    for s in ax.spines.values():
        s.set_visible(False)
    for s, side in (('bottom', 'x'), ('left', 'y')):
        on = keep in (s, 'both')
        ax.spines[s].set_visible(on)
        ax.tick_params(axis=side, which='both', length=2.5 if on else 0, **({} if on else {'labelbottom' if side == 'x' else 'labelleft': False}))


class _Num(ScalarFormatter):
    """刻度上的数：带千分位，不写成 1e6。"""
    def __init__(self):
        super().__init__(useOffset=False); self.set_scientific(False)

    def __call__(self, v, pos=None):
        return re.sub(r'\d+', lambda m: f'{int(m[0]):,}', super().__call__(v, pos), count=1)


def _note(ax, s):
    """画的时候就看得出来的毛病，先记在图上，check 的时候一起报。"""
    ax.figure.__dict__.setdefault('gw_note', []).append(s)


def _who(pick, has):
    """点名的那几行在不在、有没有数。has：每一行有没有数。"""
    who = {int(i): s for i, s in pick.items()} if isinstance(pick, dict) else {int(i): None for i in (pick if pick is not None else ())}
    for i, s in who.items():
        name = f'「{s}」' if s else ' '
        if not 0 <= i < len(has):
            raise ValueError(f'pick 里的 {i}{name}不在：一共 {len(has)} 行，行号从 0 数，最大是 {len(has) - 1}')
        if not has[i]:
            raise ValueError(f'pick 里的 {i}{name}缺数，也就是第 {i + 1} 行，画不出来。换一位，或者先把数补上')
    return who


AROUND = [(0, 1, 'center', 'bottom'), (0, -1, 'center', 'top'), (1, 0, 'left', 'center'), (-1, 0, 'right', 'center'), (.7, .7, 'left', 'bottom'), (-.7, .7, 'right', 'bottom'), (.7, -.7, 'left', 'top'), (-.7, -.7, 'right', 'top')]


def _place(ax, s, x, y, r, cost, around=AROUND):
    """给一个名字找空地方：照 around 的次序一圈一圈试，挑 cost(占的那一块) 最小的，返回它占的那一块。r：离点多远起步，磅。"""
    R = ax.figure.canvas.get_renderer(); best = None
    for far in (0, 3, 7):
        for k, (dx, dy, ha, va) in enumerate(around):
            d = r + 1.6 + far; t = ax.annotate(s, (x, y), xytext=(dx * d, dy * d), textcoords='offset points', ha=ha, va=va, color=F['hot'], annotation_clip=False); b = t.get_window_extent(R); bad = cost(b) + .1 * k + .3 * far
            if best is None or bad < best[0]:
                if best:
                    best[1].remove()
                best = bad, t, b
            else:
                t.remove()
    return best[2]


_hit = lambda b, done: sum(b.x0 < q.x1 and q.x0 < b.x1 and b.y0 < q.y1 and q.y0 < b.y1 for q in done)


def cells(ax, cat, pick=None, cols=None, order=None, gap=.18, label=True):
    """一格一条记录。cat：每条的类别，pick：点亮哪一类。按类别排好，个数就是面积。灰只有四档，除了点亮的，类别不要过四种。

    例子：
        import guanwu_fig as gw
        f, ax = gw.fig(86, 40, gridspec_kw=dict(left=.02, right=.75, top=.95, bottom=.05))
        gw.cells(ax, ['语言'] * 126 + ['图像'] * 63 + ['机器人'] * 9, pick='机器人'); gw.save(f, 'fig2')
    """
    cat = np.asarray(cat); names = list(order) if order is not None else sorted(set(cat), key=lambda c: -np.sum(cat == c)); seq = [c for c in names for _ in range(int(np.sum(cat == c)))]
    n = len(seq); cols = cols or int(np.ceil(np.sqrt(n * 1.6))); rows = int(np.ceil(n / cols)); tone = [F['fg'], F['mute'], F['line'], F['sub']]
    rest = [c for c in names if c != pick]; col = {c: F['hot'] if c == pick else tone[rest.index(c) % 4] for c in names}
    for i, c in enumerate(seq):
        ax.add_patch(Rectangle((i % cols + gap / 2, rows - 1 - i // cols + gap / 2), 1 - gap, 1 - gap, fc=col[c], ec='none', lw=0))
    ax.set_xlim(0, cols); ax.set_ylim(0, rows); ax.set_aspect('equal', anchor='NW'); only(ax, 'none')
    if label:
        ax.figure.canvas.draw(); one = abs(np.diff(ax.transData.transform([[0, 0], [0, 1]])[:, 1])[0]); step = mpl.rcParams['font.size'] * 1.4 * ax.figure.dpi / 72 / one; at, last = 0, -1e9
        for c in names:                                    # 名字写在自己那一段旁边。段太薄、名字会叠的，往下让一行
            k = int(np.sum(cat == c)); y = max((at + k / 2) / cols, last + step); ax.text(cols + .6, rows - y, f'{c}  {k:,}', va='center', color=F['hot'] if c == pick else F['fg']); at += k; last = y
    return dict(cols=cols, rows=rows, n=n)


def ppf(p):
    """正态分布的分位数（Peter Acklam 的近似，相对误差 1.15e-9 以内，出处见 CREDITS.md），省得为一个函数装 scipy。"""
    a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00]
    b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01]
    c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00]
    d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00]
    p = np.asarray(p, float); q = np.where(p < .5, np.sqrt(-2 * np.log(np.minimum(p, .5))), np.sqrt(-2 * np.log(np.minimum(1 - p, .5)))); s = np.where(p < .5, 1., -1.)
    tail = s * np.polyval(c, q) / np.polyval(d + [1.], q); r = p - .5; t = r * r; mid = np.polyval(a, t) * r / np.polyval(b + [1.], t)
    return np.where((p < .02425) | (p > .97575), tail, mid)


def dust(ax, names, est, se, n=60, r=1.7, zero=0., unit='', order='se'):
    """把「有多说不准」画出来：每一项 n 粒，从正态分布里按分位数取（不是随机撒），收得紧就是说得准。
    跨过 zero 的画空心。n=60 时，一粒约等于六十分之一的可能（quantile dotplot，分位数点图，Kay 等，CHI 2016）。

    例子：
        import guanwu_fig as gw
        f, ax = gw.fig(120, 40, gridspec_kw=dict(left=.12, right=.97, top=.97, bottom=.25))
        gw.dust(ax, ['甲', '乙', '丙'], est=[.42, .11, -.18], se=[.03, .09, .05], unit='效应（标准差）'); gw.save(f, 'fig3')
    """
    est, se = np.asarray(est, float), np.asarray(se, float); idx = np.argsort(se) if order == 'se' else np.arange(len(est)); u = (np.arange(n) + .5) / n
    f = ax.figure; f.canvas.draw(); px = lambda: ax.transData.transform([[0, 0], [1, 1]])
    lo, hi = (est - 2.6 * se).min(), (est + 2.6 * se).max(); pad = .06 * (hi - lo); ax.set_xlim(min(lo, zero) - pad, max(hi, zero) + pad); ax.set_ylim(len(idx) - .4, -.6)
    (x0, y0), (x1, y1) = px(); sx, sy = abs(x1 - x0), abs(y1 - y0); d = 2 * r * f.dpi / 72 * 1.04
    for row, i in enumerate(idx):
        k = np.round(se[i] * ppf(u) * sx / d).astype(int); cnt = {}; Y = []            # 归到一列一列里，列宽＝一粒。左右对称，每一粒最多挪半粒
        for c in k:
            cnt[c] = cnt.get(c, 0) + 1; Y.append(cnt[c] - 1)
        Y = np.array(Y); top = Y.max(); step = min(d / sy, .66 / max(1, top)); cross = est[i] - 1.96 * se[i] < zero < est[i] + 1.96 * se[i]
        ax.scatter(est[i] + k * d / sx, row + .34 - Y * step, s=(2 * r) ** 2 * .82, facecolors='none' if cross else F['fg'], edgecolors=F['fg'], linewidths=.45, clip_on=False)
        ax.text(-.012, row + .1, names[i], transform=ax.get_yaxis_transform(), ha='right', va='center')
    ax.axvline(zero, color=F['line'], lw=.6, zorder=0); only(ax, 'bottom'); ax.set_xlabel(unit); ax.xaxis.set_major_formatter(_Num())
    return idx


def seriate(M):
    """行和列各重新排一遍，让像的挨着：对相关矩阵取第二特征向量（谱排序）。返回 (行的次序, 列的次序)。排的方法会影响看到的样子，图注里要写。"""
    def one(A):
        A = A - A.mean(1, keepdims=True); A = A / np.maximum(np.linalg.norm(A, axis=1, keepdims=True), 1e-12); S = (A @ A.T + 1) / 2; L = np.diag(S.sum(1)) - S; w, v = np.linalg.eigh(L); return np.argsort(v[:, 1])
    M = np.asarray(M, float); return one(M), one(M.T)


def dots(ax, M, pick_row=None, r=1.0, full=None):
    """矩阵画成点阵：点的面积和值成正比，最大的那个点刚好占满一格（要几张图共用一把尺，就把共同的最大值给 full）。
    有负数的矩阵没有面积可言，会报错：先挪到 0 以上，或者另画。不用彩色热力图，也不用色条。pick_row 那一行点成朱砂。

    例子：
        import numpy as np, guanwu_fig as gw
        M = np.random.default_rng(1).random((12, 20)); r, c = gw.seriate(M)
        f, ax = gw.fig(86, 55, gridspec_kw=dict(left=.03, right=.97, top=.95, bottom=.05)); gw.dots(ax, M[r][:, c], pick_row=4); gw.save(f, 'fig4')
    """
    M = np.asarray(M, float)
    if np.nanmin(M) < 0:
        raise ValueError(f'最小值是 {np.nanmin(M):.3g}：面积画不出负数。先换成 0 以上的量（比如减去最小值，并在图注里写明）')
    a = np.clip(np.nan_to_num(M) / max(full or np.nanmax(M), 1e-12), 0, 1); R, K = M.shape; y, x = np.mgrid[0:R, 0:K]
    ax.set_xlim(-.6, K - .4); ax.set_ylim(R - .4, -.6); ax.set_aspect('equal', anchor='NW'); ax.figure.canvas.draw(); s = abs(ax.transData.transform([[0, 0], [1, 0]])[1, 0] - ax.transData.transform([[0, 0], [1, 0]])[0, 0]) * 72 / ax.figure.dpi
    col = np.array([F['fg']] * R, dtype=object)
    if pick_row is not None:
        col[pick_row] = F['hot']
    ax.scatter(x.ravel(), y.ravel(), s=(s * .92 * r) ** 2 * a.ravel(), c=np.repeat(col, K), linewidths=0, clip_on=False); only(ax, 'none')


def _apart(ys, step):
    """几个名字竖着排，挨得太近就推开，次序不变，尽量不离开自己那条线。"""
    o = np.argsort(ys); y = np.asarray(ys, float)[o]
    for _ in range(200):
        gap = y[1:] - y[:-1]; k = np.where(gap < step - 1e-9)[0]
        if not len(k):
            break
        for i in k:
            m = (step - (y[i + 1] - y[i])) / 2
            if m > 0:
                y[i] -= m; y[i + 1] += m
    out = np.empty(len(y)); out[o] = y; return out


def pairs(ax, Y, conds, pick=(), say='', med='中位数', what='', ylim=None):
    """同一个人在几种条件下怎么变。Y 一行一个人、一列一种条件，缺的写 nan，线在那里断开。
    每人一根细灰线。点到的几位朱砂，带点。中位数一根粗黑线，画在灰线上面。
    pick：行号的清单，合起来写一个名字 say='3 位相反'。或者 {行号: 名字}，各写各的。点几位都行，说的得是同一件事。what：条件叫什么，写在最底下。
    名字写在自己那条线的最后一个点旁边。这个人半路缺了后面几次，名字就停在他最后来的那一次。
    竖轴默认从 0 起。数离 0 很远、只想看差别，就给 ylim=(1008, 1016)，图注里写明没有从 0 起。
    返回 dict(n=画了几个人, miss=整行都缺、没画的有几个, med=每种条件的中位数)。人过了 60，灰线会糊，check 会报，改画 dust 或分几张。

    例子：
        import numpy as np, guanwu_fig as gw
        Y = np.random.default_rng(1).normal([1.0, 1.1, 1.2, 1.3], .08, (20, 4)); Y[4] = [1.3, 1.2, 1.1, 1.0]; Y[9, 2:] = np.nan      # 第 10 位后两次没来
        f, ax = gw.fig(86, 60, gridspec_kw=dict(left=.12, right=.8, top=.88, bottom=.14))
        m = gw.pairs(ax, Y, ['第 1 周', '第 2 周', '第 3 周', '第 4 周'], pick={4: '第 5 位'}, ylim=(.7, 1.5)); gw.tag(ax, '走多快（米／秒）'); gw.save(f, 'fig5'); print(m)
    """
    Y = np.asarray(Y, float); k = Y.shape[1]; x = np.arange(k); has = np.isfinite(Y).any(1)
    if k != len(conds):
        raise ValueError(f'Y 有 {k} 列，conds 写了 {len(conds)} 个')
    if not has.any():
        raise ValueError('Y 里一个数都没有')
    who = _who(pick, has); each = isinstance(pick, dict)
    if who and not each and not say:
        raise ValueError("点了人就要写名字：pick 配 say='3 位相反'，或者写成 {行号: 名字}")
    lo, hi = np.nanmin(Y), np.nanmax(Y); tk = MaxNLocator(5, steps=[1, 2, 2.5, 5, 10]).tick_values(min(0, lo) if ylim is None else ylim[0], hi if ylim is None else ylim[1])
    if ylim is None:
        ylim = tk[0], tk[-1]
    n = int(has.sum()); cut = dict(clip_on=not (ylim[0] <= lo and hi <= ylim[1]))      # 数都在框里，就不裁边：正好落在最上面那条刻度上的点，才不会被切掉一半
    if n > 60:
        _note(ax, f'灰线糊了：{n:,} 个人，过了 60 就分不开。改画 dust，或者分几张')
    with warnings.catch_warnings():
        warnings.simplefilter('ignore', RuntimeWarning); M = np.nanmedian(Y, 0)      # 有一列全缺也不要紧，中位数在那里断开
    for i in np.where(has)[0]:
        if i not in who:
            ax.plot(x, Y[i], color=F['line'], lw=HAIR, zorder=1, **cut); ok = np.isfinite(np.r_[np.nan, Y[i], np.nan]); solo = ok[1:-1] & ~ok[:-2] & ~ok[2:]
            if solo.any():                        # 左右都缺的那一次连不成线，点一个小点，不然就漏了
                ax.plot(x[solo], Y[i][solo], ls='None', marker='o', ms=1.6, mew=0, color=F['line'], zorder=1, **cut)
    ax.plot(x, M, color=F['fg'], lw=BOLD, zorder=3, solid_capstyle='butt', **cut)
    for i in who:
        ax.plot(x, Y[i], color=F['hot'], lw=LINE, marker='o', ms=2.6, mew=0, zorder=4, **cut)
    ax.set_xlim(-.06 * k, k - 1 + .06 * k); ax.set_ylim(*ylim); ax.set_yticks([v for v in tk if ylim[0] - 1e-9 <= v <= ylim[1] + 1e-9]); ax.yaxis.set_major_formatter(_Num()); only(ax, 'left')
    size = mpl.rcParams['font.size']; below = dict(xycoords=('data', 'axes fraction'), textcoords='offset points', ha='center', va='top', annotation_clip=False)
    for i in x:
        ax.annotate(conds[i], (i, 0), xytext=(0, -size * .6), **below)
    if what:
        ax.annotate(what, ((k - 1) / 2, 0), xytext=(0, -size * 2.3), color=F['sub'], **below)
    f = ax.figure; f.canvas.draw(); one = abs(ax.transData.transform([[0, 0], [0, 1]])[:, 1] @ [-1, 1]) * 72 / f.dpi      # 一个单位几磅
    head = lambda v: (lambda j: (j, v[j]))(np.where(np.isfinite(v))[0][-1]); L = [(*head(M), med, F['fg'])] if med else []          # 每条线真正的最后一个点：第几次、多少
    if each:
        L += [(*head(Y[i]), s, F['hot']) for i, s in who.items() if s]
    elif who:                                    # 合写一个名字：几条线的头挨着，写在当中。隔得远，靠到离当中最近的那一条旁边
        H = [head(Y[i]) for i in who]; H = [h for h in H if h[0] == max(j for j, _ in H)]; ys = [y for _, y in H]; mid = float(np.mean(ys)); near = (max(ys) - min(ys)) * one <= 4 * size
        L += [(H[0][0], mid if near else min(ys, key=lambda y: abs(y - mid)), say, F['hot'])]
    done, end = [], [v for v in L if v[0] == k - 1]; R = f.canvas.get_renderer()
    for y, (_, _, s, c) in zip(_apart([v[1] for v in end], size * 1.35 / one), end):      # 走到最后一次的，名字排在右边一列
        done.append(ax.annotate(s, (k - 1, y), xytext=(size * .95, 0), textcoords='offset points', va='center', color=c, annotation_clip=False).get_window_extent(R))
    if len(end) < len(L):                        # 半路停下的，跟着自己那条线的头，挑一处不压线的
        m = _ink(f, ax.lines)[::-1]; W = f.bbox.width
        full = lambda b: m[max(0, int(b.y0) - 1):int(b.y1) + 2, max(0, int(b.x0) - 1):int(b.x1) + 2].mean()
        for j, y, s, c in [v for v in L if v[0] < k - 1]:
            done.append(_place(ax, s, j, y, 1.3, lambda b: 10 * (full(b) > 0) + 40 * full(b) + 20 * _hit(b, done) + 8 * (b.x0 < 0 or b.x1 > W), [AROUND[q] for q in (2, 4, 6, 0, 1, 5, 7, 3)])); ax.texts[-1].set_color(c)
    return dict(n=n, miss=int((~has).sum()), med=M)


def _buried(P, rad):
    """照画的先后，一个一个盖上去，数哪些点最后只剩不到一成五露在外面。P：像素，rad：每个点的半径，像素。返回一串真假。"""
    P, rad = np.asarray(P, float), np.broadcast_to(np.asarray(rad, float), len(P)); k = min(6 / rad.min(), 4000 / max(1, np.ptp(P, 0).max())); Q = np.round((P - P.min(0)) * k + rad.max() * k + 1).astype(int); size = Q.max(0) + int(rad.max() * k) + 2
    buf = np.full(size[::-1], -1, int); full = np.zeros(len(P)); disc = {}
    for i, ((x, y), r) in enumerate(zip(Q, rad * k)):
        n = int(np.ceil(r))
        if r not in disc:
            v, h = np.mgrid[-n:n + 1, -n:n + 1]; disc[r] = v * v + h * h <= r * r
        buf[y - n:y + n + 1, x - n:x + n + 1][disc[r]] = i; full[i] = disc[r].sum()
    return np.bincount(buf[buf >= 0], minlength=len(P)) < .15 * full


def scatter(ax, x, y, pick=None, zero='auto', r=1.95, xlim=None, ylim=None, merge=False, year=''):
    """两样东西各量一次，一个点是一条记录。
    zero：零线是细灰线。默认自己看：数离 0 近才画，离得远就不画，也不把 0 硬放进来。自己定就写 (0, 0)、(0, None) 或 None。
    pick={行号: 名字}：点成朱砂，名字自己找空地方写，不压点、不压零线、不跑到零线那一边去。挤到没地方，save() 会报，换个少点的 pick 或把图放大。
    merge=True：落在同一个位置的合成一个大点，面积＝几条，点到的那条在当中点一粒朱砂。打分这类整数用它，图注写明「点的面积是几条」。
    year='x'：横轴是年份，刻度不加千分位。r：一个点的半径，磅。几百个以内好看。上千个把 r 写小一点，还是一团黑就换别的画法。
    返回 dict(n=画了几条, miss=缺数没画的几条, under=被别的点盖住看不见的几条, most=一个点最多几条)。盖住的过一成，check 会报。

    例子：
        import numpy as np, guanwu_fig as gw
        rng = np.random.default_rng(1); x, y = rng.normal(0, 1, 60), rng.normal(0, 1, 60)
        f, ax = gw.fig(86, 60, gridspec_kw=dict(left=.12, right=.97, top=.88, bottom=.18))
        m = gw.scatter(ax, x, y, pick={7: '第 8 件'}); ax.set_xlabel('比平均长几毫米'); gw.tag(ax, '比平均重几克'); gw.save(f, 'fig6'); print(m)
        a, b = rng.integers(1, 8, 300), rng.integers(1, 8, 300)                    # 300 条，两样都打 1 到 7 分
        f, ax = gw.fig(86, 60, gridspec_kw=dict(left=.12, right=.97, top=.88, bottom=.18)); print(gw.scatter(ax, a, b, zero=None, merge=True)); gw.save(f, 'fig7')
    """
    x, y = np.asarray(x, float), np.asarray(y, float); f = ax.figure
    if x.shape != y.shape:
        raise ValueError(f'x 有 {x.size} 个，y 有 {y.size} 个，要一样多')
    has = np.isfinite(x) & np.isfinite(y)
    if not has.any():
        raise ValueError('没有一条是两样都有数的')
    who = _who(pick or {}, has); near = lambda v: (lambda lo, hi: 0 if lo - (hi - lo) / 2 <= 0 <= hi + (hi - lo) / 2 else None)(v[has].min(), v[has].max())
    zx, zy = (near(x), near(y)) if isinstance(zero, str) else zero if zero is not None else (None, None)
    def span(v, z, e):
        lo, hi = v[has].min(), v[has].max(); lo, hi = (lo, hi) if z is None else (min(lo, z), max(hi, z)); p = e * (hi - lo or 1); return lo - p, hi + p
    ax.set_xlim(*(xlim or span(x, zx, .07))); ax.set_ylim(*(ylim or span(y, zy, .12)))
    for a, c in ((ax.xaxis, 'x'), (ax.yaxis, 'y')):
        a.set_major_locator(MaxNLocator(6, steps=[1, 2, 2.5, 5, 10], min_n_ticks=4)); a.set_major_formatter('{x:.0f}' if c in year else _Num())
    only(ax, 'both')
    if zx is not None:
        ax.axvline(zx, color=F['line'], lw=HAIR, zorder=0)
    if zy is not None:
        ax.axhline(zy, color=F['line'], lw=HAIR, zorder=0)
    dot = dict(ec=F['bg'], lw=.4, clip_on=False); f.canvas.draw(); u = f.dpi / 72; P = ax.transData.transform(np.c_[x, y]); n = int(has.sum()); rad = np.full(len(x), r); most = 1
    if merge:                                     # 同一个位置的合成一个。最大的那个不许碰到邻居，碰到就一起缩小
        A, at, cnt = np.unique(P[has], axis=0, return_inverse=True, return_counts=True); at = at.ravel(); most = int(cnt.max()); g = min((np.sqrt(((A[i + 1:] - A[i]) ** 2).sum(1).min()) for i in range(len(A) - 1)), default=1e9) / u
        r = min(r, .47 * g / np.sqrt(most)); R1 = r * np.sqrt(cnt); B = ax.transData.inverted().transform(A); ax.scatter(B[:, 0], B[:, 1], s=(2 * R1) ** 2, c=F['fg'], zorder=2, **dot); rad[has] = R1[at]; under = _buried(A, R1 * u); under = int(cnt[under].sum())
    else:
        rest = np.array([i for i in np.where(has)[0] if i not in who], int); ax.scatter(x[rest], y[rest], s=(2 * r) ** 2, c=F['fg'], zorder=2, **dot); under = int(_buried(P[np.r_[rest, list(who)].astype(int)], (r + .2) * u).sum())
    out = dict(n=n, miss=int((~has).sum()), under=under, most=most)
    if under > .1 * n:
        _note(ax, f'点叠住了：{n:,} 条里有 {under:,} 条被盖得看不见。' + ('把图放大' if merge else '多半落在同一个位置，写 merge=True，合成一个大点' if n - len(np.unique(P[has], axis=0)) > under / 2 else '把 r 调小、图放大，还不行就先分组再画'))
    if not who:
        return out
    ax.scatter(x[list(who)], y[list(who)], s=(2 * r) ** 2, c=F['hot'], zorder=3, **dot); Z = ax.transData.transform([[zx or 0, zy or 0]])[0]; B = ax.bbox; done = []; g = rad * u + 1
    for i, s in who.items():                      # 先试上面，再试下面、右边、左边，再试斜的。近的不行往外挪一点
        mine = [0 if z is None else np.sign(v) * (4 if abs(v) > r * u else 1.5) for z, v in zip((zx, zy), P[i] - Z)]          # 这个点在两根零线的哪一边。挨着线的也算，扣得轻一点
        def cost(b):
            bad = 10 * np.sum((P[:, 0] > b.x0 - g) & (P[:, 0] < b.x1 + g) & (P[:, 1] > b.y0 - g) & (P[:, 1] < b.y1 + g)) + 20 * _hit(b, done) + 8 * (b.x0 < B.x0 or b.x1 > B.x1 or b.y0 < B.y0 or b.y1 > B.y1)
            bad += 5 * (zx is not None and b.x0 - 1 < Z[0] < b.x1 + 1) + 5 * (zy is not None and b.y0 - 1 < Z[1] < b.y1 + 1)
            return bad + sum(abs(m) for m, c, z in zip(mine, ((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), Z) if np.sign(c - z) != np.sign(m))      # 名字和点隔着一根零线，看的人会以为它在那一边
        done.append(_place(ax, s, x[i], y[i], rad[i], cost))
    return out


def tag(ax, s, x=0, y=1.02):
    """分图号：小写字母，不加粗、不加括号。"""
    ax.text(x, y, s, transform=ax.transAxes, va='bottom', ha='left', color=F['fg'], fontsize=mpl.rcParams['font.size'] + 1)


def _ink(f, arts):
    """把这几样单独画在一张透明的纸上，返回哪些像素沾了墨。"""
    R = RendererAgg(int(f.bbox.width), int(f.bbox.height), f.dpi)
    for a in arts:
        a.draw(R)
    return np.asarray(R.buffer_rgba())[..., 3] > 60


def check(f, skip=()):
    """存之前查十二样，返回毛病清单。
    字：缺字、字太小、叠字、出边、字压在点上、字压在线上、字压在色块上（方块、柱子、填色、位图）、数太长（刻度上百万）。
    点和线：点落在框外、线出框、点叠住了（scatter 数的）、灰线糊了（pairs 数的）。
    压没压到，是真画出来一个像素一个像素比的。有意这样画的，把那一样的名字写进 skip，比如 skip=['字压在色块上']。
    这几样看不见，自己看：两条线叠在一起、箭头、inset_axes 画的小图、字和底分不分得清、数对不对。"""
    f.canvas.draw(); R = f.canvas.get_renderer(); W, H = f.bbox.width, f.bbox.height; bad, L, T, gone = list(getattr(f, 'gw_note', [])), [], [], set()
    for A in [A for ax in f.axes for A in (ax.xaxis, ax.yaxis)]:                  # 落在轴外面的刻度，matplotlib 不画，也就不查
        lo, hi = sorted(A.get_view_interval()); e = (hi - lo) * 1e-6; gone |= {q for k in A.get_major_ticks() + A.get_minor_ticks() if not lo - e <= k.get_loc() <= hi + e for q in (k.label1, k.label2)}
        big = [t for t in A.get_ticklabels() if t not in gone and t.get_visible() and len(re.sub(r'\D', '', t.get_text().split('.')[0])) >= 7]
        if big:
            bad.append(f'数太长：刻度上写到「{big[-1].get_text()}」。先换成万再画，单位写进轴名')
    for t in f.findobj(mpl.text.Text):
        if t in gone or not t.get_visible() or not t.get_text().strip():
            continue
        b = t.get_window_extent(R)
        if b.width < 1 or b.height < 1:
            continue
        s = t.get_text()
        if '$' not in s:
            g = fm.get_font(fm.findfont(t.get_fontproperties())); lack = ''.join(c for c in dict.fromkeys(s) if not c.isspace() and not g.get_char_index(ord(c)))
            if lack:
                bad.append(f'缺字：「{s}」里的「{lack}」，{g.family_name} 没有这个字')
        if t.get_fontsize() < MIN_PT:
            bad.append(f'字太小 {t.get_fontsize():.1f} 磅：{s}')
        if b.x0 < -1 or b.y0 < -1 or b.x1 > W + 1 or b.y1 > H + 1:
            bad.append(f'出边：{s}')
        L.append((s, b)); T.append(t)
    for i, (s, a) in enumerate(L):
        for q, b in L[i + 1:]:
            w, h = min(a.x1, b.x1) - max(a.x0, b.x0), min(a.y1, b.y1) - max(a.y0, b.y0)
            if w > 1 and h > .25 * min(a.height, b.height):
                bad.append(f'叠字：「{s}」和「{q}」')
    dots, lines, block = (np.zeros((int(H), int(W)), bool) for _ in range(3))
    for own in [f] + [ax for ax in f.axes if ax.get_visible()]:                   # 底色的块是给字垫的，不算。空心的块算线
        solid = lambda p: p.get_fill() and p.get_facecolor()[3] > 0; more = [a for a in own.artists if a.get_visible()]; pt = [p for p in list(own.patches) + more if isinstance(p, mpl.patches.Patch) and p.get_visible()]; lines |= _ink(f, [n for n in (list(f.lines) if own is f else []) + more if isinstance(n, mpl.lines.Line2D) and n.get_visible()]); block |= _ink(f, [p for p in pt if solid(p) and not mpl.colors.same_color(p.get_facecolor(), f.get_facecolor())] + [m for m in own.images if m.get_visible()]); lines |= _ink(f, [p for p in pt if not solid(p)])
    for ax in f.axes:
        if not ax.get_visible():
            continue
        out = lambda P: P[(P[:, 0] < ax.bbox.x0 - .6) | (P[:, 0] > ax.bbox.x1 + .6) | (P[:, 1] < ax.bbox.y0 - .6) | (P[:, 1] > ax.bbox.y1 + .6)]; ok = lambda P: np.asarray(np.ma.filled(P, np.nan), float); back = lambda p: '({:.3g}, {:.3g})'.format(*ax.transData.inverted().transform(p)); where = f'第 {f.axes.index(ax) + 1} 格'
        for c in ax.collections:
            if not c.get_visible():
                continue
            if isinstance(c, PathCollection):
                dots |= _ink(f, [c]); P = ok(c.get_offsets()); P = P[np.isfinite(P).all(1)]
                if len(P) and c.get_offset_transform() == ax.transData and len(o := out(ax.transData.transform(P))):
                    bad.append(f'点落在框外：{where}有 {len(o)} 个，头一个在 {back(o[0])}')
            elif isinstance(c, LineCollection):
                lines |= _ink(f, [c])
            else:
                block |= _ink(f, [c])
        for n in ax.lines:
            if not n.get_visible():
                continue
            m, w = n.get_marker(), n.get_linestyle(); lone = w in ('None', 'none', '', ' ')
            if not lone:
                n.set_marker('None'); lines |= _ink(f, [n]); n.set_marker(m)
            if m not in ('None', 'none', '', ' ', None):
                n.set_linestyle('None'); dots |= _ink(f, [n]); n.set_linestyle(w)
            P = ok(n.get_xydata()); P = P[np.isfinite(P).all(1)]
            if len(P) and n.get_transform() == ax.transData and len(o := out(ax.transData.transform(P))):
                bad.append(f'{"点落在框外" if lone else "线出框"}：{where}有 {len(o)} 个，头一个在 {back(o[0])}')
        lines |= _ink(f, [p for p in ax.spines.values() if p.get_visible()])
    for (s, _), t in zip(L, T):
        k = _ink(f, [t])
        for name, m in (('字压在点上', dots), ('字压在线上', lines), ('字压在色块上', block)):
            if (k & m).sum() > 1:
                bad.append(f'{name}：「{s}」')
    return [b for b in dict.fromkeys(bad) if not b.startswith(tuple(skip))]


def save(f, name, dpi=600, strict=True, skip=()):
    """存 name.pdf 和 name.png。strict 时有毛病就不存。skip 见 check()。"""
    bad = check(f, skip)
    if bad and strict:
        raise ValueError('这张图先别存：\n  ' + '\n  '.join(bad))
    for e in ('pdf', 'png'):
        f.savefig(f'{name}.{e}', dpi=dpi)
    return bad


if __name__ == '__main__':                       # 自己试一遍：python3 guanwu_fig.py --demo [存到哪]
    import sys
    a = [v for v in sys.argv[1:] if v != '--demo']; out = a[0] if a else '.'
    if '--demo' not in sys.argv or out.startswith('-'):
        print(__doc__); print('python3 guanwu_fig.py --demo 目录　把例子全跑一遍，图存进这个目录，再种二十来处错'); sys.exit(0 if len(sys.argv) == 1 or '--help' in sys.argv else 2)
    os.makedirs(out, exist_ok=True)
    assert abs(float(ppf(.975)) - 1.959963985) < 1e-6 and abs(float(ppf(.01)) + 2.326347874) < 1e-6
    rng = np.random.default_rng(7)
    for face in FACE:
        f, ax = fig(178, 66, cols=3, face=face, gridspec_kw=dict(width_ratios=[.95, 1.2, 1.1], left=.02, right=.985, top=.88, bottom=.17, wspace=.78))
        cells(ax[0], ['语言'] * 126 + ['图像'] * 63 + ['视频'] * 22 + ['机器人'] * 9, pick='机器人'); tag(ax[0], 'a')
        dust(ax[1], [f'第 {i} 项' for i in range(1, 9)], [.42, .30, .11, .55, -.18, .24, .07, -.31], [.03, .05, .09, .12, .05, .16, .02, .20], unit='效应（标准差）'); tag(ax[1], 'b')
        g, h = np.sort(rng.integers(0, 3, 26)), np.sort(rng.integers(0, 3, 34)); T = np.where(g[:, None] == h[None], .82, .16) + rng.normal(0, .12, (26, 34)); p, q = rng.permutation(26), rng.permutation(34); T = np.clip(T[p][:, q], 0, None); ro, co = seriate(T)
        dots(ax[2], T[ro][:, co], pick_row=4); tag(ax[2], 'c')
        G = g[p][ro]; runs = 1 + int(np.sum(G[1:] != G[:-1])); assert runs == 3, f'重排没把三类排到一起：{runs} 段'
        save(f, os.path.join(out, f'demo_{face}')); print(face, '过')
    # pairs 和 scatter：24 位读者（示例数据），三种说明，三位和大家反着走
    n, odd = 24, [6, 13, 20]; pace = rng.normal(0, .16, n); T = np.exp(np.log([[13, 26, 17] if i in odd else [13, 21, 33] for i in range(n)]) + pace[:, None] + rng.normal(0, .09, (n, 3))); d = np.c_[T[:, 2] - T[:, 1], rng.normal(0, .45, n) + [1.4 if i in odd else 0 for i in range(n)]]
    for face in FACE:
        f, ax = fig(178, 68, cols=2, face=face, gridspec_kw=dict(left=.05, right=.97, top=.86, bottom=.18, wspace=.42))
        m = pairs(ax[0], T, ['无', '短', '长'], pick=odd, say='3 位相反', what='说明'); tag(ax[0], 'a  每件看了几秒', y=1.03); assert m['n'] == n and np.allclose(m['med'], np.median(T, 0))
        scatter(ax[1], d[:, 0], d[:, 1], pick={i: f'读者 {i + 1}' for i in odd}); ax[1].set_xlabel('多看几秒，长减短'); tag(ax[1], 'b  多说对几处，长减短', y=1.03)
        f.text(.05, .025, '示例数据', color=F['sub'], fontsize=6.5); save(f, os.path.join(out, f'demo2_{face}')); print(face, 'pairs scatter 过')
    # 种错：每一样都要报出来，没种的不许乱报
    f, a = fig(86, 40); a.text(.5, .5, '一'); a.text(.5, .5, '二'); a.text(.1, .1, '小', fontsize=5); assert len(check(f)) >= 2, '种的错没查出来'; print('种错：', check(f))
    def one(do):
        f, a = fig(86, 50, gridspec_kw=dict(left=.15, right=.95, bottom=.2, top=.9)); a.set_xlim(0, 10); a.set_ylim(0, 10); only(a, 'both'); a.scatter([2, 5], [2, 5], s=15); a.plot([1, 9], [8, 8]); a.text(5, 6, '好好的'); do(a); return check(f)
    assert one(lambda a: None) == [], one(lambda a: None)
    for want, do in {'字压在点上': lambda a: a.text(5, 5, '压点', ha='center', va='center'), '字压在线上': lambda a: a.text(3, 8, '压线', va='center'), '点落在框外': lambda a: a.scatter([11], [5], clip_on=False), '线出框': lambda a: a.plot([1, 9], [9, 12]), '缺字': lambda a: a.text(3, 4, '\U0001F600'),
                     '字压在色块上': lambda a: (a.add_patch(Rectangle((2.5, 2.5), 2, 2, fc=F['fg'])), a.text(2.6, 3, '压块')), '字压在色块上：': lambda a: (a.fill_between([6, 9], [1, 1], [3, 3], color=F['mute']), a.text(6.5, 2, '压面', va='center')), '字压在线上：': lambda a: (a.figure.add_artist(plt.Line2D([.2, .8], [.55, .55], color=F['fg'])), a.text(6, 4.8, '压在图的线上'))}.items():
        got = one(do); assert len(got) == 1 and got[0].startswith(want), (want, got); print('种错报出来了：', got[0])
    assert one(lambda a: (a.add_patch(Rectangle((2.5, 2.5), 2, 2, fc=F['bg'])), a.text(2.6, 3, '垫底'))) == [], '字底下垫一块底色，不该报'
    big = lambda **k: fig(120, 75, gridspec_kw=dict(left=.15, right=.78, top=.9, bottom=.2), **k); G = np.random.default_rng(3); Y = 20 + np.cumsum(G.normal(3, 2, (30, 5)), 1); five = [f'第 {i} 周' for i in range(5)]
    def end(ax, s):                                # 名字离自己那条线的头几磅
        t = next(t for t in ax.texts if t.get_text() == s); return t.xy
    f, ax = big(); Z = Y.copy(); Z[4] = [60, 58] + [np.nan] * 3; Z[8] = np.nan; m = pairs(ax, Z, five, pick={4: '第 5 位'}); assert end(ax, '第 5 位') == (1, 58.) and check(f) == [] and (m['n'], m['miss']) == (29, 1), (check(f), m); print('半路缺的：名字停在他最后来的那一次。画了 29 个，整行缺 1 个')
    f, ax = big(); Z = Y.copy(); Z[4] = [60, 65, 70, 80, 95]; Z[7] = [30, 20, 15, 8, 3]; pairs(ax, Z, five, pick=[4, 7], say='2 位相反'); assert end(ax, '2 位相反')[1] in (95, 3) and check(f) == []; print('合写的名字：两条线隔得远，靠到其中一条旁边')
    f, ax = big(); a, b = G.integers(1, 8, 300), G.integers(1, 8, 300); m = scatter(ax, a, b); got = check(f); assert m['under'] == 300 - 49 and got[0].startswith('点叠住了'), (m, got); print('种错报出来了：', got[0])
    f, ax = big(); scatter(ax, *G.normal(0, 1, (2, 20000))); got = check(f); assert got[0].startswith('点叠住了') and '分组' in got[0]; print('种错报出来了：', got[0])
    f, ax = big(); m = scatter(ax, a, b, pick={0: '第 1 条'}, merge=True); assert check(f) == [] and m['n'] == 300 and m['under'] == 0, (m, check(f)); print('合成大点以后不报了：', m)
    f, ax = big(); pairs(ax, np.repeat(Y, 3, 0), five); got = check(f); assert got[0].startswith('灰线糊了'); print('种错报出来了：', got[0])
    f, ax = big(); scatter(ax, G.uniform(1e4, 9e4, 40), G.uniform(2e6, 9e6, 40)); got = check(f); assert [t.get_text() for t in ax.get_xticklabels()][-2] in ('80,000', '100,000') and len(got) == 1 and got[0].startswith('数太长'), got; print('种错报出来了：', got[0])
    f, ax = big(); scatter(ax, G.uniform(1e4, 2e4, 9), G.normal(1000, 3, 9)); assert ax.get_ylim()[0] > 900 and ax.get_xlim()[0] > 0 and not ax.lines; print('数离 0 很远：不画零线，也不把 0 放进来')
    f, ax = big(); scatter(ax, np.arange(1950, 2027), G.normal(5, 1, 77), year='x'); assert '1,960' not in ''.join(t.get_text() for t in ax.get_xticklabels()); print('年份不加千分位')
    side = 0
    for q in range(20):                             # 专挑离零线近的点来点名，名字不许跑到线的那一边
        g = np.random.default_rng(q); a, b = g.normal(0, 1, (2, 40)); f, ax = fig(120, 80, gridspec_kw=dict(left=.12, right=.95, top=.9, bottom=.18)); scatter(ax, a, b, pick={int(i): f'第 {i} 只' for i in np.argsort(np.abs(b))[:3]}); f.canvas.draw(); R = f.canvas.get_renderer(); zero = ax.transData.transform([[0, 0]])[0, 1]
        side += sum((lambda w: ((w.y0 + w.y1) / 2 > zero) != (t.xy[1] > 0))(t.get_window_extent(R)) for t in ax.texts); plt.close(f)
    assert side <= 7, side; print(f'60 个离零线很近的点，名字跑到线那一边的有 {side} 个，都是点自己就挨着线，或者那一边挤满了')
    for want, do in {'一共 30 行': lambda ax: pairs(ax, Y, five, pick={99: '甲'}), '「甲」缺数': lambda ax: pairs(ax, np.where(np.arange(30)[:, None] == 4, np.nan, Y), five, pick={4: '甲'}), '「乙」缺数': lambda ax: scatter(ax, [np.nan, 1, 2], [1, 2, 3], pick={0: '乙'}), '要一样多': lambda ax: scatter(ax, [1, 2], [1, 2, 3])}.items():
        try:
            do(big()[1]); raise AssertionError(f'没报：{want}')
        except ValueError as e:
            assert want in str(e), (want, e); print('种错报出来了：', e)
    import inspect, tempfile, textwrap
    here = os.getcwd()                              # 说明里的例子，一段一段照抄了跑
    with tempfile.TemporaryDirectory() as tmp:
        os.chdir(tmp); sys.modules.setdefault('guanwu_fig', sys.modules['__main__'])
        try:
            for name, doc in [('文件头', __doc__)] + [(v.__name__, v.__doc__) for v in (cells, dust, dots, pairs, scatter)]:
                exec(textwrap.dedent(re.search(r'例子[^\n]*：\n((?: {4,}.*\n?)+)', inspect.cleandoc(doc))[1]), {}); print('照抄跑通了：', name)
        finally:
            os.chdir(here)
        assert len([v for v in os.listdir(tmp) if v.endswith('.pdf')]) == 7, os.listdir(tmp)
    old = os.environ.get('GW_FONTS'); keep = list(fm.fontManager.ttflist); fm.fontManager.ttflist[:] = [e for e in keep if e.name != 'Noto Serif SC']; os.environ['GW_FONTS'] = '/没有这个目录'
    try:
        _fonts(); raise AssertionError('缺字体没报')
    except RuntimeError as e:
        print('种错报出来了：', e)
    fm.fontManager.ttflist[:] = keep; os.environ.pop('GW_FONTS') if old is None else os.environ.update(GW_FONTS=old)
