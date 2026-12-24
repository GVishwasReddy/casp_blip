// Dot's face: kaomoji typed one character at a time, like a tiny terminal.
#pragma once
#include "faces.h"
#include "gfx.h"
class Kao {
 public:
  // look: -100..100 across and up; sub: the second line, or null for the mood's own
  void step(int dtMs, Mood mood, int lookX = 0, int lookY = 0, const char* sub = nullptr);
  // mid: height of the face's centre; biggest: 0 = full size, up to 3 = smallest
  void draw(Gfx& g, int mid = H / 2, int biggest = 0, bool showSub = true, bool prompt = true);
  void restart() { vi_ = vt_ = 0; }
  Mood mood() const { return mood_; }
 private:
  static constexpr int N = 40;
  struct Line { uint16_t c[N]; int n = 0; void set(const char* s); bool startsWith(const Line& o) const; };
  uint32_t rnd() { seed_ ^= seed_ << 13; seed_ ^= seed_ >> 17; return seed_ ^= seed_ << 5; }
  Line text_, sub_, goal_, subGoal_; // goal: the full line being typed; the size is picked from it so it never jumps
  Mood mood_ = MOODS;
  int vi_ = 0, vt_ = 0, tick_ = 0, blink_ = 2000, look_ = 0;
  uint32_t t_ = 0, seed_ = 0x5eed1e55;
};
