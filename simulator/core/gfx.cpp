#include "gfx.h"
#include <string.h>

uint32_t nextCp(const char*& s) {
  for (;;) {
    uint8_t c = *s;
    if (!c) return 0;
    s++;
    if (c < 0x80) return c == '\n' || c == '\t' ? ' ' : c;
    int n = c >= 0xf0 ? 3 : c >= 0xe0 ? 2 : c >= 0xc0 ? 1 : -1;
    if (n < 0) continue; // stray continuation byte
    uint32_t cp = c & (0x3f >> n);
    while (n && (uint8_t(*s) & 0xc0) == 0x80) { cp = cp << 6 | (*s++ & 0x3f); n--; }
    if (!n) return cp;
  }
}
const Glyph* findGlyph(const Font& f, uint32_t cp) {
  int lo = 0, hi = f.n - 1;
  while (lo <= hi) { int m = (lo + hi) / 2; if (f.g[m].cp == cp) return &f.g[m]; if (f.g[m].cp < cp) lo = m + 1; else hi = m - 1; }
  return nullptr;
}
static bool invisible(uint32_t cp) { return cp > 0xffff || cp == 0xfe0f || cp == 0x200d || cp < 32; } // emoji and joiners are left out
const Glyph* textGlyph(const Font& f, uint32_t cp) { if (invisible(cp)) return nullptr; auto* g = findGlyph(f, cp); return g ? g : findGlyph(f, '?'); }
bool drawable(const Font& f, const char* s) { while (uint32_t cp = nextCp(s)) if (cp != ' ' && !invisible(cp) && findGlyph(f, cp)) return true; return false; }

static int isqrt(int v) { int r = 0; while ((r + 1) * (r + 1) <= v) r++; return r; }
int chord(int y, int h, int r) { int d = (y > H / 2 ? y - H / 2 : H / 2 - y) + h / 2; return d >= r ? 0 : 2 * isqrt(r * r - d * d); }
int isin(int deg) { // Bhaskara's approximation
  deg %= 360; if (deg < 0) deg += 360;
  int s = deg > 180 ? -1 : 1, d = deg % 180, p = d * (180 - d);
  return s * (256 * 4 * p / (40500 - p));
}

static inline void blend(uint16_t& d, uint16_t c, int a) { // a: 0..16
  uint32_t D = (d | uint32_t(d) << 16) & 0x07e0f81f, C = (c | uint32_t(c) << 16) & 0x07e0f81f;
  D = (D + (((C - D) * a) >> 4)) & 0x07e0f81f;
  d = uint16_t(D | D >> 16);
}
void Gfx::mix(int x, int y, uint16_t c, int a) { blend(fb[y * W + x], c, a); }
void Gfx::clear(uint16_t c) { for (int i = 0; i < W * H; i++) fb[i] = c; }
void Gfx::rect(int x, int y, int w, int h, uint16_t c, int a) {
  for (int j = y < 0 ? 0 : y; j < y + h && j < H; j++) for (int i = x < 0 ? 0 : x; i < x + w && i < W; i++) blend(fb[j * W + i], c, a);
}
static void bits(uint16_t* fb, const uint8_t* p, int x, int y, int w, int h, uint16_t c, int a) {
  int stride = (w + 1) / 2;
  for (int j = 0; j < h; j++, p += stride) {
    int yy = y + j; if (yy < 0 || yy >= H) continue;
    for (int i = 0; i < w; i++) {
      int v = p[i >> 1] >> (i & 1 ? 4 : 0) & 15, xx = x + i;
      if (v && xx >= 0 && xx < W) blend(fb[yy * W + xx], c, ((v + (v >> 3)) * a) >> 4);
    }
  }
}
void Gfx::glyph(const Font& f, const Glyph& g, int x, int base, uint16_t c, int a) { bits(fb, f.data + g.off, x + g.x, base + g.y, g.w, g.h, c, a); }
void Gfx::glow(const Font& f, const Glyph& g, int x, int base, uint16_t c) {
  if (f.pad && g.w) bits(fb, f.data + g.off + (g.w + 1) / 2 * g.h, x + g.x - f.pad, base + g.y - f.pad, g.w + 2 * f.pad, g.h + 2 * f.pad, c, 16);
}
int Gfx::width(const Font& f, const char* s) const { int w = 0; while (uint32_t cp = nextCp(s)) if (auto* g = textGlyph(f, cp)) w += g->adv; return w; }
int Gfx::text(const Font& f, const char* s, int x, int base, uint16_t c, int a) {
  while (uint32_t cp = nextCp(s)) if (auto* g = textGlyph(f, cp)) { glyph(f, *g, x, base, c, a); x += g->adv; }
  return x;
}
// how many bytes of s fit in `room`
static int fitBytes(const Font& f, const char* s, int room) {
  const char* p = s; int w = 0;
  for (;;) { const char* q = p; uint32_t cp = nextCp(q); if (!cp) return int(p - s); auto* g = textGlyph(f, cp); if (g && (w += g->adv) > room) return int(p - s); p = q; }
}
static void copyCut(char* out, int cap, const char* s, int n, bool dots) {
  if (n > cap - 4) { n = cap - 4; while (n && (uint8_t(s[n]) & 0xc0) == 0x80) n--; }
  while (n && s[n - 1] == ' ') n--;
  memcpy(out, s, n); strcpy(out + n, dots ? "…" : "");
}
void Gfx::centred(const Font& f, const char* s, int base, uint16_t c, bool glowing) {
  char buf[128];
  int mid = base - f.size / 3, room = chord(mid, f.size);
  if (width(f, s) > room) { copyCut(buf, sizeof buf, s, fitBytes(f, s, room - width(f, "…")), true); s = buf; }
  int x = (W - width(f, s)) / 2;
  if (glowing) { const char* p = s; int gx = x; while (uint32_t cp = nextCp(p)) if (auto* g = textGlyph(f, cp)) { glow(f, *g, gx, base, CORAL); gx += g->adv; } }
  text(f, s, x, base, c);
}
int Gfx::wrapped(const Font& f, const char* s, int base, int lineH, int maxLines, uint16_t c) {
  int line = 0;
  for (; line < maxLines && *s; line++, base += lineH) {
    int room = chord(base - f.size / 3, f.size), n = fitBytes(f, s, room);
    if (s[n] && line < maxLines - 1) { // break at a space if there is one
      int k = n; if (s[k] != ' ') while (k && s[k - 1] != ' ') k--;
      if (k) n = k;
    }
    if (!n) break;
    char buf[128]; copyCut(buf, sizeof buf, s, n, false);
    if (s[n] && line == maxLines - 1) centred(f, s, base, c); else centred(f, buf, base, c);
    s += n; while (*s == ' ') s++;
  }
  return line;
}
void Gfx::ring(int r, int thick, int deg, uint16_t on, uint16_t off) {
  int in = (r - thick) * (r - thick), out = r * r, sx = isin(deg), sy = -isin(deg + 90); // end of the arc
  for (int y = -r; y <= r; y++) for (int x = -r; x <= r; x++) {
    int d = x * x + y * y;
    if (d >= out) continue;
    if (d < in) { if (x < 0) x = -x - 1; continue; } // jump over the hole
    int cross = sx * y - sy * x;                 // <0: anticlockwise of the end, so inside the arc's half turn
    bool lit = deg >= 360 || (deg > 0 && (deg <= 180 ? x >= 0 && cross <= 0 : x >= 0 || cross <= 0));
    int px = x + W / 2, py = y + H / 2;
    if (px >= 0 && px < W && py >= 0 && py < H) fb[py * W + px] = lit ? on : off;
  }
}
// how much of a pixel lies inside radius r, 0..16, from its squared distance
static inline int inside(int d, int r) { int a = 8 + (r * r - d) * 8 / r; return a < 0 ? 0 : a > 16 ? 16 : a; }
void Gfx::disc(int cx, int cy, int r, uint16_t c, int a) {
  for (int y = -r - 1; y <= r + 1; y++) for (int x = -r - 1; x <= r + 1; x++) {
    int px = cx + x, py = cy + y, k = inside(x * x + y * y, r);
    if (k && px >= 0 && px < W && py >= 0 && py < H) blend(fb[py * W + px], c, k * a >> 4);
  }
}
void Gfx::arrow(int x, int y, int w, int h, uint16_t c) {
  const int dir = w < 0 ? -1 : 1; w *= dir;
  for (int j = -h; j <= h; j++) {
    int len = w * 16 * (h - (j < 0 ? -j : j)) / h + 8; // sixteenths of a pixel
    for (int i = 0; len > 0; i++, len -= 16) rect(x + (dir < 0 ? -1 - i : i), y + j, 1, 1, c, len > 16 ? 16 : len);
  }
}
void Gfx::record(int R, int label, int deg) {
  uint16_t shade[24]; for (int i = 0; i < 24; i++) shade[i] = rgb(17 + i * 6, 11 + i * 7 / 2, 10 + i * 3);
  const int c = isin(deg + 90), s = isin(deg);
  for (int y = -R; y <= R; y++) {
    const int half = isqrt(R * R - y * y);
    int k = R, inv = 65536 / R; // k: this pixel's whole radius, followed along the row so no root is needed
    int u = -half * c + y * s, v = half * s + y * c; // the pixel in the record's own, turned axes, x 256
    uint16_t* p = fb + (y + H / 2) * W + W / 2 - half;
    for (int x = -half; x <= half; x++, u += c, v -= s, p++) {
      const int d = x * x + y * y, was = k;
      while (k * k > d) k--;
      while ((k + 1) * (k + 1) <= d) k++;
      if (k != was && k) inv = 65536 / k;
      if (d > (label + 1) * (label + 1)) {
        int lit = (u < 0 ? -u : u) - 3 * (v < 0 ? -v : v), n = k % 3 ? 3 : 1; // grooves
        if (k == label + 24 || k == label + 49) n = 0;                          // gaps between songs
        if (lit > 0) n += (int((int64_t(lit) * inv) >> 16) * (u > 0 ? 13 : 7)) >> 8; // two streaks of light, one weaker
        *p = shade[n];
      } else { // the paper label: two tones and a dot, so the turning shows
        uint16_t t = CORAL; int e = v / 16 + 8; blend(t, rgb(112, 40, 34), e < 0 ? 0 : e > 16 ? 16 : e);
        if (k == label - 6) blend(t, BG, 5);
        const int du = u / 256, dv = v / 256 + label / 2; blend(t, rgb(255, 214, 200), inside(du * du + dv * dv, 5));
        blend(t, BG, inside(d, 4));
        *p = shade[0]; blend(*p, t, inside(d, label));
      }
    }
  }
}
void Gfx::art(const uint16_t* px, int size, int deg, int a) {
  const int r = size / 2, c = isin(deg + 90), s = isin(deg);
  for (int y = -r; y < r; y++) for (int x = -r; x < r; x++) {
    const int X = 2 * x + 1, Y = 2 * y + 1, k = inside((X * X + Y * Y) / 4, r); // pixel centres
    if (!k) continue;
    int u = (X * c + Y * s) / 2 + (size - 1) * 128, v = (Y * c - X * s) / 2 + (size - 1) * 128; // place in the picture, x 256
    const int top = (size - 1) * 256; u = u < 0 ? 0 : u > top ? top : u; v = v < 0 ? 0 : v > top ? top : v;
    const int i = u >> 8, j = v >> 8, i2 = i + (i < size - 1), j2 = j + (j < size - 1), fu = (u & 255) >> 4, fv = (v & 255) >> 4;
    uint16_t p = px[j * size + i], q = px[j2 * size + i];
    blend(p, px[j * size + i2], fu); blend(q, px[j2 * size + i2], fu); blend(p, q, fv);
    mix(x + W / 2, y + H / 2, p, k * a >> 4);
  }
  disc(W / 2, H / 2, 3, BG, a);
}
void Gfx::scanlines() { for (int y = 0; y < H; y += 3) for (uint16_t *p = fb + y * W, *e = p + W; p < e; p++) *p -= *p >> 2 & 0x39e7; }
