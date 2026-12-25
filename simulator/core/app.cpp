#include "app.h"
#include "boot.h"
#include "lines.h"
#include <string.h>

// vibration patterns: on, off, on ... in ms
static const uint16_t BUZZ_NOTE[] = {90, 70, 90}, BUZZ_FAV[] = {60, 50, 60, 50, 160}, BUZZ_LOST[] = {350, 150, 350, 150, 350}, BUZZ_TICK[] = {35}, BUZZ_FIND[] = {250, 250, 250, 250}, BUZZ_HUM[] = {220}, BUZZ_DONE[] = {120, 90, 120, 90, 400}, BUZZ_MEET[] = {40, 60, 40, 60, 40};
#define PLAY(p) buzz(p, int(sizeof p / sizeof *p))
static constexpr int NOTE_MS = 8000, NOTE_FACE_MS = 1500, HOLD_MS = 2000, DEBOUNCE_MS = 20, FIND_MS = 60000, LOW = 20, RING_MS = 30000, FACE_DOWN_MS = 1500, PICKED_UP_MS = 400, MEET_AGAIN_MS = 20000, ARM_MS = 5000, PETS_A_DAY = 5, MEETS_A_DAY = 5, SPIN = 60; // SPIN: degrees a second, so one turn takes 6 s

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
void App::remember(const Memory& m) {
  if (m.magic == Memory::MAGIC && m.day >= 0 && m.day < 100000 && m.points <= 60000 && m.best <= 60000 && m.streak <= 60000 && m.focusMin <= 1440) mem_ = m;
}
void App::endBoot() { booting_ = false; touch(); wokeAt_ = now_; if (noteUntil_) showNote(); } // a message that came meanwhile gets its full time

// ---------------------------------------------------------------- inputs
void App::accel(int x, int y, int z) { gesture(motion_.feed(x, y, z, now_)); }

void App::gesture(Motion::Event e) {
  if (e != Motion::NONE) { movedAt_ = now_; seed_ ^= now_ * 2654435761u; if (!seed_) seed_ = 1; }
  if (e == Motion::NONE || booting_ || focusing_) return;
  const bool was = on_;
  if (!on_) {
    wake();
    if (faceDown_ && now_ - turnedAt_ < 1000) armed_ = true; // you turned it over just now, and that woke it
    if (playing_) view_ = SONG;
    if (notes_) { if (e == Motion::MOVED && daily()) noteAfter_ = true; else showNote(); } // good morning first, then what is waiting
    else if (e == Motion::MOVED) greet();
  }
  touch();
  if (view_ == GAME && !noteUntil_) return; // you are busy tilting
  if (e == Motion::SHAKE && was && view_ == TOYS && !noteUntil_) { ask(); return; }
  if (e == Motion::SHAKE) { hideNote(); view_ = FACE; react(DIZZY, 3500); }
  else if (e == Motion::DOUBLE_TAP && was && !noteUntil_) {
    if (view_ == SONG && song_[0]) { link_.send("MCMD", "next"); PLAY(BUZZ_TICK); }
    else if (view_ == TOYS) startGame();
    else { view_ = FACE; if (!daily(PETTED)) react(PETTED, 4000); if (mem_.pets < PETS_A_DAY) { mem_.pets++; bond(1); } }
  }
}

void App::button(bool down) { if (down != raw_) { raw_ = down; rawAt_ = now_; } }

void App::press() {
  if (booting_) { endBoot(); if (!findUntil_) return; } // skip it
  if (findUntil_) { stopFind(); return; }
  if (ringUntil_) { ring(false); return; }
  if (noteUntil_) { dropNote(0); if (notes_) showNote(); else hideNote(); return; }
  if (noteAfter_) { reactUntil_ = 0; return; } // on to the messages
  if (view_ == SONG && reactUntil_ && react_ == MUSIC) { reactUntil_ = 0; return; } // skip the dance
  if (view_ == SONG && song_[0]) { link_.send("MCMD", playing_ ? "pause" : "play"); return; }
  if (view_ == GAME && score_) { endGame(); return; } // stopping early still counts
  view_ = view_ == GAME ? TOYS : View((view_ + 1) % 4);
  reactUntil_ = askAt_ = 0;
}
void App::hold() {
  if (findUntil_) { stopFind(); return; }
  if (booting_) return;
  if (ringUntil_) { ring(false); return; }
  PLAY(BUZZ_TICK);
  if (noteUntil_) { notes_ = 0; hideNote(); return; }
  if (view_ == SONG && song_[0]) { link_.send("MCMD", "prev"); return; }
  if (view_ == CLOCK) { ring(true); return; }
  dnd_ = !dnd_; view_ = FACE; askAt_ = 0;
  if (dnd_) react(COOL, 3000, "> do not disturb"); else react(WINK, 3000, "> i'm back");
}

void App::battery(int percent, bool charging) {
  if (charging && !charging_ && pct_ >= 0) { armed_ = false; wake(); view_ = FACE; hideNote(); react(CHARGE, 5000); }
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
    if (start && on_ && view_ == FACE) { touch(); view_ = SONG; if (!reactUntil_) react(MUSIC, 2500, song_); } // a short dance, then the record
    if (!song_[0] && view_ == SONG) view_ = FACE;
  } else if (is(m.type, "ART")) addArt(clampi(num(m.field(0)), 0, 1 << 20), m.field(1));
  else if (is(m.type, "BLE")) {
    const bool now = is(m.field(0), "connected") || is(m.field(0), "bonded");
    if (now && !connected_ && wasConnected_) { if (on_) react(WINK, 3000, "> found you!"); }
    if (!now && ringUntil_) ringUntil_ = reactUntil_ = 0; // it cannot hear us any more
    if (is(m.field(0), "lost") && connected_) { // left behind
      armed_ = false; wake(); view_ = FACE; hideNote(); playing_ = false;
      react(SAD, 6000, "> wait for me!"); PLAY(BUZZ_LOST);
    }
    connected_ = now; wasConnected_ |= now;
  } else if (is(m.type, "CFG")) {
    const char *k = m.field(0), *v = m.field(1);
    if (is(k, "brightness")) bright_ = clampi(num(v), 5, 100);
    else if (is(k, "timeout")) timeout_ = clampi(num(v), 4, 120) * 1000;
    else if (is(k, "dnd")) dnd_ = is(v, "1");
    else if (is(k, "favourite")) copy(fav_, v);
    else if (is(k, "focus")) focusLen_ = clampi(num(v), 0, 180); // minutes, 0 = off
  } else if (is(m.type, "PEER")) meet(m);
  else if (is(m.type, "RING")) { if (ringUntil_ && is(m.field(0), "stop")) { ringUntil_ = 0; react(HAPPY, 3000, "> there it is!"); } } // you picked the phone up
  else if (is(m.type, "FIND")) {
    if (is(m.field(0), "start")) { if (ringUntil_) ring(false); armed_ = false; wake(); view_ = FACE; hideNote(); findUntil_ = (now_ + FIND_MS) | 1; react(WOW, FIND_MS, "> here i am!!"); }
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
  const bool fav = fav_[0] && sameText(n.title, fav_);
  if (focusing_) { if (fav) PLAY(BUZZ_FAV); return; } // only your favourite person gets through, and only as a buzz
  const bool missed = sameText(n.app, "Missed call");
  wake(); showNote();
  char line[64]; put(put(line, "> "), n.title);
  react(missed ? SAD : fav ? HEARTS : ALERT, NOTE_FACE_MS, line);
  if (fav) PLAY(BUZZ_FAV); else PLAY(BUZZ_NOTE);
}
void App::stopFind() { findUntil_ = reactUntil_ = 0; pat_ = nullptr; steps_ = 0; motor_ = false; }
void App::showNote() { touch(); noteAfter_ = false; noteAt_ = now_; noteUntil_ = (now_ + NOTE_MS) | 1; }
void App::dropNote(int i) { if (i >= notes_) return; memmove(note_ + i, note_ + i + 1, sizeof(Note) * (notes_ - i - 1)); notes_--; }

// ---------------------------------------------------------------- focus: put it face down and it keeps quiet
void App::focus(bool down) {
  if (down != faceDown_) { faceDown_ = down; turnedAt_ = now_; armed_ = down && on_; }
  const uint32_t since = now_ - turnedAt_;
  if (!focusing_) { // only when you have just put it down, and it lies still: not in a bag, and not when a message wakes it later
    if (since > uint32_t(ARM_MS)) armed_ = false;
    if (armed_ && down && on_ && focusLen_ && !booting_ && !findUntil_ && !ringUntil_ && since >= uint32_t(FACE_DOWN_MS) && now_ - movedAt_ >= 1000) {
      focusing_ = true; focusDone_ = false; armed_ = false; focusAt_ = turnedAt_; focusMs_ = uint32_t(focusLen_) * 60000u; view_ = FACE; askAt_ = 0; sleep(); PLAY(BUZZ_HUM);
    }
    return;
  }
  if (!focusDone_ && now_ - focusAt_ >= focusMs_) { focusDone_ = true; PLAY(BUZZ_DONE); }
  if (!down && since >= uint32_t(PICKED_UP_MS)) endFocus();
}
void App::endFocus() {
  const uint32_t ms = turnedAt_ - focusAt_; const int min = int((ms < focusMs_ ? ms : focusMs_) / 60000); // left lying there all night is not focus
  focusing_ = false; on_ = false; wake(); const bool first = newDay(); noteAfter_ = notes_ && !dnd_;
  if (min) { mem_.focusMin = uint16_t(clampi(mem_.focusMin + min, 0, 1440)); memNew_ = true; }
  char s[40]; put(put(put(s, "> "), min), " min focused!");
  react(focusDone_ ? HAPPY : min ? WINK : IDLE, 3500, min ? s : "> back so soon?");
  bond((focusDone_ ? 5 : 0) + (first ? 3 : 0));
}

// ---------------------------------------------------------------- friends
int App::level() const { int l = 0; while (l + 1 < LEVELS && mem_.points >= LEVEL[l + 1].points) l++; return l; }
void App::bond(int points) {
  if (!points) return;
  const int was = level(); mem_.points = uint16_t(clampi(mem_.points + points, 0, 60000)); memNew_ = true;
  if (level() > was && on_) { char s[40]; put(put(put(s, "> we're "), LEVEL[level()].name), "!"); view_ = FACE; react(HEARTS, 5000, s); PLAY(BUZZ_MEET); }
}
bool App::newDay() { // true the first time on each day
  if (!unix_) return false;
  const int day = int(localTime() / 86400);
  if (day == mem_.day || (day < mem_.day && mem_.day - day <= 2)) return false; // the same day, or you flew west
  mem_.streak = day == mem_.day + 1 ? uint16_t(mem_.streak + (mem_.streak < 60000)) : 1;
  mem_.day = day; mem_.focusMin = mem_.pets = mem_.meets = 0; memNew_ = true;
  return true;
}
void App::greet() { if (!daily()) react(HAPPY, 3000); } // picked up
bool App::daily(Mood m) { // the day's first greeting
  if (!newDay()) return false;
  const int h = int(localTime() / 3600 % 24); char s[40];
  if (mem_.streak > 1) put(put(put(s, "> day "), mem_.streak), " together!");
  else put(s, h < 4 || h >= 22 ? "> up late, hm?" : h < 12 ? "> good morning!" : h < 17 ? "> good afternoon!" : "> good evening!");
  react(m, 4000, s); bond(3);
  return true;
}
void App::meet(const Msg& m) { // PEER|id|owner's name: another Dot is near
  const uint32_t id = hashOf(m.field(0)) | 1;
  int at = 0; while (at < Memory::FRIENDS && mem_.friends[at] != id) at++;
  const bool known = at < Memory::FRIENDS;
  if (known && heard_[at] && now_ - heard_[at] < uint32_t(MEET_AGAIN_MS)) { heard_[at] = now_ | 1; return; } // still standing there
  if (dnd_ || focusing_ || findUntil_ || ringUntil_ || booting_ || noteUntil_ || noteAfter_ || view_ == GAME) return;
  for (int i = known ? at : Memory::FRIENDS - 1; i > 0; i--) { mem_.friends[i] = mem_.friends[i - 1]; heard_[i] = heard_[i - 1]; }
  heard_[0] = now_ | 1; mem_.friends[0] = id; memNew_ = true;
  char name[16], s[40]; copy(name, m.field(1), 10); if (!drawable(text11, name)) copy(name, "someone");
  put(put(put(s, known ? "> hi again, " : "> hi, "), name), known ? "!" : "'s dot!");
  wake(); view_ = FACE; react(known ? HEARTS : WINK, 4500, s); PLAY(BUZZ_MEET);
  if (mem_.meets < MEETS_A_DAY) { mem_.meets++; bond(known ? 1 : 3); }
}

// ---------------------------------------------------------------- ring the phone
void App::ring(bool on) {
  if (!on) { ringUntil_ = reactUntil_ = 0; link_.send("RING", "stop"); return; }
  if (!connected_ || !link_.send("RING", "start")) { react(SAD, 3000, "> phone is too far"); return; }
  ringUntil_ = (now_ + RING_MS) | 1; react(ALERT, RING_MS, "> ringing it...");
}

// ---------------------------------------------------------------- toys
void App::ask() { if (askAt_) return; react(WOW, 1700, "> let me think..."); askAt_ = (now_ + 1600) | 1; PLAY(BUZZ_TICK); }
void App::startGame() { view_ = GAME; reactUntil_ = askAt_ = 0; score_ = rest_ = 0; oldBest_ = mem_.best; lives_ = 3; spawn_ = 700; dotX_ = 0; for (auto& d : drop_) d.live = false; PLAY(BUZZ_TICK); }
static constexpr int REACH = 58, CATCH_Y = 172, LOST_Y = 200;
void App::play(int dt) {
  const int goal = clampi(motion_.tiltX() * REACH / 400, -REACH, REACH) * 16; // a lean of about 24 degrees goes all the way
  dotX_ += (goal - dotX_) * (dt > 40 ? 40 : dt) / 60;
  if ((spawn_ -= dt) <= 0) {
    spawn_ = 1300 - (score_ > 28 ? 28 : score_) * 25;
    for (auto& d : drop_) if (!d.live) { d = {(int(rnd() % uint32_t(2 * REACH)) - REACH) * 16, 62 * 16, true, rnd() % 4 == 0}; break; }
  }
  rest_ += (60 + (score_ > 40 ? 40 : score_) * 2) * 16 * dt; const int fall = rest_ / 1000; rest_ %= 1000;
  for (auto& d : drop_) if (d.live) {
    d.y += fall;
    const int off = d.x - dotX_;
    if (d.y >= CATCH_Y * 16 && d.y < (CATCH_Y + 16) * 16 && off > -30 * 16 && off < 30 * 16) { d.live = false; score_ += d.cookie ? 2 : 1; PLAY(BUZZ_TICK); if (score_ > mem_.best) { mem_.best = uint16_t(clampi(score_, 0, 60000)); memNew_ = true; } } // kept at once, however the game ends
    else if (d.y >= LOST_Y * 16) { d.live = false; if (!--lives_) { endGame(); return; } }
  }
}
void App::endGame() {
  const bool best = score_ > oldBest_; char s[40];
  if (best) put(put(put(s, "> "), score_), ", new best!");
  else put(put(put(put(s, "> "), score_), ", best is "), mem_.best);
  view_ = TOYS; touch(); react(best ? HAPPY : score_ ? WINK : SAD, 4000, s); PLAY(BUZZ_NOTE);
}

// ---------------------------------------------------------------- time passing
void App::wake() { touch(); if (!on_) { on_ = true; wokeAt_ = now_; view_ = FACE; reactUntil_ = 0; kao_.restart(); } }
void App::sleep() { on_ = noteAfter_ = false; hideNote(); reactUntil_ = 0; }
void App::react(Mood m, int ms, const char* sub) { react_ = m; askAt_ = 0; reactUntil_ = (now_ + ms) | 1; copy(reactSub_, sub ? sub : ""); }
void App::buzz(const uint16_t* p, int n) { pat_ = p; steps_ = n; stepAt_ = now_; motor_ = true; }
static bool past(uint32_t now, uint32_t t) { return int32_t(now - t) >= 0; }

void App::tick(uint32_t now) {
  const int gone = int(now - now_);
  now_ = now;
  link_.tick(now);
  if (view_ == GAME && on_ && !noteUntil_ && !reactUntil_) { touch(); play(gone > 50 ? 50 : gone); }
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
  if (noteAfter_) { touch(); if (!reactUntil_ && !ringUntil_ && !findUntil_) { noteAfter_ = false; if (notes_ && !noteUntil_) showNote(); } }
  focus(motion_.faceDown());
  if (askAt_ && past(now, askAt_)) { askAt_ = 0; const Answer& a = ANSWERS[rnd() % uint32_t(ANSWER_COUNT)]; if (on_) { touch(); react(a.mood, 4500, a.line); } }
  if (ringUntil_) { touch(); if (past(now, ringUntil_)) ring(false); }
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
  else if (view_ == TOYS && !reactUntil_) drawToys(g);
  else if (view_ == GAME && !reactUntil_) drawGame(g);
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
  const int64_t t = localTime();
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
  const int turn = int((now_ - active_) / 2500 % 3); // the bottom line takes turns
  if (turn == 1 && connected_) g.centred(text11, "hold: ring phone", 210, DIM);
  else if (turn == 2 && mem_.focusMin && mem_.day == day) { e = put(b, mem_.focusMin); put(e, " min focused"); g.centred(text11, b, 210, DIM); }
  else if (pct_ >= 0) { e = put(b, pct_); put(e, connected_ ? "%" : "%  no phone"); g.centred(text11, b, 210, DIM); }
}
static void heart(Gfx& g, int x, int y, uint16_t c) { // solid, 15 wide, x and y in its middle
  g.disc(x - 3, y - 2, 4, c); g.disc(x + 3, y - 2, 4, c);
  for (int i = 0; i < 8; i++) g.rect(x - 7 + i, y + i - 1, 15 - 2 * i, 1, c);
}
void App::drawToys(Gfx& g) {
  kao_.draw(g, 74, 2, false, false);
  const int l = level();
  g.centred(text14, LEVEL[l].name, 118, PHOSPHOR);
  for (int i = 0; i < LEVELS; i++) heart(g, W / 2 + (i - LEVELS / 2) * 20, 136, i <= l ? CORAL : FAINT);
  g.centred(text11, "shake: ask me anything", 170, rgb(214, 170, 158));
  g.centred(text11, "double tap: play catch", 188, rgb(214, 170, 158));
}
void App::drawGame(Gfx& g) {
  char s[12]; put(s, score_); g.centred(text18, s, 34, PHOSPHOR);
  for (int i = 0; i < 3; i++) heart(g, W / 2 + (i - 1) * 18, 47, i < lives_ ? CORAL : FAINT);
  for (auto& d : drop_) if (d.live) {
    const int x = W / 2 + d.x / 16, y = d.y / 16;
    if (!d.cookie) heart(g, x, y, PHOSPHOR);
    else { g.disc(x, y, 8, rgb(255, 196, 180)); g.disc(x - 3, y - 2, 1, BG); g.disc(x + 3, y - 3, 1, BG); g.disc(x + 1, y + 3, 1, BG); }
  }
  bool near = false; for (auto& d : drop_) near |= d.live && d.y > 130 * 16;
  const char* f = near ? "(°ω°)" : "(・ω・)"; int x = W / 2 + dotX_ / 16 - g.width(face19, f) / 2;
  while (uint32_t cp = nextCp(f)) if (auto* q = findGlyph(face19, cp)) { g.glow(face19, *q, x, CATCH_Y + 16, CORAL); g.glyph(face19, *q, x, CATCH_Y + 16, PHOSPHOR); x += q->adv; }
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
