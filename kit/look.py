"""量一张 1920×1080 的静帧，对着一套做好的幻灯片的分布报「过／看一眼／不过」。只要 numpy 和 PIL。
    python3 look.py 图.jpg [图2.jpg …]
    python3 look.py --poster 海报.png        # 竖版海报，先缩到 2000 宽再量，对着两张定稿海报的范围
过＝落在中间一半（四分位）。看一眼＝在 5% 到 95% 之间。不过＝外面，要说得出理由。红多的页，红的面积得等于一个数。
这把尺子量不出构图好不好、意思对不对，只查「像不像这一套」。白底的论文图、网页打印不归它管，用 kit/figures/guanwu_fig.py 的 check。种错自查：python3 look.py --plant"""
import sys, numpy as np
from PIL import Image
def lab(a):
    c = a / 255.; c = np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
    M = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]]); x = c @ M.T / np.array([.95047, 1, 1.08883])
    f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116); return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)
one = lambda h: lab(np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)]], float))[0]
PAPER, INK, BLK, HOT, CIN, WHITE = map(one, ('#efede7', '#060708', '#000000', '#ec5f3e', '#b23f2a', '#ffffff'))
def measure(im):
    a = np.asarray(im.convert('RGB'), float); L = lab(a); d = lambda c: np.sqrt(((L - c) ** 2).sum(-1)); Y = a @ [.2126, .7152, .0722]
    pb = (d(PAPER) < 5).mean(); bb = ((d(INK) < 5) | (d(BLK) < 5)).mean(); wb = (d(WHITE) < 3).mean(); kind = '白' if wb >= .35 and wb > pb else '纸' if pb >= .35 else '黑' if bb >= .30 else '满屏'
    return dict(底=kind, 平均亮度=float(Y.mean()), 朱砂占比=float(((d(HOT) < 20) | (d(CIN) < 20)).mean() * 100), 前景占比=float((d(PAPER) > 15).mean() * 100 if kind == '纸' else (d(WHITE) > 15).mean() * 100 if kind == '白' else (d(INK) > 8).mean() * 100))
def poster(im):
    """竖版海报。细线多，量出来的数跟着图的大小变，所以一律先缩到 2000 宽。有的海报纸面上有一层纸纹，整张暗一点，所以亮度按底色找平再比。"""
    a = np.asarray(im.convert('RGB').resize((2000, round(2000 * im.height / im.width)), Image.LANCZOS)); m = measure(Image.fromarray(a)); y = np.median(a @ [.2126, .7152, .0722]); m['平均亮度'] = float(m['平均亮度'] * 237. / max(y, 1)); m['底'] = '竖版海报' if m['底'] == '纸' else m['底'] + '底的竖版海报'; return m
R = {'黑': dict(平均亮度=((13, 30.5), (7, 57)), 朱砂占比=((0, .36), (0, 1.3)), 前景占比=((6, 25), (.7, 47))), '纸': dict(平均亮度=((216, 230.5), (185, 234)), 朱砂占比=((0, 3.3), (0, 5.9)), 前景占比=((4, 16), (1.4, 42))), '满屏': dict(朱砂占比=((0, .05), (0, .36))),
     '竖版海报': dict(平均亮度=((222, 227), (214, 232)), 朱砂占比=((0, .5), (0, 1.3)), 前景占比=((8, 12), (5, 20)))}          # 海报的范围照两张定稿海报往外放宽，「看一眼」那一圈是估的。
     # 满屏照片只有 8 张，立不了亮度的规矩。既不是黑底也不是纸底的，也落到这一档，先看是不是底色用错了
WHY = {'白': '这是白底，不归这把尺管。论文图用 guanwu_fig.py 的 check（save 存图之前会自己查一遍）', '竖版海报': '细红线这把尺认不出，自己看'}
def judge(m): return {k: '过' if q[0] <= m[k] <= q[1] else '看一眼' if w[0] <= m[k] <= w[1] else '不过' for k, (q, w) in R.get(m['底'], {}).items()}
if __name__ == '__main__':
    if '--plant' in sys.argv:
        new = lambda c, *box, size=(1920, 1080): [g := Image.new('RGB', size, c), [g.paste(k, b) for k, b in box]][0]; A2 = (2000, 2829); ink = [('#1a1a18', (900, 80, 1900, 480))]          # A2 上压一块墨，占 7%，再压别的
        r = [(n, m, judge(m)) for n, m in (('整屏灰', measure(new('#888888'))), ('黑底一条大红', measure(new('#060708', ('#ec5f3e', (0, 0, 1920, 120))))), ('纸底压了四成多的黑', measure(new('#efede7', ('#1a1a18', (0, 0, 1920, 480))))), ('白底一张图', measure(new('#ffffff', ('#1a1a18', (0, 0, 600, 480))))),
             ('海报红多了', poster(new('#efede7', *ink, ('#b23f2a', (0, 2000, 2000, 2120)), size=A2))), ('海报几乎是空的', poster(new('#efede7', ('#1a1a18', (900, 80, 1000, 180)), size=A2))), ('海报太黑', poster(new('#efede7', ('#1a1a18', (0, 900, 2000, 2000)), size=A2))), ('白底的海报', poster(new('#ffffff', *ink, size=A2))))]; print(*r, sep='\n')
        no = lambda i, k: r[i][2].get(k) == '不过'; assert r[0][1]['底'] == '满屏' and no(1, '朱砂占比') and '不过' in r[2][2].values() and r[3][1]['底'] == '白' and r[3][2] == {} and no(4, '朱砂占比') and no(5, '前景占比') and no(5, '平均亮度') and no(6, '前景占比') and no(6, '平均亮度') and r[7][1]['底'] == '白底的竖版海报' and r[7][2] == {}; print('八处种的错都报出来了'); sys.exit()
    P = '--poster' in sys.argv
    for p in [v for v in sys.argv[1:] if not v.startswith('--')]:
        im = Image.open(p); tall = im.height > im.width; m = (poster if P else measure)(im); j = judge(m); note = WHY.get(m['底'], '')
        if P and not tall: note = '这张是横的，--poster 只管竖版 A2'
        elif P and not j: note = f"{m['底']}：海报只有纸底一种，底色 #efede7，先改底色"
        elif not P and tall and m['底'] == '纸': note = '这张是竖的，海报要加 --poster'
        print(p.split('/')[-1], {k: round(v, 2) if isinstance(v, float) else v for k, v in m.items()}, j or '不判', note)
