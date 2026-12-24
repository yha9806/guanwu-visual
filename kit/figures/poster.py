"""观物 kit · 海报骨架。给一份字典，排出一页 A2 竖版（420×594 毫米），矢量，字体嵌在里面。

例子，从头到尾能抄：
        import sys; sys.dont_write_bytecode = True
        import math, poster
        def art(R):                                # 主图：30 根波浪线。R 里有空地在哪，坐标就是页面上的毫米
            y = lambda x, i: R.bl(60) + i * 9 + 6 * math.sin(x / 22 + i / 3)
            return ''.join(poster.line([[x, y(x, i)] for x in range(15, 406, 3)], .2 if i else .7, 'sub' if i else 'hot') for i in range(30)), {'根线': 30}
        poster.make(dict(
            head=['工作坊', 'WORKSHOP'], head_right='2027.03.12—13', title='听 一张 桌子', latin='Listening to a Table',
            data=['30 根线　示例数据', '一根线是一次敲'], words=['敲', '听', '记下来'], art=art,
            legend=[[('line:hot', '第一次敲')], '往下是后来的二十九次'],
            date='3.12—13', time=['周五、周六', '18:30—', '21:00'],
            place=[('地点', '城南木工房二楼'), ('带来', '一样家里的旧木头')], side=[('人数', '限 16 人')],
            foot=['示例数据：线的起伏由代码算出。', '整张海报由代码排出。']), '听一张桌子_A2')

字典里能写的：
head 页头左边几项｜head_right 页头右边｜title 标题｜latin 英文名｜data 数据行，一两行｜intro 介绍、points 要点，或者 words 几个词（占同一块地方，留一样）｜art 主图｜legend 图例，一两行｜date 日期｜time 时间，一到三行｜place 地点等，一两行，每行（名目，内容，小字可省）｜side 名额、主办等，最多四行｜foot 页脚，一两行。
只有一行的，直接写成一句话也行。head、title、art、date、place、foot 一定要有。

title：一两个字直接写。三个字以上，要紧的一个字最大，其余排两行。空格写在要断的地方：「听 一张 桌子」。英文词和数字整个算一块，不拆开。标点跟着前一个字走。
art 有三种写法：①一段 SVG，坐标是页面上的毫米。②「主图.svg」，别的软件存的也行，外壳自己脱掉，A2 那个比例的铺满整页，别的比例放进标题下面的空地。③函数 art(R) → SVG，或者（SVG，{'根线': 365}），顺便报画了几个，data 那行的数对不上就停。
R 里有：x0 x1 y0 y1 版心左右上下｜title side 标题和介绍占的那一块（左，上，右，下），没有介绍 side 是 None｜bl(n) 第 n 条基线的 y｜cs(i) ce(i) 第 i 栏的左边、右边｜C 颜色。
写主图用这几样：line 一串点连成线｜dot 一个点｜label 一行字，字号写第几级｜ink 量一行字多宽。
主图里引用的图片会装进页面，找不到就报错。

    python3 poster.py 稿子.json --export 存到哪/名字    # 稿子就是上面那份字典，art 写「主图.svg」，从稿子所在的目录找
    python3 poster.py --demo 目录                       # 排一张假活动《看潮》，主图现算。--plant 种错自查。--table 打印下面这张表

make 写出 名字.html，再用无头 Chrome 出 名字.png（2000 宽，dpi=300 就是 4960 宽）和 名字.pdf，页面框裁准成 420×594 毫米，再核字体。有毛病就停下，不出图。查哪些、哪些看不见，见 check()。

骨架。从两张定稿海报量来：
左右边各 15 毫米。12 栏，一栏 27.92，栏距 5。第 n 条基线在 y＝12＋3.5n。字号 13 级，一级乘 √2。「左」是笔画左缘贴着，「右」是笔画右缘贴着。

| 东西 | 第几条基线 | 第几栏 | 第几级 | 字体 字重 | 颜色 |
|---|---|---|---|---|---|
| 页头左，各项隔一个字 | −1 | 1 左 | 2 | 黑 400。字母数字用等宽 400 | 墨 |
| 页头右 | −1 | 12 右 | 2 | 等宽 400 | 墨 |
| 页头线 | 0 | 1—12 | | 线 .3 | 墨 |
| 主图 | 2—144，绕开标题那一块 | 1—12 | 图里的字 1—2 | 等宽、黑 400 | 墨、灰、一处朱砂 |
| 标题，一两个字，一个英文词或数字 | 28。g、p 往下伸的整行上提，不碰英文名 | 12 右，最宽到第 4 栏 | 13。放不下降到 12、11、10 | 宋 200。降了级的宋 300 | 墨 |
| 标题，三个字以上：要紧的字 | 28 | 小字左边，隔 3 毫米。是英文隔 7 毫米 | 13 | 宋 200 | 墨 |
| 标题，三个字以上：其余的，排两行 | 上下和大字齐。两行碰着了各让一点，留 0.8 毫米 | 12 右 | 11，正好一半 | 宋 300 | 墨 |
| 标题，要紧的那块太长（OpenAI） | 没有最大的，两行一样大，上下位置同上 | 12 右，两行各自靠右 | 11 | 宋 300 | 墨 |
| 英文名 | 34 | 12 右 | 6 | Instrument Serif 斜体 | 墨 |
| 数据行 | 37、38 | 12 右 | 2 | 黑 400 | 墨、灰 |
| 介绍，两头齐 | 43 起，每行 2.5 条 | 8—12 | 4 | 宋 400 | 墨 |
| 要点，前面一个 1.5 毫米的方块 | 介绍末行下 3.5 条，每行 1.5 条 | 8—12 | 3 | 黑 400 | 墨 |
| 几个词（不写介绍的时候） | 48 | 9—12 匀开 | 6 | 宋 400 | 墨 |
| 图例 | 146、147.5 | 1 左 | 2 | 黑 400 | 墨 |
| 粗线 | 149 | 1—12 | | 线 .3 | 墨 |
| 日期 | 158 | 1 左 | 9，字距 −.02 | 宋 300 | 墨 |
| 时间，三行 | 154、156、158 | 日期右边第一个空栏 T，不早于第 4 栏 | 4 | 宋 400 | 墨 |
| 地点、带来的标签 | 154、158 | T＋1 | 2 | 黑 400 | 灰 |
| 地点、带来的内容 | 154、158 | T＋1 栏左缘再往右 11 毫米 | 5 | 宋 500 | 墨 |
| 内容后面的小字 | 第一行的在下面 155.5，第二行的接在后面 | 同上 | 3 | 黑 400 | 墨、灰 |
| 右边一组的标签 | 一两行 154、158。三四行 末行 158，隔 2 条 | T＋5 | 2 | 黑 400 | 灰 |
| 右边一组的内容 | 同上 | T＋5 栏左缘再往右 11 毫米 | 一两行 5。三四行 3 | 宋 500。黑 400 | 墨 |
| 细线 | 161.5 | 1—12 | | 线 .2 | 墨 |
| 页脚，出处写全 | 163、164 | 1 左 | 2 | 黑 400 | 灰 |

线宽三档，毫米：HAIR .2（刻度、页脚上面那条）、RULE .3（页头线、粗线）、BOLD .45（主图里要紧的线）。主图里几百根密排的线可以细到 .12，缩小了的总图细到 .08。唯一的朱砂线可以粗到 .7。
海报只有纸底一种。颜色和字号从 tokens.json 读，字体从 GW_FONTS 指的目录读，缺一样就报错。
什么时候别用：横的、方的、手机上看的。没有一张主图，只有字的通知。要放好几张照片的。这套骨架只有一处主图，照片当主角没试过。
"""
import base64, datetime, io, json, math, mimetypes, os, re, shutil, subprocess, sys, tempfile, textwrap
from collections import Counter
from types import SimpleNamespace as NS
from urllib.parse import unquote
from xml.etree import ElementTree as ET
sys.dont_write_bytecode = True
import numpy as np
from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'fonts'))          # 没写 GW_FONTS 就找这里
CHROME = os.environ.get('CHROME', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')


def _tokens():
    p = os.environ.get('GW_TOKENS') or os.path.join(HERE, '..', '..', 'tokens.json'); T = json.load(open(p, encoding='utf8'))
    c = {t['name']: t['value'] for t in T['color']['tokens']}; k = {t['name']: float(re.sub('[a-z]+$', '', t['value'])) for t in T['canvas']['tokens']}
    return c, k, [0.] + [float(t['value'][:-2]) for t in T['posterScale']['tokens']]


_C, _K, STEP = _tokens()                             # STEP[1] 到 STEP[13]：十三级字号，毫米
C = dict(paper=_C['surface-paper'], ink=_C['ink-primary'], sub=_C['ink-secondary'], line=_C['ink-rule'], grey=_C['ink-grey-print'], hot=_C['accent-cinnabar'], soft=_C['accent-cinnabar-soft'])
W, H, M, GUT, BASE, TOP = (_K['poster-' + n] for n in ('width', 'height', 'margin', 'gutter', 'baseline', 'header-rule-y'))
COL = (W - 2 * M - 11 * GUT) / 12; R = W - M
HAIR, RULE, BOLD = .2, .3, .45                       # 三档线宽，毫米
SAFE = 6                                             # 离纸边 6 毫米以内，裁刀可能切到，不放字
cs = lambda i: M + (i - 1) * (COL + GUT)             # 第 i 栏的左边
ce = lambda i: cs(i) + COL                           # 第 i 栏的右边
bl = lambda n: TOP + BASE * n                        # 第 n 条基线
# 代号: (字体名, 字重, 正斜, 文件)
FONT = {'s200': ('Noto Serif SC', 200, 'normal', 'NotoSerifSC-200.ttf'), 's300': ('Noto Serif SC', 300, 'normal', 'NotoSerifSC-300.ttf'), 's400': ('Noto Serif SC', 400, 'normal', 'NotoSerifSC-400.ttf'), 's500': ('Noto Serif SC', 500, 'normal', 'NotoSerifSC-500.ttf'),
        'h400': ('Noto Sans SC', 400, 'normal', 'NotoSansSC-400.ttf'), 'h500': ('Noto Sans SC', 500, 'normal', 'NotoSansSC-500.ttf'), 'm400': ('Geist Mono', 400, 'normal', 'GeistMono-400.ttf'), 'm500': ('Geist Mono', 500, 'normal', 'GeistMono-500.ttf'), 'lat': ('Instrument Serif', 400, 'italic', 'InstrumentSerif-Italic.ttf')}
KEYS = dict(head='页头左边几项', head_right='页头右边', title='标题', latin='英文名', data='数据行，一两行', intro='介绍', points='要点', words='几个词', art='主图', legend='图例', date='日期', time='时间，一到三行', place='地点等，一两行', side='名额、主办等，最多四行', foot='页脚，一两行')
_F, _G = {}, {}


# ---------- 字：量笔画、写字 ----------
def _path(k):
    d = os.environ.get('GW_FONTS') or FONT_DIR; f = FONT[k][3]
    for p in (os.path.join(d, f), os.path.join(os.path.dirname(d.rstrip('/')), f)):      # 斜体那一种放在上一层目录
        if os.path.exists(p):
            return p
    raise FileNotFoundError(f'缺字体 {f}。在「{d}」和上一层都没找到。把静态字重放进一个目录，再 export GW_FONTS=那个目录。不拿别的字体顶')


def _font(k):
    if k not in _F:
        t = TTFont(_path(k), lazy=True)
        if 'fvar' in t:
            raise ValueError(f'{_path(k)} 是可变字体，Chrome 会把它印成 Type 3。换成静态字重')
        _F[k] = t, t.getBestCmap(), t.getGlyphSet(), t['head'].unitsPerEm; _G[k] = {}
    return _F[k]


def _glyph(k, ch):
    t, cm, gs, u = _font(k)
    if ch not in _G[k]:
        if ord(ch) not in cm:
            raise ValueError(f'缺字：「{ch}」（U+{ord(ch):04X}），{FONT[k][0]} 没有')
        g = gs[cm[ord(ch)]]; p = BoundsPen(gs); g.draw(p); _G[k][ch] = g.width / u, tuple(v / u for v in p.bounds) if p.bounds else None
    return _G[k][ch]


def ink(k, s, size, ls=0, xs=None):
    """这几个字笔画的左、右、上、下（上下从基线量，往上是正），和写完走到哪。xs：每个字自己的位置。"""
    x = 0; b = [9e9, -9e9, -9e9, 9e9]
    for i, ch in enumerate(s):
        w, q = _glyph(k, ch); at = x if xs is None else xs[i] / size
        if q:
            b = [min(b[0], at + q[0]), max(b[1], at + q[2]), max(b[2], q[3]), min(b[3], q[1])]
        x = at + w + ls
    return tuple(v * size for v in b) + (x * size,)


def label(x, y, s, f='h400', step=2, fill='ink', edge='', ls=None, xs=None, over=False):
    """写一行字，返回 <text>。edge='L' 笔画左缘贴 x，'R' 笔画右缘贴 x，不写就从 x 起笔。主图里的字也用它写。over=True：有意压在图上，不报。"""
    size = STEP[step]; ls = (.03 if f[0] == 'm' else -.02 if f[0] == 's' and step >= 9 else 0) if ls is None else ls
    l, r, *_ = ink(f, s, size, ls, xs); X = x - l if edge == 'L' else x - r if edge == 'R' else x; fam, w, it, _ = FONT[f]
    at = f'{X:.3f}' if xs is None else ' '.join(f'{X + v:.3f}' for v in xs); t = s.replace('&', '&amp;').replace('<', '&lt;')
    return f'<text x="{at}" y="{y:.3f}" font-family="{fam}" font-weight="{w}" font-size="{size:g}" fill="{C.get(fill, fill)}"' + (' font-style="italic"' if it == 'italic' else '') + (f' letter-spacing="{ls * size:.4f}"' if ls and xs is None else '') + (' data-over="1"' if over else '') + f'>{t}</text>'


def line(p, w=HAIR, c='ink', cap='butt'):
    """一串点连成线，p 是 [[x, y], …]，毫米。"""
    return f'<path d="M{"L".join(f"{a:.2f} {b:.2f}" for a, b in p)}" fill="none" stroke="{C.get(c, c)}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="{cap}"/>'


def dot(x, y, r=1.5, c='hot', halo=0):
    """一个点。halo：外面先垫一圈纸色，压在线上才看得清。"""
    return (f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{r + halo:.3f}" fill="{C["paper"]}"/>' if halo else '') + f'<circle cx="{x:.3f}" cy="{y:.3f}" r="{r:.3f}" fill="{C.get(c, c)}"/>'


# ---------- 读一段 SVG，把里面的字都找出来 ----------
def _mat(s):
    A = np.eye(3)
    for n, v in re.findall(r'(\w+)\s*\(([^)]*)\)', s or ''):
        v = [float(q) for q in re.findall(r'-?[\d.]+(?:e-?\d+)?', v)]
        if n == 'translate': B = [[1, 0, v[0]], [0, 1, v[1] if len(v) > 1 else 0], [0, 0, 1]]
        elif n == 'scale': B = [[v[0], 0, 0], [0, v[-1], 0], [0, 0, 1]]
        elif n == 'matrix': B = [[v[0], v[2], v[4]], [v[1], v[3], v[5]], [0, 0, 1]]
        elif n == 'rotate':
            a = math.radians(v[0]); c, d = math.cos(a), math.sin(a); x, y = v[1:] if len(v) == 3 else (0, 0); B = [[c, -d, x - c * x + d * y], [d, c, y - d * x - c * y], [0, 0, 1]]
        else: raise ValueError(f'认不得 transform {n}')
        A = A @ np.array(B, float)
    return A


def texts(svg):
    """一段 SVG 里的每一行字：写了什么、什么字体、多大、笔画占哪一块。字体不在这几种里就报错。"""
    KEEP = ('font-family', 'font-weight', 'font-size', 'font-style', 'letter-spacing', 'text-anchor'); out = []
    def walk(e, st, A):
        st = {**st, **{k: e.get(k) for k in KEEP if e.get(k)}}; A = A @ _mat(e.get('transform')); tag = e.tag.split('}')[-1]
        if tag == 'svg':
            raise ValueError('主图里不要再套一层 <svg>。坐标直接用页面上的毫米。要缩放就包一层 <g transform="translate(x y) scale(k)">')
        if tag == 'text':
            s = ''.join(e.itertext())
            if e.get('style') or len(e): raise ValueError(f'主图里的字「{s}」用了 style 或 tspan，量不了。属性直接写在 <text> 上，最省事是用 poster.label()。别的软件存的图，先把字转成轮廓')
            if not s.strip(): return
            fam = st.get('font-family', '').split(',')[0].strip('\'" '); key = fam, int(st.get('font-weight', 400)), st.get('font-style', 'normal'); k = next((k for k, v in FONT.items() if v[:3] == key), None)
            if not k: raise ValueError(f'主图里的字「{s}」用的是 {key}，海报只有这几种：' + '、'.join(sorted({v[0] for v in FONT.values()})))
            size = float(st.get('font-size', 0)); ls = float(st.get('letter-spacing', 0)) / size; xs = [float(v) for v in e.get('x', '0').split()]; one = len(xs) == 1
            l, r, up, dn, adv = ink(k, s, size, ls, None if one else [v - xs[0] for v in xs]); x, y = xs[0] - {'middle': adv / 2, 'end': adv}.get(st.get('text-anchor'), 0), float(e.get('y', 0))
            P = A @ np.array([[x + l, x + r, x + l, x + r], [y - up, y - up, y - dn, y - dn], [1] * 4]); out.append(NS(s=s, k=k, size=size * math.sqrt(abs(np.linalg.det(A[:2, :2]))), x0=P[0].min(), y0=P[1].min(), x1=P[0].max(), y1=P[1].max(), over=bool(e.get('data-over'))))
        for c in e: walk(c, st, A)
    try: root = ET.fromstring(f'<g xmlns:xlink="http://www.w3.org/1999/xlink">{svg}</g>')
    except ET.ParseError as e: raise ValueError(f'这段 SVG 读不通：{e}')
    walk(root, {}, np.eye(3)); return out


# ---------- 主图：脱掉外壳，把图片装进页面 ----------
_MM = {'mm': 1, 'cm': 10, 'in': 25.4, 'pt': 25.4 / 72, 'pc': 25.4 / 6, 'px': 25.4 / 96, '': 25.4 / 96}


def _shell(s, room):
    """别的软件存的 .svg 带一层外壳，脱掉，照它的 viewBox 换算成毫米。外壳是 A2 那个比例的，铺满整页，一笔不挪。
    别的比例，放进标题和介绍下面那块空地，放到最大，靠左下。没有外壳的，坐标就是毫米，原样返回。"""
    s = re.sub(r'(?s)^\s*(<\?xml.*?\?>|<!DOCTYPE(?:[^\[>]|\[.*?\])*>|<!--.*?-->|\s)*', '', s)
    if not s.startswith('<svg'): return s
    m = re.match(r'(?s)<svg\b([^>]*)>', s); at = dict(re.findall(r'(?s)([\w:.-]+)\s*=\s*["\'](.*?)["\']', m[1])); body = re.sub(r'(?s)<metadata.*?</metadata>', '', s[m.end():s.rindex('</svg>')])
    size = [(lambda q: float(q[1]) * _MM[q[2]] if q else 0)(re.fullmatch(r'\s*([\d.]+)(mm|cm|in|pt|pc|px|)\s*', at.get(k, ''))) for k in ('width', 'height')]
    x, y, w, h = [float(v) for v in re.split(r'[\s,]+', at['viewBox'].strip())] if 'viewBox' in at else (0, 0, size[0] / _MM['px'], size[1] / _MM['px'])
    if w <= 0 or h <= 0: raise ValueError('主图的 <svg> 上没有 viewBox，也没有宽高，不知道该画多大。补一个 viewBox="0 0 420 594"')
    if abs(h / w - H / W) < .004: k, X, Y = W / w, 0, 0
    else: top = max([q[3] for q in (room.title, room.side) if q] + [room.y0]); k = min((room.x1 - room.x0) / w, (room.y1 - top) / h); X, Y = room.x0, room.y1 - h * k
    ns = ' '.join(f'{a}="{v}"' for a, v in at.items() if a.startswith('xmlns:')); return f'<g {ns} transform="translate({X - x * k:.4f} {Y - y * k:.4f}) scale({k:.6f})">{body}</g>'


def _embed(s, base):
    """主图引用的图片都装进页面里，搬到哪都不缺。找不到、打不开、在网上的，报错。"""
    def one(m):
        v = m[3]
        if v.startswith('data:'): return m[0]
        if re.match('[a-z]+://', v): raise ValueError(f'主图引用了网上的图片 {v}：先存到本地，再写文件名')
        f = os.path.join(base, unquote(v))
        if not os.path.isfile(f): raise ValueError(f'主图里的图片找不到：{v}（在 {os.path.abspath(base)} 里找的）')
        b = open(f, 'rb').read()
        if not f.lower().endswith('.svg'):
            from PIL import Image
            try: Image.open(io.BytesIO(b)).verify()
            except Exception: raise ValueError(f'主图里的图片打不开：{v}，文件坏了，或者不是图片')
        return f'{m[1]}{m[2]}data:{mimetypes.guess_type(f)[0] or "image/png"};base64,{base64.b64encode(b).decode()}{m[2]}'
    s = re.sub(r'(?s)(<image\b[^>]*?\bhref\s*=\s*)(["\'])(.*?)\2', one, s); far = re.search(r'\bhref\s*=\s*["\'](?!#|data:)([^"\']+)', s) or re.search(r'url\(\s*["\']?(?!["\']?#|["\']?data:)([^)]+)\)', s)
    if far: raise ValueError(f'主图引用了页面外面的东西：{far[1]}。放进同一段 SVG 里再用')
    return s


# ---------- 介绍那一段：折行、两头齐 ----------
SHUT, OPEN, THIN = '，。、\uff1b：！？」』）》”…', '「『（《“〔', '，、\uff1b：'          # \uff1b 是中文分号，写成编码


def wrap(s, w, f, size):
    """折行。数字和外文词不拆，标点不在行首，开括号不在行尾，末行不留一两个字。词被拆开了，自己在那里敲一个换行（\\n）。返回 [(一行, 这行要不要两头齐)]"""
    out = []
    for para in s.split('\n'):
        u = []
        for t in re.findall(r"[0-9A-Za-z.,:%'’&/+\-]+|.", para):
            if u and (t in SHUT or u[-1][-1] in OPEN): u[-1] += t
            else: u.append(t)
        for q in (1, .96, .93, .9, .87, .84):
            L = ['']
            for t in u:
                if L[-1].strip() and _wide(f, L[-1] + t, size)[1] > w * q * (1.03 if q == 1 else 1) and t != ' ': L.append('')
                L[-1] += t if L[-1] or t != ' ' else ''
            L = [v.strip() for v in L if v.strip()]
            if len(L) < 2 or len(L[-1]) > 2: break
        out += L
    return [(v, i < len(out) - 1) for i, v in enumerate(out)]


def _wide(f, s, size):
    """一行里每个字占多宽：中西文之间的空格四分之一字，行里的逗号顿号收成四分之三，行尾的标点只算到笔画。"""
    a = [.25 * size if ch == ' ' else .75 * size if ch in THIN and i < len(s) - 1 else (ink(f, ch, size)[1] if ch in SHUT and i == len(s) - 1 else _glyph(f, ch)[0] * size) for i, ch in enumerate(s)]; return a, sum(a)


def _spread(f, s, size, w, full):
    """每个字放在哪。full：把这一行撑到 w 宽，只撑汉字之间，不撑数字、外文词和空格两边。"""
    a, tot = _wide(f, s, size); al = lambda c: bool(re.match(r'[0-9A-Za-z.,:%]', c)); el = [not (al(p) and al(q)) and ' ' not in (p, q) for p, q in zip(s, s[1:])]; e = (w - tot) / max(1, sum(el)) if full and tot > .9 * w or tot > w else 0
    return [0] + list(np.cumsum([v + e * k for v, k in zip(a, el)]))


# ---------- 排一页 ----------
class Page:
    def __init__(self): self.out, self.box, self.bad = [], [], []

    def text(self, x, y, s, f, step, fill='ink', edge='', to=None, what='', **k):
        """写一行。to：右边最多到哪，过了就记一笔。"""
        t = label(x, y, s, f, step, fill, edge, **k); b = texts(t)[0]; b.what = what; self.out.append(t); self.box.append(b)
        if to and b.x1 > to + .05: self.bad.append(f'出栏：{what}「{s}」超出 {b.x1 - to:.1f} 毫米')
        return b

    def rule(self, y, w): self.out.append(f'<path d="M{M:g} {y:g}H{R:g}" stroke="{C["ink"]}" stroke-width="{w}"/>')

    def around(self, what, pad=0):
        B = [b for b in self.box if b.what in what]; return (min(b.x0 for b in B) - pad, min(b.y0 for b in B) - pad, max(b.x1 for b in B) + pad, max(b.y1 for b in B) + pad) if B else None


_HAN = re.compile('[\u3400-\u9fff\uf900-\ufaff\U00020000-\U0003ffff]')
TAIL = SHUT + '·—～'                                  # 标题里跟着前一块走的标点


def units(s):
    """标题拆成几段几块：空格断段。一个汉字一块，英文词和数字整个一块不拆，标点跟着前一块，左引号跟着后一块。"""
    out = []
    for seg in s.split():
        u, pre, word = [], '', False
        for ch in seg:
            if ch in OPEN: pre += ch; word = False
            elif ch in TAIL and u and not pre: u[-1] += ch; word = False
            elif word and not _HAN.match(ch): u[-1] += ch
            else: u.append(pre + ch); pre, word = '', not _HAN.match(ch)
        if pre: u.append(pre)
        out.append(u)
    return out


def _row(us, k, size):
    """一行里每一块、每个字放在哪。标点只占笔画加一点空，汉字和英文之间空一点。返回 [(这一块, 每个字的 x, 笔画左右上下)]"""
    x, was, out = 0, None, []
    for u in us:
        w = not _HAN.search(u); x += 0 if was is None else (0, .16, .28)[w + was] * size; xs = []; was = w
        for ch in u:
            g, q = _glyph(k, ch)
            if ch in OPEN + TAIL and q: a, b = (.08, .05) if ch in OPEN else (.06, .2); xs.append(x + (a - q[0]) * size); x += (q[2] - q[0] + a + b) * size
            else: xs.append(x); x += g * size
        out.append((u, xs, ink(k, u, size, 0, xs)))
    return out


_l, _r = (lambda row: min(q[2][0] for q in row)), (lambda row: max(q[2][1] for q in row))


def _title(P, s):
    U = units(s); flat = sum(U, []); big, a, b = STEP[13], STEP[11], bl(28); far = R - cs(4); P.units = flat                # 标题最宽到第 4 栏
    if not flat: raise ValueError('标题是空的')
    if all(len(u) == 1 and _HAN.match(u) for u in flat): return _title_han(P, s)
    def put(row, x, y, k, step):
        for u, xs, _ in row: P.text(x + xs[0], y, u, k, step, what='标题', ls=0, xs=[v - xs[0] for v in xs])
    if len(flat) <= 2:                                     # 一两块：排一行，用放得下的最大一级。g、p 这种往下伸的，整行往上提，不碰英文名
        low = bl(34) - .75 * STEP[6] - 1.5
        for n in (13, 12) if len(flat) == 2 else (13, 12, 11, 10):
            row = _row(flat, 's200' if n == 13 else 's300', STEP[n])
            y = min(b, low + min(q[2][3] for q in row))
            if _r(row) - _l(row) <= far and y - max(q[2][2] for q in row) >= TOP + 4: return put(row, R - _r(row), y, 's200' if n == 13 else 's300', n)
    wide = lambda us: (lambda q: _r(q) - _l(q))(_row(us, 's300', a)); cut2 = lambda us: min(((us[:i], us[i:]) for i in range(1, len(us))), key=lambda v: max(map(wide, v)), default=(us, []))
    head, rest = (U[0], U[1:]) if len(U) > 1 and len(U[0]) == 1 else ([flat[0]], [flat[1:]]); rows = None
    if len(rest) <= 2 and not (head[0][0] in OPEN and head[0][-1] not in SHUT):                                        # 要紧的一块最大，其余两行
        rows = [v for v in (rest if len(rest) == 2 else cut2(rest[0])) if v]; H1 = _row(head, 's200', big); wh = _r(H1) - _l(H1); air = 3 if _HAN.search(head[0]) else 7
        if wh + air + max(map(wide, rows)) > far: rows = None
    pair = rows or (U if len(U) == 2 else [U[0], sum(U[1:], [])] if len(U) > 2 and wide(U[0]) <= far >= wide(sum(U[1:], [])) else list(cut2(flat)))           # 放不下：没有最大的那一块，两行一样大
    if len(pair) > 2 or max(map(wide, pair)) > far: raise ValueError(f'标题「{s}」太长：排成两行还是过了第 4 栏。写短一点，长的放进介绍')
    G = [_row(v, 's300', a) for v in pair]; w = max(_r(g) - _l(g) for g in G); up, dn = (max(.8 * big, max(q[2][2] for q in H1)), min(-.05 * big, *(q[2][3] for q in H1 if _HAN.search(q[0])), 0)) if rows else (.8 * big, -.05 * big)
    han = lambda g, i, z: [q[2][i] for q in g if _HAN.search(q[0])] or [z]; X = [R - w - _l(g) if rows else R - _r(g) for g in G]; Y = [b - up + max(.8 * a, *han(G[0], 2, 0)), b - dn + min(-.05 * a, *han(G[-1], 3, 0))][:len(G)]
    if len(G) == 2:                                        # 上下两行碰着了，各让一点，留 0.8 毫米
        g = max([0] + [(Y[0] - p[3]) - (Y[1] - q[2]) + .8 for _, _, p in G[0] for _, _, q in G[1] if X[0] + p[0] < X[1] + q[1] and X[1] + q[0] < X[0] + p[1]]); Y = [Y[0] - g / 2, Y[1] + g / 2]
    for g, x, y in zip(G, X, Y): put(g, x, y, 's300', 11)
    if rows: put(H1, R - w - air - _r(H1), b, 's200', 13)


def _title_han(P, s):
    """全是汉字的标题。"""
    t = s.split(); big, a, b = STEP[13], STEP[11], bl(28)
    if len(t) == 1 and len(t[0]) <= 2: P.text(R, b, t[0], 's200', 13, edge='R', what='标题'); return
    if len(t) == 1: t = [s[0], s[1:]]
    if len(t[0]) > 1: raise ValueError(f'标题「{s}」：第一段只能是一个字，它最大。写成「听 一张 桌子」这样')
    if len(t) == 2: k = math.ceil(len(t[1]) / 2); t = [t[0], t[1][:k], t[1][k:]]
    if len(t) > 3 or max(map(len, t[1:])) > 3: raise ValueError(f'标题「{s}」太长：大字一个，后面两行，一行最多三个字')
    rows = [v for v in t[1:] if v]; n = max(map(len, rows)); _, r, up, dn, _ = ink('s200', t[0], big); up, dn = max(up, .8 * big), min(dn, -.05 * big); G = [[ink('s300', ch, a) for ch in v] for v in rows]
    off = max((c - n + .5) * a - g[4] / 2 + g[1] for v in G for c, g in enumerate(v)); x0 = R - off                    # 最靠右的那一笔正好贴着右边
    Y = [b - up + max(.8 * a, *(q[2] for q in G[0]), 0), b - dn + min(-.05 * a, *(q[3] for q in G[-1]), 0)][:len(rows)]                    # 第一行和大字顶齐，第二行和大字底齐
    if len(rows) == 2: g = max(0, max((Y[0] - q[3]) - (Y[1] - r[2]) for q, r in zip(*G)) + .8); Y = [Y[0] - g / 2, Y[1] + g / 2]              # 上下两个字都很满，会碰着，就各让一点，留 0.8 毫米
    for y, v, g in zip(Y, rows, G):
        for c, (ch, q) in enumerate(zip(v, g)): P.text(x0 + (c - n + .5) * a - q[4] / 2, y, ch, 's300', 11, what='标题', ls=0)
    P.text(x0 - n * a - 3, b, t[0], 's200', 13, edge='R', what='标题')


def _legend(P, rows):
    for n, row in zip((146, 147.5), rows):
        x, y = M, bl(n); m = y - .38 * STEP[2]
        for mark, s in [('', row)] if isinstance(row, str) else row:
            kind, _, c = mark.partition(':'); c = C.get(c or 'ink', c)
            if kind == 'dot': P.out.append(dot(x + 1.5, m, 1.5, c))
            elif kind == 'box': P.out.append(f'<rect x="{x:.3f}" y="{m - 1.5:.3f}" width="3" height="3" fill="{c}"/>')
            elif kind == 'dash': P.out.append(f'<rect x="{x + .15:.3f}" y="{m - 1.35:.3f}" width="2.7" height="2.7" fill="none" stroke="{c}" stroke-width=".28" stroke-dasharray=".7 .45"/>')
            elif kind == 'line': P.out.append(f'<path d="M{x:.3f} {m:.3f}h6" stroke="{c}" stroke-width="{RULE}"/>')
            elif kind: raise ValueError(f'图例的记号只有 dot box dash line，没有「{kind}」')
            x = P.text(x + (0 if not kind else 7.2 if kind == 'line' else 4.2), y, s, 'h400', 2, edge='L', to=R, what='图例').x1 + 6


_MARK = re.compile(r'(dot|box|dash|line)(:[\w#]+)?|')
_HOW = dict(head='["工作坊", "WORKSHOP"]', data='["第一行", "第二行"]', points='["一条", "一条"]', words='["敲", "听"]', time='["周六", "18:30—", "20:30"]', place='[["地点", "城南木工房二楼"]]', side='[["人数", "限 16 人"]]', foot='["第一行", "第二行"]', legend='"一句话"，或者 [[["dot:hot", "敲的地方"]]]')


def _norm(d):
    """把字典理成一个样子：只写了一句的包成一行，少套了一层方括号的补上，认不出的说清楚该怎么写。"""
    d = dict(d); text = lambda v: isinstance(v, str); seq = lambda v: isinstance(v, (list, tuple)); bad = lambda k: ValueError(f'{k}（{KEYS[k]}）认不出。写成 {_HOW[k]} 这样')
    for k in ('head_right', 'title', 'latin', 'intro', 'date'):
        if d.get(k) and not text(d[k]): raise ValueError(f'{k}（{KEYS[k]}）要写成一句话，加引号')
    for k in ('head', 'data', 'points', 'words', 'time', 'foot'):
        v = d.get(k); v = (v.split() if k == 'words' else [v]) if text(v) else v
        if v and not (seq(v) and all(map(text, v))): raise bad(k)
        if v: d[k] = list(v)
    for k in ('place', 'side'):
        v = d.get(k); v = [v] if v and seq(v) and all(map(text, v)) and 2 <= len(v) <= 3 else v
        if v and not (seq(v) and all(seq(q) and 2 <= len(q) <= (3 if k == 'place' else 2) and all(map(text, q)) for q in v)): raise bad(k)
        if v: d[k] = [tuple(q) for q in v]
    v = d.get('legend'); pair = lambda q: seq(q) and len(q) == 2 and all(map(text, q)) and bool(_MARK.fullmatch(q[0]))
    if v:
        v = [v] if text(v) else [[v]] if pair(v) else [list(v)] if seq(v) and all(map(pair, v)) else v
        if not seq(v): raise bad('legend')
        v = [[q] if pair(q) else q for q in v]
        for r in v:                                        # 记号写错了，单独说清楚
            for q in [r] if text(r) and ':' in r else [x[0] for x in r if seq(x) and x and text(x[0])] if seq(r) else []:
                if re.fullmatch(r'[a-z]+(:\w+)?', q) and not _MARK.fullmatch(q): raise ValueError(f'图例的记号只有 dot box dash line，没有「{q}」')
        if not all(text(r) or seq(r) and r and all(map(pair, r)) for r in v): raise bad('legend')
        d['legend'] = [r if text(r) else [tuple(q) for q in r] for r in v]
    return d


def _chars(v):
    """字典里写了哪些字，一个一个数。图例的记号不算。"""
    if isinstance(v, str): return Counter() if _MARK.fullmatch(v) else Counter(c for c in v if not c.isspace())
    return sum((_chars(q) for q in (v.values() if isinstance(v, dict) else v)), Counter()) if isinstance(v, (dict, list, tuple)) else Counter()


def _band(P, d):
    y = bl(158); x1 = P.text(cs(1), y, d['date'], 's300', 9, edge='L', what='日期').x1; T = next((i for i in range(4, 8) if cs(i) >= x1 + 3), 8)
    if T > 6: P.bad.append(f'出栏：日期「{d["date"]}」太长，右边三组放不下。写短一点，年份放页头')
    for n, s in zip((158, 156, 154), d.get('time', [])[::-1]): P.text(cs(T), bl(n), s, 's400', 4, edge='L', to=ce(T) + GUT / 2, what='时间')
    far = cs(T + 5) - GUT if d.get('side') and T <= 7 else R
    for i, (n, (k, v, *more)) in enumerate(zip((154, 158), d.get('place', []))):
        P.text(cs(T + 1), bl(n), k, 'h400', 2, 'sub', what='地点'); x = cs(T + 1) + 11; e = P.text(x, bl(n), v, 's500', 5, edge='L', to=far, what='地点').x1
        if more: P.text(x if i == 0 else e + STEP[3], bl(155.5 if i == 0 else n), more[0], 'h400', 3, 'ink' if i == 0 else 'sub', edge='L', to=far, what='地点')
    S = d.get('side', []); few = len(S) < 3
    for n, (k, v) in zip((154, 158) if few else range(160 - 2 * len(S), 160, 2), S):
        if k: P.text(cs(T + 5), bl(n), k, 'h400', 2, 'sub', what='右边一组')
        P.text(cs(T + 5) + 11, bl(n), v, *(('s500', 5) if few else ('h400', 3)), edge='L', to=R, what='右边一组')


def layout(d, base='.'):
    """把字典排成一页，返回 Page。先排字，再把空地告诉主图。base：主图和图片的文件名从哪个目录找。"""
    odd = [k for k in d if k not in KEYS]; lack = [k for k in ('head', 'title', 'art', 'date', 'place', 'foot') if not d.get(k)]
    if odd or lack: raise ValueError('。'.join((['字典里没有这几样：' + '、'.join(odd)] if odd else []) + (['还缺：' + '、'.join(f'{k}（{KEYS[k]}）' for k in lack)] if lack else [])) + '。能写的：' + '、'.join(f'{k}（{v}）' for k, v in KEYS.items()))
    raw = {k: v for k, v in d.items() if k != 'art'}; d = _norm(d)
    if d.get('words') and (d.get('intro') or d.get('points')): raise ValueError('words 和 intro、points 占同一块地方，留一样')
    for k, n in dict(data=2, legend=2, time=3, place=2, side=4, foot=2).items():
        if len(d.get(k) or []) > n: raise ValueError(f'{k}（{KEYS[k]}）写了 {len(d[k])} 行，最多 {n} 行')
    P = Page(); P.want = _chars(raw); x = M
    for i, s in enumerate(d['head']): b = P.text(x, bl(-1), s, 'm400' if s.isascii() else 'h400', 2, edge='' if i else 'L', what='页头'); x = b.x1 + STEP[2]
    if d.get('head_right'): P.text(R, bl(-1), d['head_right'], 'm400', 2, edge='R', what='页头')
    P.rule(TOP, RULE); _title(P, d['title'])
    if d.get('latin'): P.text(R, bl(34), d['latin'], 'lat', 6, edge='R', what='标题')
    for n, s, c in zip((37, 38), d.get('data', []), ('ink', 'sub')): P.text(R, bl(n), s, 'h400', 2, c, edge='R', what='标题')
    n, x, w = 43, cs(8), R - cs(8)
    if d.get('intro'):
        for i, (s, full) in enumerate(wrap(d['intro'], w, 's400', STEP[4])): P.text(x, bl(n + 2.5 * i), s, 's400', 4, xs=_spread('s400', s, STEP[4], w, full), to=R + .2, what='介绍')
        n += 2.5 * i + 3.5
    for s in d.get('points', []):
        for i, (v, _) in enumerate(wrap(s, w - 4.4, 'h400', STEP[3])):
            if i == 0: P.out.append(f'<rect x="{x:.3f}" y="{bl(n) - .38 * STEP[3] - .75:.3f}" width="1.5" height="1.5" fill="{C["ink"]}"/>')
            P.text(x + 4.4, bl(n), v, 'h400', 3, xs=_spread('h400', v, STEP[3], w - 4.4, False), to=R + .2, what='介绍'); n += 1.5
    if ws := d.get('words'):
        a = [ink('s400', s, STEP[6])[:2] for s in ws]; gap = (R - cs(9) - sum(q - p for p, q in a)) / max(1, len(ws) - 1); x = cs(9)
        if gap < STEP[6] * .6: P.bad.append(f'出栏：几个词太长，第 9—12 栏放不下：{"、".join(ws)}')
        for s, (p, q) in zip(ws, a): P.text(x, bl(48), s, 's400', 6, edge='L', what='介绍'); x += q - p + gap
    _legend(P, d.get('legend') or [])
    P.rule(bl(149), RULE); _band(P, d); P.rule(bl(161.5), HAIR)
    for n, s in zip((163, 164), d['foot']): P.text(M, bl(n), s, 'h400', 2, 'sub', edge='L', to=R, what='页脚')
    P.room = NS(x0=M, x1=R, y0=bl(2), y1=bl(144), title=P.around(['标题'], 5), side=P.around(['介绍'], 5), C=C, bl=bl, cs=cs, ce=ce)
    a = d['art'](P.room) if callable(d['art']) else d['art']; a, P.count = (a[0], dict(a[1])) if isinstance(a, tuple) else (a, {}); P.data = d.get('data', [])
    if re.fullmatch(r'[^<>\n]+\.svg', a.strip()):
        f = os.path.join(base, a.strip())
        if not os.path.isfile(f): raise ValueError(f'主图 {a} 找不到（在 {os.path.abspath(base)} 里找的）')
        a = open(f, encoding='utf8').read(); base = os.path.dirname(f) or '.'
    P.art = _embed(_shell(a, P.room), base); P.artbox = texts(P.art); P.name = re.sub(r'(?<=[^\x00-\x7f]) | (?=[^\x00-\x7f])', '', d['title']); return P


def check(P):
    """只靠算的：字压字、字出边、字出栏、字号不在十三级里、字没印全、标题拆开了、数对不上。图压字、图出边、主图里的字压在图上，要画出来才知道，在 check_art 里查。
    这几样看不见，自己看：主图好不好看、图片印出来够不够清楚、字压在照片上分不分得清、主图里没报数的个数对不对、细线印出来断不断。"""
    bad = list(P.bad); lost = P.want - Counter(c for b in P.box for c in b.s if not c.isspace())
    if lost: bad.append(f'字没印全：少了「{"".join(lost.elements())[:20]}」')
    big = [b.s for b in P.box if b.what == '标题' and b.k in ('s200', 's300')]; bad += [f'标题拆开了：「{u}」要在一起' for u in P.units if not any(u in s for s in big)]
    for u, n in P.count.items():                           # 主图自己报了画几个，data 那两行里的数要和它一样
        said = [int(v.replace(',', '')) for s in P.data for v in re.findall(rf'([\d,]+)\s*{re.escape(u)}', s)]
        if not said: bad.append(f'数对不上：主图画了 {n:,} {u}，data 里没写')
        elif set(said) != {n}: bad.append(f'数对不上：data 写了 {next(v for v in said if v != n):,} {u}，主图画了 {n:,} {u}')
    B = [(b, '') for b in P.box] + [(b, '主图里的') for b in P.artbox]
    for i, (a, u) in enumerate(B):
        if a.x0 < M - .06 or a.x1 > R + .25 or a.y0 < SAFE or a.y1 > H - SAFE: bad.append(f'字出边：{u}「{a.s}」占 {a.x0:.1f}—{a.x1:.1f}、{a.y0:.1f}—{a.y1:.1f}，左右要在 {M:g}—{R:g} 里')
        if min(abs(a.size / s - 1) for s in STEP[1:]) > .01: bad.append(f'字号不在十三级里：{u}「{a.s}」{a.size:.2f} 毫米')
        for b, v in B[i + 1:]:
            if a.x0 < b.x1 and b.x0 < a.x1 and a.y0 < b.y1 and b.y0 < a.y1: bad.append(f'字压字：{u}「{a.s}」和{v}「{b.s}」')
    return bad


def html(P, body=None, face=True):
    use = {}
    for b in P.box + P.artbox: use.setdefault(b.k, set()).update(b.s)
    css = ''
    for k, chars in use.items() if face else ():
        fam, w, it, _ = FONT[k]; o = subset.Options(); o.layout_features = []; o.hinting = False; o.drop_tables += ['meta']; s = subset.Subsetter(o); s.populate(text=''.join(sorted(chars)) + ' '); t = TTFont(_path(k)); s.subset(t); b = io.BytesIO(); t.save(b)
        css += f'@font-face{{font-family:"{fam}";font-weight:{w};font-style:{it};src:url(data:font/ttf;base64,{base64.b64encode(b.getvalue()).decode()}) format("truetype")}}\n'
    pt = lambda mm: f'{mm / 25.4 * 72:.2f}pt'
    return f'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>{P.name}　A2</title><style>
{css}html,body{{margin:0;background:{C['paper']}}}svg{{display:block;width:100vw;height:auto}}text{{white-space:pre}}
@page{{size:{pt(W)} {pt(H)};margin:0}}@media print{{html,body{{width:{W:g}mm;height:{H:g}mm;overflow:hidden}}svg{{width:{W:g}mm;height:{H:g}mm}}*{{-webkit-print-color-adjust:exact;print-color-adjust:exact}}}}
</style></head><body><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:g} {H:g}" role="img" aria-label="{P.name}，海报"><rect width="{W:g}" height="{H:g}" fill="{C['paper']}"/>
{body if body is not None else P.art + chr(10) + chr(10).join(P.out)}</svg></body></html>'''


# ---------- 出图 ----------
def _chrome(src, to, *more):
    if not os.path.exists(CHROME): raise FileNotFoundError(f'没有 Chrome：{CHROME}。写进环境变量 CHROME')
    u = tempfile.mkdtemp(prefix='gwposter')
    try: subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', f'--user-data-dir={u}', '--virtual-time-budget=8000', *more, 'file://' + os.path.abspath(src)], stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL, timeout=100)
    finally: shutil.rmtree(u, ignore_errors=True)
    if not os.path.exists(to): raise RuntimeError(f'Chrome 没写出 {to}：机器可能太忙，等一会儿再试')


def crop(pdf, w=W, h=H, xref=True):
    """Chrome 把 420×594 取整成 420.2×594.1。内容贴着左上角，把页面框改成从左上角起的正好 w×h 毫米，再重写文件里的地址表。"""
    b = open(pdf, 'rb').read(); ms = list(re.finditer(rb'/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]', b))
    if len(ms) != 1: raise ValueError(f'PDF 里有 {len(ms)} 页，应该只有 1 页')
    m = ms[0]; x0, y0, x1, y1 = map(float, m.groups()); w, h = w / 25.4 * 72, h / 25.4 * 72
    if x1 - x0 < w - .01 or y1 - y0 < h - .01: raise ValueError(f'页面 {x1 - x0:.1f}×{y1 - y0:.1f} 磅，比要的小，裁不了')
    box = f'[{x0:.3f} {y1 - h:.3f} {x0 + w:.3f} {y1:.3f}]'.encode(); new = b'/MediaBox ' + box + b' /TrimBox ' + box; at, by = m.start(), len(new) - len(m[0]); b = b[:at] + new + b[m.end():]
    if xref:
        i = b.rindex(b'\nxref\n') + 1; j = b.index(b'trailer', i); move = lambda q: b'%010d' % (int(q[1]) + (by if int(q[1]) > at else 0)) + q[2]
        b = b[:i] + re.sub(rb'(\d{10})( \d{5} n)', move, b[i:j]) + re.sub(rb'startxref\s+\d+', b'startxref\n%d' % i, b[j:])
    open(pdf, 'wb').write(b)


def check_pdf(pdf, fonts=None, info=None):
    """核四样：一页、正好 420×594、字体全嵌进去而且没有 Type 3 和外来的、文件里的地址表对得上（阅读器会悄悄修坏表，打得开不算数）。"""
    bad = []; run = lambda *a: subprocess.run(a, capture_output=True, text=True).stdout
    if not (shutil.which('pdffonts') and shutil.which('pdfinfo')) and fonts is None: return ['没有 pdffonts，字体和页面大小没查。brew install poppler']
    info = info or run('pdfinfo', '-f', '1', '-l', '1', pdf); n = int(re.search(r'Pages:\s+(\d+)', info)[1]); s = [float(v) * 25.4 / 72 for v in re.search(r'size:\s+([\d.]+) x ([\d.]+)', info).groups()]
    if n != 1: bad.append(f'PDF 有 {n} 页')
    if abs(s[0] - W) > .05 or abs(s[1] - H) > .05: bad.append(f'PDF 页面是 {s[0]:.2f}×{s[1]:.2f} 毫米，应该是 {W:g}×{H:g}')
    rows = [v for v in (fonts or run('pdffonts', pdf)).splitlines()[2:] if v.strip()]; ours = {re.sub(r'\W', '', v[0]) for v in FONT.values()}
    if not rows: bad.append('PDF 里一种字体都没有')
    for v in rows:
        name = v.split()[0].split('+')[-1]
        if 'Type 3' in v: bad.append(f'PDF 里有 Type 3 字体：{name}，印出来会发虚')
        if v.split()[-5] != 'yes': bad.append(f'字体没嵌进去：{name}')
        if name.split('-')[0] not in ours: bad.append(f'混进了别的字体：{name}')
    b = open(pdf, 'rb').read(); i = int(re.findall(rb'startxref\s+(\d+)', b)[-1]); k = 0
    if b[i:i + 4] != b'xref': return bad + ['PDF 的地址表坏了：startxref 指错了']
    L = b[i:b.index(b'trailer', i)].split(b'\n')[1:]; p = 0
    while p < len(L):
        q = L[p].split(); p += 1
        if len(q) != 2: continue
        for j in range(int(q[1])):
            e = L[p + j].split()
            if e[2] == b'n' and not b[int(e[0]):int(e[0]) + 30].startswith(b'%d %d obj' % (int(q[0]) + j, int(e[1]))): k += 1
        p += int(q[1])
    return bad + ([f'PDF 的地址表坏了：{k} 处对不上'] if k else [])


def check_art(P, tmp):
    """只画主图，把里面的字拿掉，看有没有画到别人的字上、画到自己的字底下、画到版心外面。一毫米 3 个像素。"""
    from PIL import Image
    k = 3; src, png = os.path.join(tmp, 'art.html'), os.path.join(tmp, 'art.png'); open(src, 'w', encoding='utf8').write(html(P, re.sub(r'(?s)<text\b.*?</text>', '', P.art), False)); _chrome(src, png, f'--window-size={int(W * k)},{int(H * k)}', '--force-device-scale-factor=1', f'--screenshot={png}')
    a = np.asarray(Image.open(png).convert('RGB'), int)[:int(H * k), :int(W * k)]; on = np.abs(a - a[2, 2]).sum(-1) > 24; bad = []; under = lambda b: on[max(0, int(b.y0 * k)):math.ceil(b.y1 * k), max(0, int(b.x0 * k)):math.ceil(b.x1 * k)].mean()
    if not on.any() and not P.artbox: bad.append('主图是空的：一笔都没画出来')
    for b in P.box:
        if (q := under(b)) > .002: bad.append(f'图压字：主图画到了「{b.s}」那一块，盖住 {q * 100:.1f}%')
    for b in P.artbox:
        if not b.over and (q := under(b)) > .01: bad.append(f'字压图：主图里的「{b.s}」压在图上，底下 {q * 100:.0f}% 有东西。挪开，或者先垫一块纸色。有意压的写 label(…, over=True)')
    out = on.copy(); out[int(TOP * k) + 2:int(bl(149) * k) - 2, int((M - .5) * k):math.ceil((R + .5) * k)] = False
    if out.any(): y, x = np.argwhere(out)[0] / k; bad.append(f'图出边：主图画到了版心外面，头一处在 ({x:.0f}, {y:.0f}) 毫米')
    return bad


def make(d, name, export=True, dpi=0, strict=True, base='.'):
    """排好、查过、写 名字.html。export 时再出 名字.png 和 名字.pdf。返回毛病清单，strict 时有毛病就停下。"""
    P = layout(d, base); bad = check(P); stop = lambda b: (_ for _ in ()).throw(ValueError('这张海报先别出：\n  ' + '\n  '.join(b))) if b and strict else None
    stop(bad); os.makedirs(os.path.dirname(os.path.abspath(name)), exist_ok=True)
    if export:
        tmp = tempfile.mkdtemp(prefix='gwposter')
        try: bad += check_art(P, tmp)
        finally: shutil.rmtree(tmp, ignore_errors=True)
        stop(bad)
    open(name + '.html', 'w', encoding='utf8').write(html(P))
    if export:
        from PIL import Image
        for e in ('.png', '.pdf'):
            if os.path.exists(name + e): os.remove(name + e)
        w, k = (1240, 4 * dpi / 300) if dpi else (1000, 2); h = math.ceil(w * H / W); _chrome(name + '.html', name + '.png', f'--window-size={w},{h}', f'--force-device-scale-factor={k:g}', f'--screenshot={os.path.abspath(name)}.png')
        im = Image.open(name + '.png').convert('RGB'); im.crop((0, 0, im.width, round(im.width * H / W))).save(name + '.png', dpi=(im.width / W * 25.4,) * 2)
        _chrome(name + '.html', name + '.pdf', '--no-pdf-header-footer', f'--print-to-pdf={os.path.abspath(name)}.pdf'); crop(name + '.pdf'); bad += check_pdf(name + '.pdf'); stop(bad)
    return bad


# ---------- 例子：假活动《看潮》，主图现算 ----------
def tide(days, hr, seed=5):
    """示例数据：一年里每一天、每一刻水多高。五种涨落相加（月亮的、太阳的、三样小的），再加上风把水推高推低的那一点。大小是随手定的，没有量过哪一处海面。
    返回 days 行，一行一天。这一天的末尾接着下一天的开头。"""
    T, s, h, p = 15., .5490165, .0410686, .0046418; n = len(hr) - 1; t = (np.arange(days)[:, None] * 24 + hr[None]); v = 0      # 地球转、月亮走、太阳走、月亮的近地点走，每小时几度
    for a, w, g in ((1., 2 * (T - s + h), 205), (.45, 2 * T, 0), (.30, 2 * T - 3 * s + 2 * h + p, 60), (.20, T + h, 120), (.15, T - 2 * s + h, 30)): v = v + a * np.cos(np.radians(w * t - g))
    r = np.random.default_rng(seed); m = days * n + 1; wind = 0
    for hours, a in ((36, .12), (90, .50)):          # 风：一阵大约一天半，一场大约四天
        k = max(1, round(hours / 24 * n)); x = np.linspace(-3, 3, 6 * k + 1); q = np.convolve(r.normal(size=m + 6 * k), np.exp(-x * x / 2), 'valid')[:m]; wind = wind + a * q / q.std()
    return v + wind[np.arange(days)[:, None] * n + np.arange(n + 1)[None]]


def sea(q, day, N, amp=15., far=.13, top=-20., w=(.12, .28), seed=5):
    """N 天的潮水，最近的一天（day）在最下面，往上退一天就小一点，退到最远只剩 far 那么大：每一天都是前一天的同一个倍数。
    近处的浪挡住远处的：从近到远一根一根画，被挡住的那一段不画。返回 (SVG, {'根线': 露出来的有几根})。"""
    hr = np.linspace(0, 24, 481); Z = tide(N, hr, seed)[::-1]; k = far ** (np.arange(N) / max(1, N - 1)); low = q.y1 - 12.5 - amp * -Z[0].min()      # 红线最低的地方，离底下的刻度还有一点
    y = top + (low - top) * k; g = np.arange(q.x0, q.x1 + .01, .25); wall = np.full(len(g), 1e9); out, names, eye, seen = [], [], [], 0; ago = lambda i: day - datetime.timedelta(i)
    for i in range(N):
        x1 = q.x0 + (q.x1 - q.x0) * k[i]; on = g <= x1 + 1e-6; v = np.interp(g, q.x0 + (g[on][-1] - q.x0) * hr / 24, y[i] - amp * k[i] * Z[i]); show = on & (v < wall - .02); wall = np.where(on, np.minimum(wall, v), wall)
        eye.append(np.where(show, v, np.nan)); cut = np.flatnonzero(np.diff(np.r_[0, show.astype(int), 0])); first = ago(i).day == 1; wide, c = (.7, 'hot') if i == 0 else (BOLD * (.35 + .65 * k[i]), 'ink') if first else (w[0] + (w[1] - w[0]) * k[i], 'sub'); one = []
        for a, b in zip(cut[::2], cut[1::2] - 1):
            if b > a: t = sorted({*range(a, b + 1, max(1, round(5 * k[i]))), b}); one.append(line(np.c_[g[t], v[t]], round(wide, 3), c))
        seen += bool(one); out.append(''.join(one))
        if first or i == N - 1: names.append((i, x1, v[on][-1]))
    o = out[::-1]; last = 1e9; eye = np.array(eye)                              # 远的先画，近的压在上面，红的最后
    for i, x, v in names:                                  # 每月 1 日写在那根线的右头，太挤就不写
        d = ago(i); t = f'{d.month}.{d.day}' if d.year == day.year and i < N - 1 else f'{d.year}.{d.month}.{d.day}'; wide = ink('m400', t, STEP[1], .03)[1]; x += 2.4
        if last - v < 3.2 and i < N - 1: continue
        for _ in range(40):                                # 前面的浪伸过来了，就往右让，让到空地方
            col = (g > x - 1.2) & (g < x + wide + 1.2); hit = np.abs(eye[:, col] - v) < 1.9
            if not hit.any(): break
            x = g[col][np.flatnonzero(hit.any(0))[-1]] + 1.6
        o.append(label(x, v + .6, t, 'm400', 1, 'sub', edge='L')); last = v
    X = lambda h: q.x0 + h / 24 * (q.x1 - q.x0); o += [line([[X(h), q.y1 - 9], [X(h), q.y1 - (6 if h % 6 == 0 else 7.5)]], HAIR) for h in range(25)]
    return ''.join(o + [label(X(h), q.y1 - 2.5, f'{h} 时' if h == 0 else str(h), 'h400' if h == 0 else 'm400', 2, 'sub', edge='L' if h < 24 else 'R') for h in (0, 6, 12, 18, 24)]), {'根线': seen}


def demo(N=365, day=datetime.date(2027, 9, 18), **k):
    """假活动《看潮》。根数、日期、周几、隔几天一道浪，都从 N 和 day 算，字和图不会对不上。"""
    d0 = day - datetime.timedelta(N - 1); md = f'{day.month} 月 {day.day} 日'; band = 360 / abs((24 * 2 * (15 - .5490165 + .0410686) + 180) % 360 - 180)      # 月亮那一样涨落，每天同一个钟点看，隔几天转回原样
    return dict(head=['讲座', 'LECTURE'], head_right=f'{day:%Y.%m.%d}', title='看潮', latin='Watching the Tide', data=[f'{N:,} 天　{N:,} 根线　示例数据', '一根线是一天，从左到右 24 小时'], art=lambda q: sea(q, day, N, **k),
                legend=[[('line:hot', f'{md}这一天。线抬起来是涨潮，落下去是退潮。')], f'往上一根是前一天，一直退到 {d0.year} 年 {d0.month} 月 {d0.day} 日，越远画得越小。每月 1 日粗一点。近处的浪挡住远处的。约 {band:.0f} 天一道浪，是一轮大潮小潮。'],
                date=f'{day.month}.{day.day}', time=['周' + '一二三四五六日'[day.weekday()], '18:30—', '20:30'], place=[('地点', '江边旧泵房', '南门进，走到底'), ('带来', '一双不怕湿的鞋')], side=[('名额', '40 人')],
                foot=['示例数据：潮水的高低由代码算出，五种涨落相加，再加一点风，没有量过哪一处海面。', '整张海报由代码排出。'])


def plant():
    """种错自查：好好的一张什么都不报，每种一处错都要报出来。"""
    ok = dict(demo(), art=line([[M, 200], [R, 200]])); tmp = tempfile.mkdtemp(prefix='gwposter'); n = 0
    def want(word, got):
        nonlocal n
        if not any(word in v for v in got): raise AssertionError(f'种了「{word}」，没报出来：{got}')
        n += 1; print('种错报出来了：', next(v for v in got if word in v))
    def boom(word, do):
        try: do()
        except Exception as e: return want(word, [str(e)])
        raise AssertionError(f'种了「{word}」，没报错')
    try:
        P = layout(ok); assert check(P) == [], check(P); assert check_art(P, tmp) == [], '好好的主图也报了'
        for t, whole in {'Light': ['Light'], '2027': ['2027'], 'AI 之后': ['AI', '之', '后'], '看见 AI': ['看', '见', 'AI'], '观物：之后': ['观', '物：', '之', '后'], '看潮\uff1b听风': ['看', '潮\uff1b', '听', '风'], '「观物」': ['「观', '物」'], 'OpenAI 之后': ['OpenAI', '之', '后'], '听 一张 桌子': list('听一张桌子')}.items():
            Q = layout(dict(ok, title=t)); got = [b.s for b in Q.box if b.what == '标题' and b.k in ('s200', 's300')]; assert sorted(got) == sorted(whole) and check(Q) == [], (t, got, check(Q))
        print('九种标题，英文词、数字没拆开，标点跟着前一个字')
        Q = layout(dict(ok, title='Light')); b = next(b for b in Q.box if b.s == 'Light'); b.s = 'Lig'; want('标题拆开了', check(Q)); want('字没印全', check(Q)); boom('太长', lambda: layout(dict(ok, title='Impressionism and After Impressionism')))
        for k, v, n1, whole in (('legend', '一行字', '图例', '一行字'), ('legend', '图例', '图例', '图例'), ('legend', ['dot:hot', '敲的地方'], '图例', '敲的地方'), ('legend', [['dot:hot', '敲的地方'], ['box', '没敲的']], '图例', '没敲的'), ('legend', [[['dot:hot', '敲的地方']], '第二行'], '图例', '第二行'), ('head', '讲座', '页头', '讲座'), ('points', '一条', '介绍', '一条'), ('words', '敲 看木纹', '介绍', '看木纹'), ('place', ['地点', '旧泵房'], '地点', '旧泵房'), ('side', ['名额', '40 人'], '右边一组', '40 人'), ('time', '周六', '时间', '周六')):
            Q = layout(dict(ok, **{k: v})); assert whole in [b.s for b in Q.box if b.what == n1] and check(Q) == [], (k, v, [b.s for b in Q.box if b.what == n1], check(Q))
        print('十一种省着写的，字都印全了')
        for k, v in (('legend', 5), ('legend', [5]), ('place', '城南'), ('side', [['名额']]), ('head', 3)): boom('认不出', lambda: layout(dict(ok, **{k: v})))
        boom('记号只有', lambda: layout(dict(ok, legend=[[('circle:hot', '敲的地方')]]))); boom('加引号', lambda: layout(dict(ok, date=9.2)))
        # 主图：别的软件存的外壳、图片、报的个数、字压在自己的线上
        shell = lambda a, b='<path d="M15 200H405" stroke="#1a1a18"/>': f'<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "a" "b">\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" {a}>{b}</svg>'
        Q = layout(dict(ok, art=shell('width="420mm" height="594mm" viewBox="0 0 420 594"'))); assert 'translate(0.0000 0.0000) scale(1.000000)' in Q.art and check_art(Q, tmp) == []; Q = layout(dict(ok, art=shell('width="504pt" height="360pt" viewBox="0 0 504 360"', '<rect width="504" height="360"/>'))); assert check_art(Q, tmp) == [], check_art(Q, tmp); print('两种外壳都脱掉了：A2 的铺满整页，小图放进标题下面的空地')
        from PIL import Image
        Image.new('RGB', (30, 20), '#1a1a18').save(os.path.join(tmp, '好的.png')); open(os.path.join(tmp, '坏的.png'), 'w').write('不是图'); pic = lambda v, a='href': f'<image {a}="{v}" x="20" y="200" width="150" height="100"/>'; Q = layout(dict(ok, art=pic('好的.png', 'xlink:href')), tmp); assert 'data:image/png;base64,' in Q.art and check_art(Q, tmp) == []; print('图片装进了页面')
        boom('找不到', lambda: layout(dict(ok, art=pic('没有这张.png')), tmp)); boom('打不开', lambda: layout(dict(ok, art=pic('坏的.png')), tmp)); boom('网上的图片', lambda: layout(dict(ok, art=pic('https://example.com/a.png')), tmp)); boom('找不到', lambda: layout(dict(ok, art='没有.svg'), tmp)); boom('页面外面', lambda: layout(dict(ok, art='<use href="别的.svg#a"/>'), tmp))
        rows = ''.join(line([[M, 300 + i], [R, 300 + i]], RULE) for i in range(20)); want('字压图', check_art(layout(dict(ok, art=rows + label(100, 310, '压在自己的线上'))), tmp)); pad = f'<rect x="98" y="306" width="24" height="6" fill="{C["paper"]}"/>'
        for a in (rows + pad + label(100, 310, '垫了一块'), rows + label(100, 310, '有意压的', over=True)): assert check_art(layout(dict(ok, art=a)), tmp) == []
        want('主图是空的', check_art(layout(dict(ok, art='<g/>')), tmp)); want('数对不上', check(layout(dict(ok, art=('<g/>', {'根线': 30}))))); want('data 里没写', check(layout(dict(ok, art=('<g/>', {'块砖': 30})))))
        for n1 in (30, 365): Q = layout(demo(n1)); assert check(Q) == [] and check_art(Q, tmp) == [] and Q.count == {'根线': n1} and f'{n1} 根线' in Q.data[0], (check(Q), check_art(Q, tmp))
        want('数对不上', check(layout(demo(3650)))); print('《看潮》换成 30 天、365 天，字和图都对得上。3,650 天有的线全被挡住，报了')
        want('字压字', check(layout(dict(ok, art=label(300, 90, '压在标题上')))))
        want('字出边', check(layout(dict(ok, art=label(5, 200, '出去了')))))
        want('字号不在十三级里', check(layout(dict(ok, art=label(100, 200, '大一点').replace('font-size="2.45"', 'font-size="3"')))))
        want('字压字', check(layout(dict(ok, art=f'<g transform="translate(200 40) scale(2)">{label(20, 20, "挪过来的")}</g>'))))          # 套了 transform 的也量得到
        want('出栏', check(layout(dict(ok, place=[('地点', '江边旧泵房后面那条路走到底左手第三间屋子的二楼')]))))
        want('出栏', check(layout(dict(ok, time=['周六、周日、下周一', '18:30']))))
        boom('缺字', lambda: layout(dict(ok, title='看\U0001F600'))); boom('没有这几样', lambda: layout(dict(ok, 副标题='多写的'))); boom('还缺', lambda: layout({k: v for k, v in ok.items() if k != 'date'}))
        boom('海报只有这几种', lambda: layout(dict(ok, art='<text x="20" y="200" font-family="Arial" font-size="2.45">Arial</text>'))); boom('太长', lambda: layout(dict(ok, title='听 一张很旧 桌子')))
        old, _F_ = os.environ.get('GW_FONTS'), dict(_F); _F.clear(); os.environ['GW_FONTS'] = '/没有这个目录'
        try: boom('缺字体', lambda: layout(ok))
        finally: _F.update(_F_); os.environ.pop('GW_FONTS') if old is None else os.environ.update(GW_FONTS=old)
        want('图压字', check_art(layout(dict(ok, art=line([[M, 100], [R, 100]]))), tmp)); want('图出边', check_art(layout(dict(ok, art=line([[M - 6, 200], [R, 200]]))), tmp))
        f = os.path.join(tmp, 'x'); assert make(ok, f) == []; good = subprocess.run(['pdffonts', f + '.pdf'], capture_output=True, text=True).stdout
        here = os.getcwd(); os.chdir(tmp); sys.modules['poster'] = sys.modules[__name__]        # 文件头那个例子，照抄了跑
        try: exec(textwrap.dedent(re.search(r'例子[^\n]*：\n((?: {4,}.*\n)+)', __doc__)[1]), {})
        finally: os.chdir(here)
        assert os.path.getsize(os.path.join(tmp, '听一张桌子_A2.pdf')) > 9999; print('文件头的例子照抄跑通了')
        want('Type 3', check_pdf(f + '.pdf', good.replace('CID TrueType    ', 'Type 3          ', 1))); want('没嵌进去', check_pdf(f + '.pdf', good.replace('yes yes yes', 'no  yes yes', 1))); want('混进了', check_pdf(f + '.pdf', good.replace('NotoSansSC', 'PingFangSC', 1)))
        _chrome(f + '.html', f + '2.pdf', '--no-pdf-header-footer', f'--print-to-pdf={f}2.pdf'); want('PDF 页面是', check_pdf(f + '2.pdf')); crop(f + '2.pdf', xref=False); want('地址表坏了', check_pdf(f + '2.pdf'))
    finally: shutil.rmtree(tmp, ignore_errors=True)
    print(f'{n} 处种的错都报出来了，好好的一处没报')


def main(a):
    free = [v for v in a if not v.startswith('--')]; dpi = 300 if '--300dpi' in a else 0
    if '--table' in a: print('\n'.join(v for v in __doc__.splitlines() if v.startswith('|')))
    elif '--plant' in a: plant()
    elif '--demo' in a: n = os.path.join(free[0] if free else '.', '看潮_A2'); make(demo(), n, dpi=dpi); print('出好了：', n)
    elif free:
        try: d = json.load(open(free[0], encoding='utf8'))
        except json.JSONDecodeError as e: raise ValueError(f'{free[0]} 读不通：第 {e.lineno} 行第 {e.colno} 个字附近，多半是少了逗号、引号，或者括号没配上')
        if not isinstance(d, dict): raise ValueError(f'{free[0]} 最外面要是一对花括号，里面写 "title": "看潮" 这样一项一项')
        n = free[1] if len(free) > 1 else os.path.splitext(free[0])[0]; make(d, n, export='--export' in a, dpi=dpi, base=os.path.dirname(os.path.abspath(free[0]))); print('出好了：', n)
    else: print(__doc__)


if __name__ == '__main__':
    try: main(sys.argv[1:])
    except (ValueError, RuntimeError, FileNotFoundError) as e:           # 自己写的话就够用了，不印那一大段报错。要看哪一行出的错，加 --trace
        if '--trace' in sys.argv: raise
        sys.exit(f'没有出图。\n{e}' if not (isinstance(e, FileNotFoundError) and e.filename) else f'没有出图。\n找不到 {e.filename}')
