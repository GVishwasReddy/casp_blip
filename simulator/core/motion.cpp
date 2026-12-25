#include "motion.h"
#include <stdlib.h>
static constexpr int SHAKE_MG = 900, SHAKE_TURNS = 5, TAP_MG = 700, MOVE_MG = 140;

Motion::Event Motion::feed(int x, int y, int z, uint32_t now) {
  if (!begun_) { begun_ = true; gx_ = x * 16; gy_ = y * 16; gz_ = z * 16; quietUntil_ = now; }
  const int d[3] = {x - gx_ / 16, y - gy_ / 16, z - gz_ / 16}; // what is left without gravity
  gx_ += d[0]; gy_ += d[1]; gz_ += d[2]; // follows slowly, 1/16 a sample
  int big = 0; for (int i = 1; i < 3; i++) if (abs(d[i]) > abs(d[big])) big = i;
  const int mag = abs(d[big]);
  Event out = NONE;

  // shake: strong swings that keep changing direction
  if (mag > SHAKE_MG) {
    const int s = d[big] > 0 ? 1 : -1;
    if (!turns_ || now - lastTurn_ > 350) { turns_ = 1; firstTurn_ = lastTurn_ = now; axis_ = big; sign_ = s; }
    else if (big == axis_ && s != sign_) { sign_ = s; turns_++; lastTurn_ = now; }
  }
  const bool ready = int32_t(now - quietUntil_) >= 0;
  if (turns_ >= SHAKE_TURNS && now - firstTurn_ < 1500 && now - lastTurn_ < 350 && ready) { // still going, not one from before the quiet time
    turns_ = 0; tapped_ = false; quietUntil_ = now + 1500;
    return SHAKE;
  }

  // double tap: two short knocks with stillness around them
  if (mag > TAP_MG) { if (!spike_) { spike_ = true; spikeAt_ = now; } }
  else if (spike_ && mag < TAP_MG / 2) {
    spike_ = false;
    const bool isShort = now - spikeAt_ <= 60;
    const uint32_t gap = spikeAt_ - tapAt_;
    if (!isShort) tapped_ = false;
    else if (tapped_ && gap >= 90 && gap <= 450 && turns_ < 3 && ready) { tapped_ = false; quietUntil_ = now + 400; return DOUBLE_TAP; }
    else { tapped_ = true; tapAt_ = spikeAt_; }
  }

  moving_ = mag > MOVE_MG ? moving_ + 1 : 0;
  if (moving_ >= 3 && now - lastMoved_ > 250) { lastMoved_ = now; out = MOVED; }
  return out;
}
