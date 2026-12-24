"""Bakes the glyphs Dot needs into core/fonts.cpp (4-bit alpha, plus a pre-blurred glow for the face).
Run: python tools/bake_fonts.py   (needs Pillow; fonts are open licence, see README)"""
import re, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
ROOT = Path(__file__).resolve().parent.parent
FONTS = [ROOT / 'tools/fonts' / f for f in ('DejaVuSansMono-Bold.ttf', 'SourceHanSansJP-Bold.otf', 'DejaVuSans-Bold.ttf', 'DejaVuSans.ttf', 'NotoSansThai.ttf')]
strings = re.findall(r'"((?:[^"\\]|\\.)*)"', (ROOT / 'core/faces.h').read_text(encoding='utf8'))
FACE = {c for s in strings for c in s.replace('\\\\', '\\')} | set(' ♡♪')
TEXT = {chr(c) for c in [*range(32, 127), *range(160, 256)]} | set('–—‘’“”•…₹€♡♪')
SETS = [('face31', 31, FACE, 3), ('face27', 27, FACE, 3), ('face23', 23, FACE, 3), ('face19', 19, FACE, 2),
        ('text11', 11, TEXT, 0), ('text14', 14, TEXT, 0), ('text18', 18, TEXT, 0), ('clock54', 54, set('0123456789:-'), 4)]
# characters no open font here has, built from ones they do: (source, degrees anticlockwise, size, lift)
MADE = {'\u15dc': ('D', 270, .82, .06), '\u15dd': ('D', 90, .82, .06), '\u02f6': ('\u02dd', 0, 1, -.2)}
COMBINING = {'\u0300', '\u0301'}

def missing_box(font):
    return font.getmask('\U0010fffe').getbbox(), bytes(font.getmask('\U0010fffe'))
def nib(img):
    px, out = list(img.tobytes()), bytearray()
    w, h = img.size
    for y in range(h):
        row = [min(15, (v + 8) // 17) for v in px[y * w:(y + 1) * w]] + [0] * (w & 1)
        out += bytes(row[i] | row[i + 1] << 4 for i in range(0, len(row), 2))
    return out

data, src, missed = bytearray(), [], set()
for name, size, chars, sigma in SETS:
    fonts = [ImageFont.truetype(str(f), size) for f in FONTS]
    boxes = [missing_box(f) for f in fonts]
    mono = fonts[0].getlength('0')
    rows = []
    for ch in sorted(chars):
        if ch in MADE:
            base, turn, scale, lift = MADE[ch]
            f = ImageFont.truetype(str(FONTS[0]), round(size * scale))
            l, t, r, b = f.getbbox(base, anchor='ls')
            im = Image.new('L', (r - l, b - t)); ImageDraw.Draw(im).text((-l, -t), base, font=f, fill=255, anchor='ls')
            im = im.rotate(turn, expand=True); w, h = im.size
            adv, pad, off = round(mono), sigma * 3, len(data)
            top = round(-size * lift) - h if turn else t + round(-size * lift)
            data += nib(im)
            big = Image.new('L', (w + 2 * pad, h + 2 * pad)); big.paste(im, (pad, pad))
            if sigma: data += nib(big.filter(ImageFilter.GaussianBlur(sigma)))
            rows.append(f'{{{ord(ch)},{off},{round((adv - w) / 2)},{top},{w},{h},{adv}}}'); continue
        f = next((f for f, b in zip(fonts, boxes) if ch in ' \xa0\xad' or (f.getmask(ch).getbbox(), bytes(f.getmask(ch))) != b), None)
        if f is None: missed.add(ch); continue
        l, t, r, b = f.getbbox(ch, anchor='ls')
        adv = round(f.getlength(ch))
        pad = sigma * 3
        w, h = max(0, r - l), max(0, b - t)
        if not (w and h): w = h = 0   # a space
        off = len(data)
        if w:
            im = Image.new('L', (w + 2 * pad, h + 2 * pad))
            ImageDraw.Draw(im).text((pad - l, pad - t), ch, font=f, fill=255, anchor='ls')
            data += nib(im.crop((pad, pad, pad + w, pad + h)))
            if sigma: data += nib(im.filter(ImageFilter.GaussianBlur(sigma)))
        if ch in COMBINING: l, adv = round(-mono / 2 - w / 2), 0   # sits over the character before it
        rows.append(f'{{{ord(ch)},{off},{l},{t},{w},{h},{adv}}}')
    src.append((name, size, sigma * 3, rows))
# app icons, 24 px, drawn four times too big: a rounded badge with the picture cut out of it
def icon(kind):
    k = 8; im = Image.new('L', (24 * k, 24 * k)); d = ImageDraw.Draw(im); s = lambda *v: [x * k for x in v]
    d.rounded_rectangle(s(0, 0, 24, 24), 7 * k, fill=255)
    def handset(cx, cy, z, fill):
        t = Image.new('L', im.size); q = ImageDraw.Draw(t)
        q.arc(s(cx - 6 * z, cy - 9 * z, cx + 6 * z, cy + 3 * z), 20, 160, fill=255, width=round(2.6 * z * k))
        for e in (-1, 1): q.rounded_rectangle(s(cx + e * 4.9 * z - 2 * z, cy - 2.6 * z, cx + e * 4.9 * z + 2 * z, cy + 1.4 * z), round(k * z), fill=255)
        im.paste(fill, (0, 0), t.rotate(-45, center=(cx * k, cy * k), resample=Image.BICUBIC))
    if kind == 'M':
        d.rounded_rectangle(s(4.5, 5.5, 19.5, 16), 4 * k, fill=0); d.polygon(s(7, 14, 7, 20, 13, 15), fill=0)
        for x in (8.5, 12, 15.5): d.ellipse(s(x - 1.1, 9.7, x + 1.1, 11.9), fill=255)
    if kind == 'W':
        d.ellipse(s(3.5, 3.5, 20.5, 20.5), fill=0); d.polygon(s(3.5, 20.5, 5, 14, 10, 19), fill=0); handset(12.3, 11.9, .8, 255)
    if kind == 'E':
        d.rounded_rectangle(s(4, 6, 20, 18), 1.5 * k, fill=0); d.line(s(5, 7.5, 12, 13, 19, 7.5), fill=255, width=round(1.7 * k), joint='curve')
    if kind == 'D':
        d.rounded_rectangle(s(5, 5.5, 19, 19), 2 * k, fill=0); d.rectangle(s(5, 9, 19, 10.3), fill=255)
        for x in (8.5, 15.5): d.rectangle(s(x - .8, 3.8, x + .8, 6.5), fill=0)
        for x in (8.5, 12, 15.5):
            for y in (12.8, 16.2): d.rectangle(s(x - 1, y - 1, x + 1, y + 1), fill=255)
    if kind == 'P': handset(11.5, 12.5, 1.05, 0)
    return im.resize((24, 24), Image.LANCZOS)
rows = []
for kind in 'ADEMPW':
    rows.append(f'{{{ord(kind)},{len(data)},0,-24,24,24,24}}'); data += nib(icon(kind))
src.append(('icons', 24, 0, rows))
out = ['// Generated by tools/bake_fonts.py. Do not edit.', '#include "gfx.h"', 'static const uint8_t D[] = {']
out += [','.join(map(str, data[i:i + 64])) + ',' for i in range(0, len(data), 64)] + ['};']
for name, size, pad, rows in src:
    out += [f'static const Glyph g_{name}[] = {{' + ','.join(rows) + '};', f'extern const Font {name} = {{g_{name}, {len(rows)}, {size}, {pad}, D}};']
(ROOT / 'core/fonts.cpp').write_text('\n'.join(out) + '\n', encoding='utf8')
print(f'{len(data) / 1024:.0f} KB of glyphs')
if missed: sys.exit('no font has: ' + ' '.join(f'{c} U+{ord(c):04X}' for c in sorted(missed)))
