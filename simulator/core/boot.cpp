#include "boot.h"
// Timeline from the site: draw 200-1500, snap shut 1500, eyes open 1600, look 2050, blink 2800, grow and fade 3000-3450.
// Shapes are in the site's 64x64 drawing, in hundredths of a unit. Easing tables come from tools/ease.py.
static const int16_t EASE[33] = {0, 35, 68, 97, 123, 146, 166, 182, 196, 207, 217, 224, 231, 236, 240, 243, 246, 248, 250, 252, 253, 254, 254, 255, 255, 255, 256, 256, 256, 256, 256, 256, 256};
static const int16_t POP[33] = {0, 36, 70, 100, 128, 153, 175, 195, 212, 226, 237, 247, 254, 260, 264, 267, 268, 269, 270, 269, 268, 267, 266, 264, 263, 262, 260, 259, 258, 257, 257, 256, 256};
static const int16_t SNAP[33] = {0, 39, 74, 107, 136, 163, 186, 206, 223, 237, 248, 258, 265, 270, 273, 275, 276, 276, 276, 275, 273, 271, 269, 267, 265, 263, 261, 260, 259, 257, 257, 256, 256};
static const int16_t INOUT[33] = {0, 0, 2, 4, 8, 13, 18, 25, 33, 42, 52, 63, 75, 88, 101, 114, 128, 142, 155, 168, 181, 193, 204, 214, 223, 231, 238, 243, 248, 252, 254, 256, 256};
static constexpr int SIZE = 132; // pixels the 64 units cover
static constexpr uint16_t INK = rgb(243, 243, 243);

static int at(const int16_t* e, int t, int len) { // eased 0..256
  if (t <= 0) return 0;
  if (t >= len) return 256;
  const int p = t * 32 * 256 / len, i = p >> 8;
  return e[i] + (e[i + 1] - e[i]) * (p & 255) / 256;
}
static int mix(int a, int b, int k) { return a + (b - a) * k / 256; }
// CSS keyframes: each stretch between two stops is eased on its own
struct Stop { int pct, v; };
static int keys(const Stop* s, const int16_t* e, int t, int len) {
  if (t <= 0) return s->v;
  for (; s->pct < 100; s++) { const int a = s->pct * len / 100, b = s[1].pct * len / 100; if (t < b) return mix(s->v, s[1].v, at(e, t - a, b - a)); }
  return s->v;
}
static int clamp16(int v) { return v < 0 ? 0 : v > 16 ? 16 : v; }
static int cover(int d, int r) { const int o = (r + 24) * (r + 24); return r <= 0 || d >= o ? 0 : clamp16(8 + (r * r - d) / (2 * r)); } // distances in sixteenths of a pixel

void drawBoot(Gfx& g, int ms) {
  const int fade = ms < 3000 ? at(EASE, ms, 350) : 256 - (ms - 3000) * 256 / 450; // opacity, 0..256
  if (fade <= 0) return;
  const int size = ms < 3000 ? mix(236, 256, at(EASE, ms, 350)) : 256 + (ms - 3000) * 38 / 450; // .92 -> 1, then 1 -> 1.15
  const int K = SIZE * 16 * 4096 / 6400 * size / 256;
  const auto q = [K](int hundredths) { return hundredths * K / 4096; };

  // the hook, drawn from its top end anticlockwise round to the bottom end
  const int k = ms <= 200 ? 0 : ms >= 1500 ? 1024 : (ms - 200) * 1024 / 1300, back = 1024 - k;
  const int drawn = k < 512 ? int(int64_t(4) * k * k * k >> 20) : 1024 - int(int64_t(4) * back * back * back >> 20); // the site's ease in and out
  const int from = 40, to = from + 280 * drawn / 1024;
  const int sx = isin(from + 90), sy = isin(from), ex = isin(to + 90), ey = isin(to);
  static const Stop SX[] = {{0, 256}, {35, 274}, {70, 251}, {100, 256}}, SY[] = {{0, 256}, {35, 241}, {70, 264}, {100, 256}};
  const int snapX = keys(SX, SNAP, ms - 1500, 420), snapY = keys(SY, SNAP, ms - 1500, 420);
  const int cx = q(3230 - 3200), mx = q(2965 - 3200), R = q(2250), Ro = q(2250 + 650), Ri = q(2250 - 650);
  const int capR = q(ms <= 200 ? 550 : 650), ax = cx + R * sx / 256, ay = R * sy / 256, bx = cx + R * ex / 256, by = R * ey / 256;

  // the ring that spreads from the clasp as it shuts
  const int rk = at(EASE, ms - 1500, 550), ringS = mix(102, 922, rk), ringA = ms < 1500 ? 0 : mix(230, 0, rk) * fade / 256;
  const int ringO = q(525) * ringS / 256, ringI = q(275) * ringS / 256, ringX = q(4950 - 3200);

  // the eyes: shut, pop open, look left and right, blink
  static const Stop EX[] = {{0, 256}, {55, 287}, {80, 246}, {100, 256}}, EY[] = {{0, 20}, {55, 302}, {80, 248}, {100, 256}};
  static const Stop LOOK[] = {{0, 0}, {25, -300}, {75, 300}, {100, 0}}, BLINK[] = {{0, 256}, {45, 20}, {100, 256}};
  const int hw = q(375) * keys(EX, POP, ms - 1600, 420) / 256, hh = q(750) * keys(EY, POP, ms - 1600, 420) / 256 * keys(BLINK, INOUT, ms - 2800, 240) / 256;
  const int look = q(keys(LOOK, INOUT, ms - 2050, 700)), er = hw < hh ? hw : hh, eye[2] = {q(2900 - 3200) + look, q(4200 - 3200) + look};

  for (int py = 24; py < H - 24; py++) for (int px = 24; px < W - 8; px++) {
    const int x = (px * 2 + 1 - W) * 8, y = -(py * 2 + 1 - H) * 8; // sixteenths of a pixel from the middle, y up
    int a = 0;
    const int hx = mx + (x - mx) * 256 / snapX - cx, hy = y * 256 / snapY, d = hx * hx + hy * hy;
    if (ms > 200 && d < (Ro + 24) * (Ro + 24) && d > (Ri - 24) * (Ri - 24)) {
      const int past = sx * hy - sy * hx, over = ex * hy - ey * hx;
      if (to - from <= 180 ? past >= 0 && over <= 0 : past >= 0 || over <= 0) { a = cover(d, Ro); const int in = 16 - cover(d, Ri); if (in < a) a = in; }
    }
    const int gx = hx + cx;
    int c = cover((gx - ax) * (gx - ax) + (hy - ay) * (hy - ay), capR); if (c > a) a = c;
    if (ms > 200) { c = cover((gx - bx) * (gx - bx) + (hy - by) * (hy - by), capR); if (c > a) a = c; }
    if ((y < 0 ? -y : y) < hh + 24) for (int e : eye) { // rounded bars
      int ix = (x < e ? e - x : x - e) - (hw - er), iy = (y < 0 ? -y : y) - (hh - er);
      if (ix < 0) ix = 0;
      if (iy < 0) iy = 0;
      c = cover(ix * ix + iy * iy, er); if (c > a) a = c;
    }
    if (a) g.mix(px, py, INK, a * fade / 256);
    if (ringA) { const int r = (x - ringX) * (x - ringX) + y * y; c = cover(r, ringO); if (c) { const int in = 16 - cover(r, ringI); g.mix(px, py, INK, (in < c ? in : c) * ringA / 256); } }
  }
}
