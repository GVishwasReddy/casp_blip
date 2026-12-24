"""Makes the small fonts in shared/src/commonMain/composeResources/font, and KaoGlyphs.kt which says which one has each character.
Run after changing Dot's faces:  python tools/make_fonts.py   (needs fonttools)
The faces come from simulator/core/faces.h, so the app, the simulator and the website all show the same ones."""
import re
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib import instancer
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform

APP = Path(__file__).resolve().parent.parent
SIM = APP.parent / 'simulator'
OUT = APP / 'shared/src/commonMain/composeResources/font'
OUT.mkdir(parents=True, exist_ok=True)
SRC = {'mono': 'DejaVuSansMono-Bold.ttf', 'cjk': 'SourceHanSansJP-Bold.otf', 'sans': 'DejaVuSans-Bold.ttf', 'thai': 'NotoSansThai.ttf'}
strings = re.findall(r'"((?:[^"\\]|\\.)*)"', (SIM / 'core/faces.h').read_text(encoding='utf8'))
chars = {c for s in strings for c in s} | set('♡♪') | {chr(c) for c in range(32, 127)} | set('–—‘’“”•…₹€')
# no open font has these: built from ones they do have (source, degrees anticlockwise, size, lift), as in the simulator's bake_fonts.py
MADE = {'\u15dc': ('D', 270, .82, .06), '\u15dd': ('D', 90, .82, .06), '\u02f6': ('\u02dd', 0, 1, -.2)}

def rename(font, name):
    for r in list(font['name'].names):
        if r.nameID in (1, 3, 4, 6, 16): font['name'].setName(name.replace(' ', '') if r.nameID == 6 else name, r.nameID, r.platformID, r.platEncID, r.langID)

fonts = {k: TTFont(SIM / 'tools/fonts' / f) for k, f in SRC.items()}
mono = fonts['mono']; cmap = mono.getBestCmap(); glyphs = mono.getGlyphSet(); upm = mono['head'].unitsPerEm
for ch, (src, deg, scale, lift) in MADE.items():
    from math import radians
    from fontTools.pens.boundsPen import BoundsPen
    g = glyphs[cmap[ord(src)]]; adv = g.width
    b = BoundsPen(glyphs); g.draw(b); x0, y0, x1, y1 = b.bounds
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    if deg:
        h = (x1 - x0) * scale  # after a quarter turn the width is the height
        t = Transform().translate(adv / 2, lift * upm + h / 2).rotate(radians(deg)).scale(scale).translate(-cx, -cy)
    else: t = Transform().translate(0, lift * upm)
    pen = TTGlyphPen(glyphs); g.draw(TransformPen(pen, t))
    name = f'uni{ord(ch):04X}'
    mono['glyf'][name] = pen.glyph(); mono['hmtx'][name] = (adv, mono['glyf'][name].xMin if hasattr(mono['glyf'][name], 'xMin') else 0)
    mono['glyf'][name].recalcBounds(mono['glyf'])
    for t_ in mono['cmap'].tables:
        if t_.isUnicode(): t_.cmap[ord(ch)] = name

where, left = {k: set() for k in SRC}, set(chars)
for k, f in fonts.items():
    have = {c for c in left if ord(c) in f.getBestCmap()}; where[k] = have; left -= have
if left: raise SystemExit(f'no font has: {left}')
for k, f in fonts.items():
    if not where[k]: continue
    if 'fvar' in f: f = instancer.instantiateVariableFont(f, {a.axisTag: (700 if a.axisTag == 'wght' else a.defaultValue) for a in f['fvar'].axes})
    o = subset.Options(); o.layout_features = ['mark', 'mkmk', 'ccmp']; o.name_IDs = ['*']; o.notdef_outline = True; o.hinting = False
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in where[k]]); s.subset(f)
    rename(f, f'Dot {k.title()}'); f.save(OUT / f'dot_{k}{".otf" if "CFF " in f else ".ttf"}')
for w, name in ((300, 'light'), (400, 'regular'), (500, 'medium'), (600, 'semibold')):
    f = instancer.instantiateVariableFont(TTFont(APP / 'tools/fonts/Onest.ttf'), {'wght': w})
    o = subset.Options(); o.layout_features = ['kern', 'liga', 'mark', 'tnum', 'case', 'ccmp']; o.hinting = False
    s = subset.Subsetter(o); s.populate(unicodes=[*range(32, 0x250), *range(0x2010, 0x2040), 0x20b9, 0x20ac, 0x2122, 0x2190, 0x2192]); s.subset(f); f.save(OUT / f'onest_{name}.ttf')
esc = lambda s: ''.join(f'\\u{ord(c):04x}' for c in sorted(s))
(APP / 'shared/src/commonMain/kotlin/com/clasp/dot/ui/KaoGlyphs.kt').write_text('// Made by tools/make_fonts.py. Do not edit.\npackage com.clasp.dot.ui\n\n' + ''.join(f'internal const val {k.upper()}_CHARS = "{esc(v - {chr(i) for i in range(32, 127)})}"\n' for k, v in where.items() if k != 'mono'), encoding='utf8')
print({k: len(v) for k, v in where.items()}); print(*(f'{p.name} {p.stat().st_size}' for p in sorted(OUT.iterdir())), sep='\n')
