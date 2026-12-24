// Dot's faces and lines, the same ones the website uses (src/lib/kao.js). tools/bake_fonts.py reads this file.
#pragma once
#include <stdint.h>
enum Mood : uint8_t { IDLE, HAPPY, ALERT, SLEEPY, DIZZY, PETTED, WINK, HEARTS, COOL, MUSIC, WOW, SAD, CHARGE, MOODS };
struct FaceSet { const char* name; const char* sub; const char* faces[4]; };
static const FaceSet FACES[MOODS] = {
  {"idle", "", {"(・ω・)", "(・ᴗ・)", "(°ω°)", "(・ω・)"}},
  {"happy", "> yay!!", {"(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧", "٩(ˊᗜˋ)و", "(＾▽＾)", "\\(^o^)/"}},
  {"alert", "> hey, look!", {"(⊙_⊙)!", "(°ロ°)!!", "(ʘᗝʘ)", nullptr}},
  {"sleepy", "> brb, napping", {"(－_－) zzZ", "(-.-)Zzz", "(ᴗ˳ᴗ)…", nullptr}},
  {"dizzy", "> pls stop shaking me", {"(@_@;)", "(×_×)", "(⊙.☉)7", "~(˘▾˘~)"}},
  {"petted", "> more pls", {"(=^･ω･^=)", "(っ˘ω˘ς)", "(˶ᵔ ᵕ ᵔ˶)", "(ฅ˘ω˘ฅ)"}},
  {"wink", "> psst, hi", {"(・ω<)~*", "(^_-)", "(・ᴗ<)", nullptr}},
  {"hearts", "> aww, for me?", {"(♡ω♡)", "(´♡‿♡`)", "(♡ᴗ♡)", nullptr}},
  {"cool", "> heading out", {"(⌐■_■)", "(•_•)>⌐■-■", "(⌐■ᴗ■)", nullptr}},
  {"music", "> this song!!", {"♪(・ω・)♪", "~(˘▾˘~)♪", "♪(＾ᴗ＾)♪", nullptr}},
  {"wow", "> whoa!!", {"(ﾟoﾟ)!!", "Σ(°△°)", "(◉o◉)", nullptr}},
  {"sad", "> missed you", {"(╥_╥)", "(;ω;)", "(｡•́︿•̀｡)", nullptr}},
  {"charge", "> nom nom nom", {"(ᵔᴗᵔ)+", "(ᵔᴗᵔ)++", "(ᵔᴗᵔ)+++", nullptr}},
};
static const char LOOK_LEFT[] = "(・ω・  )", LOOK_RIGHT[] = "(  ・ω・)", LOOK_UP[] = "(˙ω˙)", LOOK_BLINK[] = "(－ω－)";
