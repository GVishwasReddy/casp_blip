#include "app.h"
#include "boot.h"
#include <string.h>

// vibration patterns: on, off, on ... in ms
static const uint16_t BUZZ_NOTE[] = {90, 70, 90}, BUZZ_FAV[] = {60, 50, 60, 50, 160}, BUZZ_LOST[] = {350, 150, 350, 150, 350}, BUZZ_TICK[] = {35}, BUZZ_FIND[] = {250, 250, 250, 250};
#define PLAY(p) buzz(p, int(sizeof p / sizeof *p))
static constexpr int NOTE_MS = 8000, NOTE_FACE_MS = 1500, HOLD_MS = 2000, DEBOUNCE_MS = 20, FIND_MS = 60000, LOW = 20, SPIN = 60; // SPIN: degrees a second, so one turn takes 6 s

static void copy(char* o, int cap, const char* s, int maxChars = 1000) { // whole UTF-8 characters only
  int n = 0;
  while (*s) {
    int k = 1; while ((uint8_t(s[k]) & 0xc0) == 0x80) k++;
    if (n + k >= cap || !maxChars--) break;
    memcpy(o + n, s, k); n += k; s += k;
  }
  o[n] = 0;
}
template <int N> static void copy(char (&o)[N], const char* s, int maxChars = 1000) { copy(o, N, s, maxChars); }
static int64_t num(const char* s) { bool neg = *s == '-'; if (neg) s++; int64_t v = 0; while (*s >= '0' && *s <= '9' && v < (int64_t(1) << 50)) v = v * 10 + *s++ - '0'; return neg ? -v : v; }
static char* put(char* o, int v, int pad = 0) { char t[12]; int n = 0; do t[n++] = char('0' + v % 10); while (v /= 10); while (n < pad) t[n++] = '0'; while (n) *o++ = t[--n]; *o = 0; return o; }
static char* put(char* o, const char* s) { while (*s) *o++ = *s++; *o = 0; return o; }
static bool is(const char* a, const char* b) { return !strcmp(a, b); }
static uint32_t hashOf(const char* s) { uint32_t h = 2166136261u; while (*s) h = (h ^ uint8_t(*s++)) * 16777619u; return h; } // FNV-1a, so ids of any length fit
static bool sameText(const char* a, const char* b) { for (;; a++, b++) { int x = *a | 32, y = *b | 32; if (!*a || !*b) return *a == *b; if (x != y) return false; } }
static int clampi(int64_t v, int lo, int hi) { return v < lo ? lo : v > hi ? hi : int(v); }

void App::begin(uint32_t now, void* ctx, Link::Write write) {
  now_ = drawn_ = lightAt_ = now;
  link_.begin(ctx, write, this, onMsg);
  link_.send("HELLO", DOT_VERSION, "1");
  wake(); booting_ = true; bootAt_ = now;
}
void App::endBoot() { booting_ = false; touch(); wokeAt_ = now_; if (noteUntil_) showNote(); } // a message that came meanwhile gets its full time

// ---------------------------------------------------------------- inputs
void App::accel(int x, int y, int z) { gesture(motion_.feed(x, y, z, now_)); }

void App::gesture(Motion::Event e) {
  if (e == Motion::NONE || booting_) return;
  const bool was = on_;
  if (!on_) {
    wake();
    if (playing_) view_ = SONG;
    if (notes_) showNote();
    else if (e == Motion::MOVED) react(HAPPY, 3000);
  }
  touch();
  if (e == Motion::SHAKE) { hideNote(); view_ = FACE; react(DIZZY, 3500); }
  else if (e == Motion::DOUBLE_TAP && was && !noteUntil_) {
    if (view_ == SONG && song_[0]) { link_.send("MCMD", "next"); PLAY(BUZZ_TICK); }
    else { view_ = FACE; react(PETTED, 4000); }
  }
}

void App::button(bool down) { if (down != raw_) { raw_ = down; rawAt_ = now_; } }

void App::press() {
  if (booting_) { endBoot(); if (!findUntil_) return; } // skip it
  if (findUntil_) { stopFind(); return; }
  if (noteUntil_) { dropNote(0); if (notes_) showNote(); else hideNote(); return; }
  if (view_ == SONG && song_[0]) { link_.send("MCMD", playing_ ? "pause" : "play"); return; }
  view_ = View((view_ + 1) % 3);
  reactUntil_ = 0;
}
void App::hold() {
  if (findUntil_) { stopFind(); return; }
  if (booting_) return;
  PLAY(BUZZ_TICK);
  if (noteUntil_) { notes_ = 0; hideNote(); return; }
  if (view_ == SONG && song_[0]) { link_.send("MCMD", "prev"); return; }
  dnd_ = !dnd_; view_ = FACE;
  if (dnd_) react(COOL, 3000, "> do not disturb"); else react(WINK, 3000, "> i'm back");
}

void App::battery(int percent, bool charging) {
  if (charging && !charging_ && pct_ >= 0) { wake(); view_ = FACE; hideNote(); react(CHARGE, 5000); }
  charging_ = charging;
  const int p = clampi(percent, 0, 100);
  if (pct_ < 0 || charging ? p != pct_ : p < pct_ || p > pct_ + 4) pct_ = p; // off the charger it only counts down
  if (pct_ != sentPct_ || charging_ != sentCharging_) sendBattery();
}
void App::sendBattery() {
  if (pct_ < 0) return;
  char p[8]; put(p, pct_);
  if (link_.send("BATT", p, charging_ ? "1" : "0")) { sentPct_ = pct_; sentCharging_ = charging_; }
}

// ---------------------------------------------------------------- messages from the phone link
void App::message(const Msg& m) {
  if (is(m.type, "HELLO")) sendBattery(); // the phone link (re)started
  else if (is(m.type, "TIME")) { unix_ = num(m.field(0)); if (unix_ < 86400 || unix_ > 7000000000) unix_ = 0; // nonsense, keep waiting
    tz_ = clampi(num(m.field(1)), -900, 900); unixAt_ = now_; }
  else if (is(m.type, "NOTIF")) addNote(m);
  else if (is(m.type, "NCLR")) {
    for (int i = 0; i < notes_; i++) if (note_[i].id == hashOf(m.field(0))) { dropNote(i); if (!i) hideNote(); break; }
  } else if (is(m.type, "MUSIC")) {
    char title[64], who[64]; copy(title, m.field(1)); copy(who, m.field(2)); // cut the same way as the ones we keep
    const bool start = is(m.field(0), "play") && (!playing_ || !is(song_, title));
    playing_ = is(m.field(0), "play");
    if (!is(song_, title) || !is(artist_, who)) artGot_ = 0; // that cover was for another song
    copy(song_, title); copy(artist_, who);
    posMs_ = clampi(num(m.field(3)), 0, 86400) * 1000; durMs_ = clampi(num(m.field(4)), 0, 86400) * 1000; posAt_ = now_;
    if (start && on_ && view_ == FACE && !reactUntil_) { touch(); react(MUSIC, 4000, song_); }
    if (!song_[0] && view_ == SONG) view_ = FACE;
  } else if (is(m.type, "ART")) addArt(clampi(num(m.field(0)), 0, 1 << 20), m.field(1));
  else if (is(m.type, "BLE")) {
    const bool now = is(m.field(0), "connected") || is(m.field(0), "bonded");
    if (now && !connected_ && wasConnected_) { if (on_) react(WINK, 3000, "> found you!"); }
    if (is(m.field(0), "lost") && connected_) { // left behind
      wake(); view_ = FACE; hideNote(); playing_ = false;
      react(SAD, 6000, "> wait for me!"); PLAY(BUZZ_LOST);
    }
    connected_ = now; wasConnected_ |= now;
  } else if (is(m.type, "CFG")) {
    const char *k = m.field(0), *v = m.field(1);
    if (is(k, "brightness")) bright_ = clampi(num(v), 5, 100);
    else if (is(k, "timeout")) timeout_ = clampi(num(v), 4, 120) * 1000;
    else if (is(k, "dnd")) dnd_ = is(v, "1");
    else if (is(k, "favourite")) copy(fav_, v);
  } else if (is(m.type, "FIND")) {
    if (is(m.field(0), "start")) { wake(); view_ = FACE; hideNote(); findUntil_ = (now_ + FIND_MS) | 1; react(WOW, FIND_MS, "> here i am!!"); }
    else if (findUntil_) stopFind();
  }
}

// The cover comes in pieces: ART|first byte|base64 of whole pixels, top left first, 16-bit colour low byte first. A last, empty
// piece says it is over. If something is missing we answer ART|first byte we need.
static int sextet(char c) { return c >= 'A' && c <= 'Z' ? c - 'A' : c >= 'a' && c <= 'z' ? c - 'a' + 26 : c >= '0' && c <= '9' ? c - '0' + 52 : c == '+' ? 62 : c == '/' ? 63 : -1; }
void App::addArt(int from, const char* s) {
  if (!from) artGot_ = 0;
  if (from != artGot_) { if (from > artGot_ && artAsk_ < 20) { artAsk_++; char b[12]; put(b, artGot_); link_.send("ART", b); } return; }
  for (const char* p = s; *p && *p != '='; p++) if (sextet(*p) < 0) return; // a damaged piece: the next one makes us ask for it again
  artAsk_ = 0;
  uint8_t* o = reinterpret_cast<uint8_t*>(art_);
  uint32_t v = 0; int bits = 0;
  for (; *s && *s != '='; s++) {
    v = v << 6 | uint32_t(sextet(*s)); bits += 6;
    if (bits >= 8) { bits -= 8; if (artGot_ < int(sizeof art_)) { o[artGot_++] = uint8_t(v >> bits); if (artGot_ == int(sizeof art_)) artAt_ = now_; } }
  }
}
void App::addNote(const Msg& m) {
  for (int i = 0; i < notes_; i++) if (note_[i].id == hashOf(m.field(0))) { dropNote(i); break; } // an update to one we have
  if (notes_ == NOTES) notes_--;
  memmove(note_ + 1, note_, sizeof(Note) * notes_);
  Note& n = note_[0]; notes_++;
  n.id = hashOf(m.field(0)); copy(n.app, m.field(1)); copy(n.title, m.field(2)); copy(n.body, m.field(3), 64);
  if (dnd_ || findUntil_) return; // kept for later, silently
  const bool fav = fav_[0] && sameText(n.title, fav_), missed = sameText(n.app, "Missed call");
  wake(); showNote();
  char line[64]; put(put(line, "> "), n.title);
  react(missed ? SAD : fav ? HEARTS : ALERT, NOTE_FACE_MS, line);
  if (fav) PLAY(BUZZ_FAV); else PLAY(BUZZ_NOTE);
}
void App::stopFind() { findUntil_ = reactUntil_ = 0; pat_ = nullptr; steps_ = 0; motor_ = false; }
void App::showNote() { touch(); noteAt_ = now_; noteUntil_ = (now_ + NOTE_MS) | 1; }
void App::dropNote(int i) { if (i >= notes_) return; memmove(note_ + i, note_ + i + 1, sizeof(Note) * (notes_ - i - 1)); notes_--; }

// ---------------------------------------------------------------- time passing
void App::wake() { touch(); if (!on_) { on_ = true; wokeAt_ = now_; view_ = FACE; reactUntil_ = 0; kao_.restart(); } }
void App::sleep() { on_ = false; hideNote(); reactUntil_ = 0; }
void App::react(Mood m, int ms, const char* sub) { react_ = m; reactUntil_ = (now_ + ms) | 1; copy(reactSub_, sub ? sub : ""); }
void App::buzz(const uint16_t* p, int n) { pat_ = p; steps_ = n; stepAt_ = now_; motor_ = true; }
static bool past(uint32_t now, uint32_t t) { return int32_t(now - t) >= 0; }

void App::tick(uint32_t now) {
  now_ = now;
  link_.tick(now);
  if (unix_ && now - unixAt_ >= 86400000u) { unix_ += 86400; unixAt_ += 86400000u; } // before the ms counter wraps

  // the button: a press acts on release, a hold acts at 2 s. The press that wakes the screen does nothing else.
  if (raw_ != down_ && now - rawAt_ >= uint32_t(DEBOUNCE_MS)) {
    down_ = raw_;
    if (down_) { downAt_ = now; held_ = false; wokeByPress_ = !on_; wake(); }
    else { if (!held_ && !wokeByPress_) press(); touch(); }
  }
  if (down_ && !held_ && !wokeByPress_ && now - downAt_ >= uint32_t(HOLD_MS)) { held_ = true; hold(); }
  if (down_) touch();

  if (booting_) { touch(); if (now - bootAt_ >= uint32_t(BOOT_MS)) endBoot(); }
  if (reactUntil_ && past(now, reactUntil_)) reactUntil_ = 0;
  if (noteUntil_ && past(now, noteUntil_)) hideNote();
  if (findUntil_) { touch(); if (past(now, findUntil_)) findUntil_ = 0; else if (!steps_) PLAY(BUZZ_FIND); }

  while (steps_ && now - stepAt_ >= *pat_) { stepAt_ += *pat_++; steps_--; motor_ = steps_ && !motor_; }

  if (on_ && now - active_ >= uint32_t(timeout_)) sleep();

  int goal = !on_ ? 0 : findUntil_ ? (now / 250 % 2 ? 100 : 15) : bright_; // the backlight fades
  if (now - lightAt_ >= 10) {
    const int step = findUntil_ ? 100 : int(now - lightAt_) / 5; lightAt_ = now;
    light_ = light_ < goal ? (light_ + step > goal ? goal : light_ + step) : (light_ - step < goal ? goal : light_ - step);
  }
}

// ---------------------------------------------------------------- picture
Mood App::calmMood(const char*& sub) {
  static char line[24];
  sub = nullptr;
  if (charging_) { put(put(put(line, "> "), pct_), pct_ >= 100 ? "%, all full" : "%"); sub = line; return CHARGE; }
  if (pct_ >= 0 && pct_ < LOW) { put(put(put(line, "> "), pct_), "% left"); sub = line; return SLEEPY; }
  if (now_ - active_ >= uint32_t(timeout_ - (timeout_ > 6000 ? 3000 : 1500))) return SLEEPY;
  if (playing_) return MUSIC;
  return IDLE;
}
int App::songMs() const { return clampi(posMs_ + (playing_ ? int64_t(now_ - posAt_) : 0), 0, durMs_ ? durMs_ : 86400000); }

bool App::render(uint16_t* fb) {
  const int dt = int(now_ - drawn_); drawn_ = now_;
  if (!on_ && !light_) return false;
  Gfx g{fb};
  g.clear();
  if (booting_) { drawBoot(g, int(now_ - bootAt_)); return true; }
  const char* sub = nullptr;
  Mood m = calmMood(sub);
  if (reactUntil_) { m = react_; sub = reactSub_[0] ? reactSub_ : nullptr; if (m == CHARGE) calmMood(sub); }
  const bool note = noteUntil_ && notes_ && now_ - noteAt_ >= uint32_t(reactUntil_ && (react_ == ALERT || react_ == HEARTS || react_ == SAD) ? NOTE_FACE_MS : 0);
  const bool glance = now_ - wokeAt_ < 700; // looks up at you as it wakes
  kao_.step(dt > 100 ? 100 : dt, m, motion_.tiltX() / 8, glance ? 100 : 0, sub);
  const int step = dt > 100 ? 100 : dt, full = playing_ ? SPIN * 1000 : 0; // the record speeds up and coasts to a stop like a real one
  speed_ += (full - speed_) * step / 500; if (speed_ < 1000 && !playing_) speed_ = 0;
  spin_ = (spin_ + speed_ * step / 1000) % 360000;
  if (note) drawNote(g);
  else if (view_ == CLOCK && !reactUntil_) drawClock(g);
  else if (view_ == SONG && !reactUntil_) drawSong(g);
  else drawFace(g);
  g.scanlines();
  if (!note && view_ == SONG && !reactUntil_ && song_[0] && artGot_ == int(sizeof art_)) { // after the scanlines, so its colours stay true
    const uint32_t t = now_ - artAt_; g.art(art_, ART, spin_ / 1000, t < 480 ? int(t / 30) : 16);
  }
  return true;
}

void App::drawFace(Gfx& g) {
  const bool fromNote = noteUntil_ && notes_ && reactUntil_; // say which app right away
  kao_.draw(g, H / 2, 0, true, !fromNote);
  if (fromNote) drawApp(g, note_[0].app);
  if (reactUntil_) return;
  if (dnd_) g.centred(text11, "do not disturb", 214, DIM);
  else if (notes_) { char s[16]; put(put(s, notes_), " new"); g.centred(text11, s, 214, DIM); }
}
static bool has(const char* s, const char* word) { // word is in lower case
  for (; *s; s++) { int i = 0; while (word[i] && (s[i] | 32) == word[i]) i++; if (!word[i]) return true; }
  return false;
}
void App::drawApp(Gfx& g, const char* app) { // icon and name, side by side at the top
  static const struct { const char* word; char icon; } KNOWN[] = {{"whatsapp", 'W'}, {"mail", 'E'}, {"outlook", 'E'}, {"calendar", 'D'}, {"call", 'P'}, {"phone", 'P'}, {"messag", 'M'}, {"sms", 'M'}};
  char icon = 'A'; for (auto& k : KNOWN) if (has(app, k.word)) { icon = k.icon; break; }
  char name[32]; copy(name, *app ? app : "App");
  const int base = 47, room = chord(42, 24) - 30;
  const Font& f = g.width(text14, name) <= room ? text14 : text11;
  if (g.width(f, name) > room) for (int n = int(strlen(name)); n > 0;) { while (--n > 0 && (uint8_t(name[n]) & 0xc0) == 0x80) {} strcpy(name + n, "…"); if (g.width(f, name) <= room) break; }
  const int x = (W - 30 - g.width(f, name)) / 2;
  g.glyph(icons, *findGlyph(icons, uint32_t(icon)), x, 54, PHOSPHOR);
  if (icon == 'A') { // no icon of its own: its first letter
    const char* p = app; uint32_t cp = nextCp(p); if (cp >= 'a' && cp <= 'z') cp -= 32;
    const Glyph* q = findGlyph(text14, cp ? cp : 'A'); if (!q || !q->w) q = findGlyph(text14, '?');
    g.glyph(text14, *q, x + 12 - q->x - q->w / 2, 47, BG);
  }
  g.text(f, name, x + 30, base, PHOSPHOR);
}
void App::drawNote(Gfx& g) {
  const Note& n = note_[0];
  drawApp(g, n.app);
  if (notes_ > 1) { char c[12]; put(put(c, "1/"), notes_); g.centred(text11, c, 216, DIM); }
  kao_.draw(g, 72, 3, false, false);
  g.centred(text18, n.title, 112, PHOSPHOR);
  g.wrapped(text14, n.body, 137, 18, 4, rgb(214, 170, 158));
}
void App::drawClock(Gfx& g) {
  if (!unix_) { g.centred(clock54, "--:--", 124, FAINT); g.centred(text11, connected_ ? "> asking your phone" : "> waiting for phone", 160, DIM); return; }
  const int64_t t = unix_ + tz_ * 60 + (now_ - unixAt_) / 1000;
  const int day = int(t / 86400), s = int(t % 86400);
  char b[24]; char* e = put(b, s / 3600, 2); e = put(e, ":"); put(e, s / 60 % 60, 2);
  g.centred(clock54, b, 124, PHOSPHOR, true);
  // civil date from days since 1970 (Howard Hinnant's method)
  const int z = day + 719468, era = z / 146097, doe = z - era * 146097, yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
  const int doy = doe - (365 * yoe + yoe / 4 - yoe / 100), mp = (5 * doy + 2) / 153, d = doy - (153 * mp + 2) / 5 + 1, mo = mp < 10 ? mp + 2 : mp - 10;
  static const char DAYS[] = "Thu\0Fri\0Sat\0Sun\0Mon\0Tue\0Wed", MONTHS[] = "Jan\0Feb\0Mar\0Apr\0May\0Jun\0Jul\0Aug\0Sep\0Oct\0Nov\0Dec";
  e = put(b, DAYS + day % 7 * 4); e = put(e, " "); e = put(e, d); e = put(e, " "); put(e, MONTHS + mo * 4);
  g.centred(text14, b, 154, PHOSPHOR);
  kao_.draw(g, 178, 3, false, false);
  if (pct_ >= 0) { e = put(b, pct_); put(e, connected_ ? "%" : "%  no phone"); g.centred(text11, b, 210, DIM); }
}
void App::drawSong(Gfx& g) {
  if (!song_[0]) { kao_.draw(g, 108, 0, false); g.centred(text14, "nothing playing", 160, DIM); return; }
  g.record(118, ART / 2, spin_ / 1000);
  if (durMs_) g.ring(118, 4, int(int64_t(songMs()) * 360 / durMs_), CORAL, FAINT);
  g.centred(text11, artist_, 42, rgb(214, 170, 158));
  g.centred(g.width(text18, song_) > chord(58, 18) ? text14 : text18, song_, 64, rgb(255, 196, 180));
  // what the button and a double tap do here: hold = back, press = play or pause, double tap = next
  const int y = 193, x = W / 2;
  g.disc(x - 46, y, 16, BG, 13); g.disc(x + 46, y, 16, BG, 13);
  g.arrow(x - 40, y, -10, 7, PHOSPHOR); g.rect(x - 53, y - 7, 3, 15, PHOSPHOR);
  g.arrow(x + 40, y, 10, 7, PHOSPHOR); g.rect(x + 50, y - 7, 3, 15, PHOSPHOR);
  g.disc(x, y, 22, BG, 13); g.disc(x, y, 19, PHOSPHOR);
  if (playing_) { g.rect(x - 7, y - 8, 5, 17, BG); g.rect(x + 2, y - 8, 5, 17, BG); } else g.arrow(x - 5, y, 14, 9, BG);
}
