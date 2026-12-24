#include "kao.h"

static const Font* const SIZES[] = {&face31, &face27, &face23, &face19};
static constexpr int TYPE_MS = 45, HOLD_MS = 2600, BLINK_MS = 90;

void Kao::Line::set(const char* s) { n = 0; while (uint32_t cp = nextCp(s)) if (n < N && cp <= 0xffff) c[n++] = uint16_t(cp); }
bool Kao::Line::startsWith(const Line& o) const { if (o.n > n) return false; for (int i = 0; i < o.n; i++) if (c[i] != o.c[i]) return false; return true; }

void Kao::step(int dt, Mood mood, int lookX, int lookY, const char* sub) {
  t_ += dt;
  const bool changed = mood != mood_;
  if (changed) { mood_ = mood; restart(); }
  if ((vt_ += dt) > HOLD_MS) { vt_ = 0; vi_++; }
  int count = 4; while (!FACES[mood].faces[count - 1]) count--;
  const char* face = FACES[mood].faces[vi_ % count];
  bool instant = false;
  if (mood == IDLE) { // glances and blinks do not get typed
    const int was = look_;
    if ((blink_ -= dt) <= -BLINK_MS) blink_ = 2400 + int(rnd() % 3000);
    look_ = blink_ <= 0 ? 4 : lookX < -35 ? 1 : lookX > 35 ? 2 : lookY > 45 ? 3 : 0;
    if (look_) { const char* const L[] = {LOOK_LEFT, LOOK_RIGHT, LOOK_UP, LOOK_BLINK}; face = L[look_ - 1]; }
    instant = !changed && (look_ || was);
  } else look_ = 0;
  Line want, wantSub;
  want.set(face); wantSub.set(sub ? sub : FACES[mood].sub);
  if (instant) text_ = want;
  for (tick_ += dt; tick_ >= TYPE_MS; tick_ -= TYPE_MS) {
    if (!want.startsWith(text_)) text_.n--; else if (text_.n < want.n) { text_.c[text_.n] = want.c[text_.n]; text_.n++; }
    if (!wantSub.startsWith(sub_)) sub_.n--; else if (sub_.n < wantSub.n && text_.n == want.n) { sub_.c[sub_.n] = wantSub.c[sub_.n]; sub_.n++; }
  }
  if (want.startsWith(text_)) goal_ = want;
  if (wantSub.startsWith(sub_)) subGoal_ = wantSub;
}

template <class L> static int widthOf(const Font& f, const L& l) { int w = 0; for (int i = 0; i < l.n; i++) if (auto* g = findGlyph(f, l.c[i])) w += g->adv; return w; }

void Kao::draw(Gfx& g, int mid, int biggest, bool showSub, bool prompt) {
  if (mood_ == MOODS) return;
  showSub = showSub && subGoal_.n;
  if (prompt) g.centred(text11, "dot@clasp:~$", 44, DIM);
  if (showSub && sub_.n) mid -= 9;
  const Font* f = SIZES[3];
  for (int i = 3; i >= biggest; i--) if (widthOf(*SIZES[i], goal_) + (showSub ? 8 : 40) <= chord(mid, SIZES[i]->size)) f = SIZES[i];
  const int base = mid + f->size * 36 / 100, w = widthOf(*f, text_), x0 = (W - w) / 2 + (look_ == 1 ? -5 : look_ == 2 ? 5 : 0);
  const int hop = mood_ == HAPPY || mood_ == MUSIC ? isin(int(t_ * 458 / 1000 % 360)) * 2 / 256 : 0;
  // glow first, then the red and blue fringe, then the phosphor
  for (int pass = 0; pass < 4; pass++) {
    int x = x0;
    for (int i = 0; i < text_.n; i++) {
      const Glyph* q = findGlyph(*f, text_.c[i]);
      if (!q) continue;
      const int y = base + hop + (mood_ == DIZZY ? isin(int(t_ * 573 / 1000 % 360) + i * 57) * 4 / 256 : 0);
      if (pass == 0) g.glow(*f, *q, x, y, CORAL);
      else if (pass == 1) g.glyph(*f, *q, x - 1, y, rgb(63, 208, 255), 7);
      else if (pass == 2) g.glyph(*f, *q, x + 1, y, rgb(255, 59, 107), 7);
      else g.glyph(*f, *q, x, y, PHOSPHOR);
      x += q->adv;
    }
  }
  const bool cursor = t_ / 500 % 2 == 0;
  if (!(showSub && sub_.n)) { if (cursor) g.rect(x0 + w + 4, mid - f->size * 43 / 100, f->size * 2 / 5, f->size * 87 / 100, PHOSPHOR); }
  else {
    const Font& s = widthOf(text14, subGoal_) + 14 <= chord(mid + 36, 14) ? text14 : text11;
    int x = (W - widthOf(s, sub_)) / 2;
    for (int i = 0; i < sub_.n; i++) if (auto* q = findGlyph(s, sub_.c[i])) { g.glyph(s, *q, x, mid + 40, PHOSPHOR); x += q->adv; }
    if (cursor) g.rect(x + 3, mid + 29, 7, 13, PHOSPHOR);
  }
  if (mood_ == PETTED || mood_ == HEARTS) if (auto* q = findGlyph(text18, 0x2661)) for (int i = 0; i < 4; i++) {
    const int p = int((t_ * 6 / 10 + i * 250) % 1000); // hearts float up and fade
    g.glyph(text18, *q, 61 + i * 33, H - 30 - p * 27 / 1000, PHOSPHOR, isin(p * 180 / 1000) * 16 / 256);
  }
}
