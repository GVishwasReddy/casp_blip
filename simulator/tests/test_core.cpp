// Drives the real App and Link the way a device does. Build and run: see build.ps1
#include "../core/app.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
static int fails = 0, checks = 0;
#define CHECK(x) do { checks++; if (!(x)) { fails++; printf("FAIL %s:%d  %s\n", __func__, __LINE__, #x); } } while (0)
static uint16_t fb[W * H + 8];

struct Rig { // the app on one end of a wire, a radio on the other
  App app; Link radio; uint32_t now = 1000; std::vector<std::string> got; int lose = 0, garble = 0; std::string toApp, toRadio;
  int ax = 0, ay = -1000, az = 0;
  static void a2r(void* c, const char* b, int n) { static_cast<Rig*>(c)->put(static_cast<Rig*>(c)->toRadio, b, n); }
  static void r2a(void* c, const char* b, int n) { static_cast<Rig*>(c)->put(static_cast<Rig*>(c)->toApp, b, n); }
  static void rx(void* c, const Msg& m) { std::string s = m.type; for (int i = 0; i < m.n; i++) s += std::string("|") + m.f[i]; static_cast<Rig*>(c)->got.push_back(s); }
  void put(std::string& to, const char* b, int n) { std::string s(b, n); if (lose) { lose--; return; } if (garble) { garble--; s[n / 2] ^= 4; } to += s; }
  Rig(uint32_t start = 1000, bool boot = true) : now(start) { radio.begin(this, r2a, this, rx); app.begin(now, this, a2r); if (boot) run(3600); } // past the power-on animation
  void step() {
    now += 10; app.accel(ax, ay, az); app.tick(now); radio.tick(now);
    std::string s; s.swap(toApp); for (char c : s) app.receive(c);
    s.clear(); s.swap(toRadio); for (char c : s) radio.feed(c);
    if (now / 10 % 3 == 0) { fb[W * H] = 0xbeef; app.render(fb); if (fb[W * H] != 0xbeef) { puts("wrote past the screen"); exit(1); } }
  }
  void run(int ms) { for (int i = 0; i < ms; i += 10) step(); }
  void press(int ms = 100) { app.button(true); run(ms); app.button(false); run(60); }
  void shake() { for (int i = 0; i < 100; i++) { ax = i / 8 % 2 ? 1800 : -1800; step(); } ax = 0; }
  void knock() { az = 1600; step(); step(); az = 0; }
  void doubleTap() { knock(); run(180); knock(); run(120); }
  void nudge() { ay = -600; az = 700; run(150); ay = -1000; az = 0; run(100); }
  void sleep() { run(11000); }
  bool sent(const char* s) { for (auto& g : got) if (g == s) return true; return false; }
};

static void powerOn() {
  Rig r(1000, false); r.run(1000); CHECK(r.app.booting() && r.app.screenOn()); r.shake(); CHECK(r.app.booting()); r.run(1600); CHECK(!r.app.booting() && r.app.mood() == IDLE);
  r.sleep(); r.nudge(); CHECK(!r.app.booting()); // only at power on, not when it wakes
  Rig s(1000, false); s.run(500); s.press(); CHECK(!s.app.booting() && s.app.view() == App::FACE); // a press skips it
  Rig n(1000, false); n.run(500); n.radio.send("NOTIF", "1", "Mail", "Boss", "hi"); n.run(4000); CHECK(n.app.showingNote()); n.run(5000); CHECK(n.app.showingNote());
}
static void sleeping() {
  Rig r; r.run(5000); CHECK(r.app.screenOn() && r.app.backlight() == 55);
  r.run(3000); CHECK(r.app.mood() == SLEEPY);
  r.run(4000); CHECK(!r.app.screenOn() && r.app.backlight() == 0 && r.app.asleep() && !r.app.render(fb));
  r.nudge(); CHECK(r.app.screenOn() && r.app.mood() == HAPPY);
  r.sleep(); r.press(); CHECK(r.app.screenOn() && r.app.view() == App::FACE); // the waking press does not change the view
}
static void gestures() {
  Rig r; r.run(500); r.shake(); CHECK(r.app.mood() == DIZZY); r.run(6000);
  r.doubleTap(); CHECK(r.app.mood() == PETTED); r.run(5000);
  r.knock(); r.run(1000); CHECK(r.app.mood() != PETTED && r.app.mood() != DIZZY); // one knock is not a pet
  for (int i = 0; i < 300; i++) { r.ax = 300 * ((i / 25) % 2 ? 1 : -1); r.step(); } // walking
  CHECK(r.app.mood() != DIZZY && r.app.mood() != PETTED);
}
static void views() {
  Rig r; r.run(200); r.press(); CHECK(r.app.view() == App::CLOCK); r.press(); CHECK(r.app.view() == App::SONG);
  r.press(); CHECK(r.app.view() == App::FACE); // nothing playing, so it moves on
  r.press(2300); CHECK(r.app.dnd() && r.app.mood() == COOL); r.press(2300); CHECK(!r.app.dnd());
}
static void notes() {
  Rig r; r.sleep(); r.radio.send("NOTIF", "17", "Messages", "Mom", "are you home?"); r.run(60);
  CHECK(r.app.screenOn() && r.app.showingNote() && r.app.unread() == 1 && r.app.mood() == ALERT && r.app.motor());
  r.run(1000); CHECK(!r.app.motor());
  r.radio.send("NOTIF", "18", "Missed call", "Dad", ""); r.run(100); CHECK(r.app.mood() == SAD && r.app.unread() == 2);
  r.press(); CHECK(r.app.unread() == 1 && r.app.showingNote()); r.press(); CHECK(r.app.unread() == 0 && !r.app.showingNote());
  r.radio.send("CFG", "favourite", "mom"); r.radio.send("NOTIF", "19", "WhatsApp", "Mom", "love | \\ you\nbye"); r.run(200); CHECK(r.app.mood() == HEARTS);
  r.sleep(); CHECK(!r.app.screenOn() && r.app.unread() == 1); r.nudge(); CHECK(r.app.showingNote()); // picked up: the latest one
  r.radio.send("NCLR", "19"); r.run(100); CHECK(r.app.unread() == 0 && !r.app.showingNote());
  { const std::string id(90, 'k'), other = id + "2"; for (auto* k : {&id, &id, &other}) { r.radio.send("NOTIF", k->c_str(), "App", "Someone", "one\ntwo"); r.run(150); } CHECK(r.app.unread() == 2); r.radio.send("NCLR", id.c_str()); r.run(100); CHECK(r.app.unread() == 1); r.radio.send("NCLR", other.c_str()); r.run(100); CHECK(r.app.unread() == 0); }
  for (int i = 0; i < 9; i++) { char id[4]; snprintf(id, 4, "%d", i); r.radio.send("NOTIF", id, "App", "Someone", "hi"); r.run(150); }
  CHECK(r.app.unread() == 6); r.press(2300); CHECK(r.app.unread() == 0);
  r.press(2300); r.sleep(); r.radio.send("NOTIF", "30", "Mail", "Boss", "now"); r.run(200); CHECK(!r.app.screenOn() && r.app.unread() == 1 && !r.app.motor()); // do not disturb
}
static void music() {
  Rig r; r.run(200); r.radio.send("MUSIC", "play", "Paper Lanterns", "The Slow Hours", "10", "200"); r.run(100); CHECK(r.app.mood() == MUSIC);
  r.press(); r.press(); CHECK(r.app.view() == App::SONG); r.press(); r.run(50); CHECK(r.sent("MCMD|pause") && r.app.view() == App::SONG);
  r.doubleTap(); r.run(50); CHECK(r.sent("MCMD|next"));
  r.press(2300); CHECK(r.sent("MCMD|prev") && !r.app.dnd());
  r.press(); r.radio.send("CFG", "timeout", "60"); // cover: the middle of the record takes its colour, and a new song drops it
  auto art = [&](int from, int to, char c) { for (int i = from; i < to; i += 216) { std::string s(size_t(i + 216 > 20000 ? (20000 - i) * 4 / 3 + 1 : 288), c); r.radio.send("ART", std::to_string(i).c_str(), s.c_str()); r.run(20); } };
  auto mid = [&] { r.run(600); return fb[130 * W + 130]; };
  r.radio.send("MUSIC", "play", "Paper Lanterns", "The Slow Hours", "10", "200"); r.run(4200); const uint16_t plain = mid();
  art(0, 20000, '/'); CHECK(mid() == 0xffff && plain != 0xffff);
  r.radio.send("MUSIC", "play", "Night Bus Home", "Mira Vale", "0", "180"); r.run(100); CHECK(mid() != 0xffff);
  art(0, 2160, '/'); art(2376, 2592, '/'); CHECK(r.sent("ART|2160")); art(2160, 20000, '/'); CHECK(mid() == 0xffff);
  const std::string longName(100, 'x'); for (int k = 0; k < 2; k++) { r.radio.send("MUSIC", k ? "pause" : "play", longName.c_str(), longName.c_str(), "0", "180"); r.run(60); if (!k) { r.run(4200); art(0, 20000, '/'); } } CHECK(mid() == 0xffff); // a cut name is still the same song
  r.got.clear(); art(0, 216, '#'); art(216, 432, '/'); CHECK(r.sent("ART|0")); // a damaged piece is asked for again
  r.radio.send("MUSIC", "play", "A", "B", "0", "0");
  r.radio.send("CFG", "timeout", "10"); r.run(50); r.sleep(); r.nudge(); CHECK(r.app.view() == App::SONG); r.sleep(); r.press(); CHECK(r.app.view() == App::FACE); // the way out of the song view
}
static void record() { // one turn in 6 s, and it stops when paused
  Rig r; r.radio.send("CFG", "timeout", "60"); r.radio.send("MUSIC", "play", "A", "B", "0", "0"); r.run(4300); r.press(); r.press(); r.run(3000);
  static uint16_t a[W * H]; auto same = [&] { int n = 0; for (int i = 0; i < W * H; i++) n += a[i] == fb[i]; return n; };
  memcpy(a, fb, sizeof a); r.run(3000); const int half = same(); r.run(3000); CHECK(same() > half); r.radio.send("MUSIC", "pause", "A", "B", "0", "0"); r.run(6000); memcpy(a, fb, sizeof a); r.run(1500); CHECK(same() == W * H);
}
static void power() {
  Rig r; r.app.battery(20, false); r.run(100); CHECK(r.app.percent() == 20 && r.sent("BATT|20|0"));
  for (int i = 0; i < 30; i++) r.app.battery(14, false);
  r.run(200); CHECK(r.app.percent() < 20 && r.app.mood() == SLEEPY);
  r.sleep(); r.app.battery(64, true); r.run(100); CHECK(r.app.screenOn() && r.app.mood() == CHARGE); r.run(100); CHECK(r.sent("BATT|64|1"));
}
static void leftBehind() {
  Rig r; r.radio.send("BLE", "bonded"); r.run(100); CHECK(r.app.connected()); r.sleep();
  r.radio.send("BLE", "lost"); r.run(100); CHECK(r.app.screenOn() && r.app.mood() == SAD && r.app.motor() && !r.app.connected());
  r.radio.send("BLE", "connected"); r.run(100); CHECK(r.app.mood() == WINK);
  r.radio.send("FIND", "start"); r.run(15000); CHECK(r.app.finding() && r.app.screenOn()); r.press(); CHECK(!r.app.finding() && !r.app.motor() && r.app.mood() != WOW);
  r.radio.send("FIND", "start"); r.run(500); r.press(2300); CHECK(!r.app.finding() && !r.app.dnd()); // a long press stops it too
  { Rig h(1000, false); h.radio.send("FIND", "start"); h.run(300); h.press(2300); CHECK(!h.app.finding()); }
  Rig b(1000, false); b.radio.send("FIND", "start"); b.run(500); b.press(); CHECK(!b.app.finding() && !b.app.booting());
}
static void wire() {
  CHECK(crc8("123456789", 9) == 0xF4); // the published check value for CRC-8/SMBUS
  Rig r; r.run(300); r.lose = 2; r.radio.send("NOTIF", "1", "A", "B", "C"); r.run(600); CHECK(r.app.unread() == 1 && r.radio.stats.retries >= 1 && r.radio.idle());
  r.garble = 2; r.radio.send("NOTIF", "2", "A", "B", "C"); r.run(600); CHECK(r.app.unread() == 2 && r.app.link().stats.badLines >= 1);
  // our ACK is lost: the message comes twice but must count once
  uint32_t before = r.app.link().stats.received; r.radio.send("CFG", "brightness", "40"); r.radio.tick(r.now); std::string s; s.swap(r.toApp); r.lose = 1; for (char c : s) r.app.receive(c);
  r.run(600); CHECK(r.app.link().stats.received == before + 1 && r.radio.idle());
  { Link l; std::string big(70000, 'A'); l.begin(&r, Rig::a2r, &r, Rig::rx); CHECK(l.send(big.c_str())); l.tick(1); } // an endless type is cut, not written past the end
  r.toRadio.clear();
  r.lose = 99; r.radio.send("CFG", "brightness", "50"); r.run(900); CHECK(r.radio.idle() && r.radio.stats.dropped == 1); r.lose = 0;
  r.radio.begin(&r, Rig::r2a, &r, Rig::rx); r.radio.send("HELLO", "1", "1"); r.radio.send("CFG", "dnd", "1"); r.run(300); CHECK(r.app.dnd()); // the radio restarted
}
static void garbage() { // random bytes and random well-formed junk must never crash or draw outside the screen
  Rig r(0xffffff00u - 20000); // also crosses the 49-day clock wrap
  srand(1);
  const char* T[] = {"NOTIF", "MUSIC", "TIME", "BLE", "CFG", "FIND", "NCLR", "HELLO", "WHAT", "ART"};
  for (int i = 0; i < 4000; i++) {
    for (int k = rand() % 40; k--;) r.app.receive(char(rand()));
    char f[3][330]; for (auto& s : f) { int n = rand() % (i % 9 ? 30 : 320); for (int k = 0; k < n; k++) s[k] = char(1 + rand() % 255); s[n] = 0; }
    if (rand() % 3 == 0) strcpy(f[0], "9999999999999999999");
    if (rand() % 4 == 0) strcpy(f[0], "play");
    if (rand() % 5 == 0) strcpy(f[0], "start");
    r.app.receive('\n'); r.radio.send(T[rand() % 10], f[0], f[1], f[2], f[0], f[1]);
    r.app.button(rand() % 5 == 0); r.ax = rand() % 8000 - 4000; r.az = rand() % 8000 - 4000; r.app.battery(rand() % 200 - 50, rand() % 2); r.run(40);
  }
  CHECK(true);
}
static void words() { // every face fits the round screen, and every character is in the fonts
  Gfx g{fb}; CHECK(g.width(text14, "abc") > 0); CHECK(g.width(text14, "a\nb") == g.width(text14, "a b"));
  for (int m = 0; m < MOODS; m++) for (int i = 0; i < 4 && FACES[m].faces[i]; i++) {
    int w = 0; const char* s = FACES[m].faces[i]; while (uint32_t cp = nextCp(s)) { auto* q = findGlyph(face19, cp); CHECK(q && findGlyph(face31, cp)); CHECK(q && !q->w == !q->h); if (q) w += q->adv; }
    if (w + 8 > chord(111, 19)) { printf("too wide: %s %s\n", FACES[m].name, FACES[m].faces[i]); fails++; }
  }
}
int main() {
  powerOn(); sleeping(); gestures(); views(); notes(); music(); record(); power(); leftBehind(); wire(); words(); garbage();
  printf("%d checks, %d failed\n", checks, fails);
  return fails != 0;
}
