// The power-on picture: the website's enter animation (the CLASP hook) redrawn for this screen, with the same timing.
#pragma once
#include "gfx.h"
constexpr int BOOT_MS = 3450;
void drawBoot(Gfx& g, int ms); // ms since power on
