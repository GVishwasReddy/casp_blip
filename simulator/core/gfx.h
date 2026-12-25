// Tiny 16-bit colour renderer for the round screen. No heap, no floats, no platform calls.
#pragma once
#include <stdint.h>
constexpr int W = 240, H = 240;
struct Glyph { uint16_t cp; uint32_t off; int8_t x, y; uint8_t w, h, adv; };
struct Font { const Glyph* g; uint16_t n; uint8_t size, pad; const uint8_t* data; }; // pad: glow margin, 0 = no glow
extern const Font face31, face27, face23, face19, text11, text14, text18, clock54, icons;

constexpr uint16_t rgb(int r, int g, int b) { return uint16_t((r & 0xf8) << 8 | (g & 0xfc) << 3 | b >> 3); }
constexpr uint16_t BG = rgb(11, 7, 6), PHOSPHOR = rgb(255, 138, 114), CORAL = rgb(255, 107, 87), DIM = rgb(121, 66, 55), FAINT = rgb(52, 29, 25);

uint32_t nextCp(const char*& s);                        // next UTF-8 character, 0 at the end; bad bytes are skipped
const Glyph* findGlyph(const Font& f, uint32_t cp);     // null if the font lacks it
const Glyph* textGlyph(const Font& f, uint32_t cp);     // '?' if the font lacks it, null for emoji and joiners
bool drawable(const Font& f, const char* s);            // is there any letter in it that the font has?
int chord(int y, int h, int r = 110);                   // width of the round screen's safe area for a line centred at y
int isin(int deg);                                      // sine x 256

struct Gfx {
  uint16_t* fb;
  void clear(uint16_t c = BG);
  void mix(int x, int y, uint16_t c, int a);                                          // one pixel, must be on the screen
  void rect(int x, int y, int w, int h, uint16_t c, int a = 16);
  void glyph(const Font& f, const Glyph& g, int x, int base, uint16_t c, int a = 16); // a: 0..16
  void glow(const Font& f, const Glyph& g, int x, int base, uint16_t c);
  int width(const Font& f, const char* s) const;
  int text(const Font& f, const char* s, int x, int base, uint16_t c, int a = 16);    // returns the end x
  void centred(const Font& f, const char* s, int base, uint16_t c, bool glowing = false); // cut with ... to fit the circle
  int wrapped(const Font& f, const char* s, int base, int lineH, int maxLines, uint16_t c); // returns lines drawn
  void ring(int r, int thick, int deg, uint16_t on, uint16_t off);                    // progress ring, clockwise from the top
  void disc(int x, int y, int r, uint16_t c, int a = 16);                             // smooth-edged
  void arrow(int x, int y, int w, int h, uint16_t c);                                 // triangle, flat side at x, h = half its height; w < 0 points left
  void record(int r, int label, int deg);                                             // vinyl in the middle of the screen, turned by deg
  void art(const uint16_t* px, int size, int deg, int a);                             // round picture in the middle of the screen, turned; a: 0..16
  void scanlines();
};
