// Turns raw motion samples (thousandths of g, about 100 a second) into gestures.
#pragma once
#include <stdint.h>
class Motion {
 public:
  enum Event : uint8_t { NONE, MOVED, SHAKE, DOUBLE_TAP };
  Event feed(int x, int y, int z, uint32_t now);
  int tiltX() const { return gx_ / 16; } // which way is down, thousandths of g
  bool faceDown() const { return gz_ / 16 > 850; }
 private:
  int gx_ = 0, gy_ = -16000, gz_ = 0, moving_ = 0, sign_ = 0, axis_ = 0, turns_ = 0;
  uint32_t firstTurn_ = 0, lastTurn_ = 0, quietUntil_ = 0, spikeAt_ = 0, tapAt_ = 0, lastMoved_ = 0;
  bool begun_ = false, spike_ = false, tapped_ = false;
};
