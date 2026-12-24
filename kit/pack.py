#!/usr/bin/env python3
"""把一页动画打成一个文件：脚本、样式、图、字都装进去，断网也能放，发给别人只发这一个。
    python3 pack.py 页面.html --out 一个文件.html [--fonts 目录]
字只抠用到的那些。字体目录里要有 NotoSerifSC-200/300/500、NotoSansSC-400/500、GeistMono-400 的 .ttf。不给就用 GW_FONTS 指的目录，再没有就找 kit 旁边的 fonts/。做出来的网页里嵌了字体，发出去时附上 OFL 1.1 全文（见 CREDITS.md）。
页面里连 Google 字体的那一行会去掉。别的外面的地址不动，会报出来。"""
import argparse, base64, io, os, re, sys
from pathlib import Path

FACES = [("Noto Serif SC", 200, "NotoSerifSC-200"), ("Noto Serif SC", 300, "NotoSerifSC-300"), ("Noto Serif SC", 500, "NotoSerifSC-500"), ("Noto Sans SC", 400, "NotoSansSC-400"), ("Noto Sans SC", 500, "NotoSansSC-500"), ("Geist Mono", 400, "GeistMono-400")]
HOME = str(Path(__file__).resolve().parents[1] / "fonts")
KIND = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".mp4": "video/mp4"}


def subset_css(text, folder):
    """用到的字从六份字体里抠出来，写成 @font-face"""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    out, size = [], 0
    for fam, w, name in FACES:
        f = Path(folder) / (name + ".ttf")
        if not f.exists():
            sys.exit(f"字体不在：{f}。字体去哪下、文件叫什么，看 README 的「字体」")
        t = TTFont(f); o = subset.Options(); o.layout_features = ["kern", "liga"]; o.notdef_outline = True
        q = subset.Subsetter(o); q.populate(text="".join(c for c in text if ord(c) in t.getBestCmap())); q.subset(t); t.flavor = "woff"; b = io.BytesIO(); t.save(b)
        out.append('@font-face{font-family:"%s";font-weight:%d;src:url(data:font/woff;base64,%s)}' % (fam, w, base64.b64encode(b.getvalue()).decode())); size += len(b.getvalue())
    return "\n".join(out), size


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("page"); ap.add_argument("--out", required=True); ap.add_argument("--fonts", default=os.environ.get("GW_FONTS", HOME)); a = ap.parse_args()
    page = Path(a.page).resolve(); here = page.parent; s = page.read_text(encoding="utf-8"); left = []
    out_there = lambda u: re.match(r"(https?:)?//|data:|blob:|#", u)

    def near(u, base):
        f = (base / u.split("?")[0].split("#")[0]).resolve()
        if not f.exists():
            sys.exit(f"页面要的文件不在：{u}")
        return f

    def data(u, base):
        f = near(u, base)
        if f.suffix.lower() not in KIND:
            sys.exit(f"这种文件不会装：{u}")
        return "data:%s;base64,%s" % (KIND[f.suffix.lower()], base64.b64encode(f.read_bytes()).decode())

    def script(m):
        if out_there(m[1]):
            left.append(m[1]); return m[0]
        js = near(m[1], here).read_text(encoding="utf-8")
        if "</script" in js.lower():
            sys.exit(f"{m[1]} 里有 </script，装不进去")
        return "<script>\n" + js + "\n</script>"

    def style(m):
        u = re.search(r'href="([^"]+)"', m[0])[1]
        if not re.search(r'rel="(stylesheet|preconnect)"', m[0]):
            return m[0]
        if "fonts.googleapis.com" in u or "fonts.gstatic.com" in u:
            return ""
        if out_there(u):
            left.append(u); return m[0]
        f = near(u, here)
        return "<style>\n" + re.sub(r"url\((['\"]?)([^)'\"]+)\1\)", lambda k: k[0] if out_there(k[2]) else "url(%s)" % data(k[2], f.parent), f.read_text(encoding="utf-8")) + "\n</style>"

    s = re.sub(r'<link\b[^>]*\bhref="[^"]+"[^>]*>', style, s)
    s = re.sub(r'<script\b[^>]*\bsrc="([^"]+)"[^>]*>\s*</script>', script, s)
    s = re.sub(r'(<(?:img|video|audio|source)\b[^>]*\b(?:src|poster)=")([^"]+)(")', lambda m: m[0] if out_there(m[2]) else m[1] + data(m[2], here) + m[3], s)
    chars = "".join(sorted(set(re.sub(r"data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+", "", s)) | set("0123456789.,−-–—…%°　 ")))
    css, size = subset_css(chars, a.fonts); i = s.lower().find("</head>")
    if i < 0:
        sys.exit("页面里没有 </head>")
    s = s[:i] + "<style>\n" + css + "\n</style>\n" + s[i:]; Path(a.out).write_text(s, encoding="utf-8")
    print(f"{a.out}　{len(s.encode()) / 1e6:.2f} MB，{len(chars)} 个字，字体 {size / 1e6:.2f} MB" + (f"　还连着外面：{'、'.join(left)}" if left else ""))


if __name__ == "__main__":
    main()
