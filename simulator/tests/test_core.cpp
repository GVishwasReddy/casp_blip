// Drives the real App and Link the way a device does. Build and run: see build.ps1
#include "../core/app.h"
#include "../core/lines.h"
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
  Rig(uint32_t start = 1000, bool boot = true, const Memory* mem = nullptr) : now(start) { if (mem) app.remember(*mem); radio.begin(this, r2a, this, rx); app.begin(now, this, a2r); if (boot) run(3600); } // past the power-on animation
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
  bool buzzes(int ms) { bool b = false; for (int i = 0; i < ms; i += 10) { step(); b |= app.motor(); } return b; }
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
  Rig r; r.run(200); r.press(); CHECK(r.app.view() == App::CLOCK); r.press(); CHECK(r.app.view() == App::TOYS); r.press(); CHECK(r.app.view() == App::SONG);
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
  Rig r; r.run(200); r.radio.send("MUSIC", "play", "Paper Lanterns", "The Slow Hours", "10", "200"); r.run(100); CHECK(r.app.mood() == MUSIC && r.app.line()[0]);
  { Rig q; q.run(200); q.radio.send("MUSIC", "play", "A", "B", "0", "0"); q.run(3000); CHECK(q.app.view() == App::SONG && !q.app.line()[0]); // the record comes up by itself
    q.shake(); q.run(4000); q.press(); q.press(); CHECK(q.app.view() == App::TOYS); q.radio.send("MUSIC", "play", "C", "D", "0", "0"); q.run(3000); CHECK(q.app.view() == App::TOYS); // but not over what you are doing
    Rig n; n.radio.send("NOTIF", "1", "Mail", "Boss", "hi"); n.run(2000); n.radio.send("MUSIC", "play", "A", "B", "0", "0"); n.run(100); CHECK(n.app.showingNote()); n.press(); n.run(3000); CHECK(n.app.view() == App::SONG); }
  r.press(); CHECK(r.app.view() == App::SONG && !r.sent("MCMD|pause")); r.press(); r.run(50); CHECK(r.sent("MCMD|pause") && r.app.view() == App::SONG);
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
  Rig r; r.radio.send("CFG", "timeout", "60"); r.radio.send("MUSIC", "play", "A", "B", "0", "0"); r.run(5000);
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
  const char* T[] = {"NOTIF", "MUSIC", "TIME", "BLE", "CFG", "FIND", "NCLR", "HELLO", "WHAT", "ART", "PEER", "RING"};
  for (int i = 0; i < 4000; i++) {
    for (int k = rand() % 40; k--;) r.app.receive(char(rand()));
    char f[3][330]; for (auto& s : f) { int n = rand() % (i % 9 ? 30 : 320); for (int k = 0; k < n; k++) s[k] = char(1 + rand() % 255); s[n] = 0; }
    if (rand() % 3 == 0) strcpy(f[0], "9999999999999999999");
    if (rand() % 4 == 0) strcpy(f[0], "play");
    if (rand() % 5 == 0) strcpy(f[0], "start");
    r.app.receive('\n'); r.radio.send(T[rand() % 12], f[0], f[1], f[2], f[0], f[1]);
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
static void focus() { // face down is quiet time
  Rig r; r.radio.send("BLE", "connected"); r.radio.send("TIME", "1780000000", "0"); r.radio.send("CFG", "favourite", "Mom"); r.run(200);
  auto turn = [&](bool down) { r.ay = down ? 0 : -1000; r.az = down ? 1000 : 0; };
  turn(true); r.run(900); CHECK(!r.app.focusing()); turn(false); r.run(3000); CHECK(!r.app.focusing()); // turned over for a moment
  turn(true); r.run(3500); CHECK(r.app.focusing() && !r.app.screenOn()); r.run(1000); CHECK(r.app.asleep() && r.app.napMs() > 1480000 && r.app.napMs() < 1500000);
  r.radio.send("NOTIF", "1", "Mail", "Boss", "now"); r.run(100); CHECK(!r.app.screenOn() && !r.app.motor() && r.app.unread() == 1);
  r.radio.send("NOTIF", "2", "Messages", "Mom", "call me"); CHECK(r.buzzes(100)); CHECK(!r.app.screenOn() && r.app.unread() == 2); // she gets through
  r.run(60000 * 12); CHECK(r.app.focusing()); turn(false); r.run(900);
  CHECK(!r.app.focusing() && r.app.screenOn() && r.app.mood() == WINK && !strcmp(r.app.line(), "> 12 min focused!") && r.app.memory().focusMin == 12 && !r.app.showingNote());
  r.run(4000); CHECK(r.app.showingNote()); r.press(2300); r.run(300); // then what you missed
  turn(true); r.run(3500); bool buzzed = false; for (int i = 0; i < 2530; i++) { r.run(600); buzzed |= r.app.focusing() && r.app.motor(); } CHECK(buzzed && r.app.napMs() == 0);
  turn(false); r.run(900); CHECK(r.app.mood() == HAPPY && r.app.memory().focusMin >= 37 && r.app.memory().points >= 5);
  r.run(5000); turn(true); r.run(3500); turn(false); r.run(900); CHECK(!strcmp(r.app.line(), "> back so soon?"));
  r.radio.send("CFG", "focus", "0"); r.run(5000); turn(true); r.run(4000); CHECK(!r.app.focusing()); // switched off
  Rig b; b.sleep(); b.az = 1000; b.ay = 0; for (int i = 0; i < 1500; i++) { b.ax = i / 20 % 2 ? 400 : -400; b.step(); } CHECK(!b.app.focusing()); // jostled face down in a bag
}
static void toys() {
  Rig r; r.radio.send("CFG", "timeout", "60"); r.run(200); r.press(); r.press(); CHECK(r.app.view() == App::TOYS);
  std::string seen; int kinds = 0;
  for (int k = 0; k < 12; k++) { r.shake(); CHECK(r.app.mood() == WOW); r.run(1700); CHECK(r.app.line()[0] == '>' && strcmp(r.app.line(), "> let me think...")); if (seen.find(r.app.line()) == std::string::npos) { kinds++; seen += r.app.line(); } r.run(5000 + k * 70); CHECK(r.app.view() == App::TOYS); }
  CHECK(kinds >= 5); // not always the same answer
  r.shake(); r.radio.send("NOTIF", "1", "Mail", "Boss", "hi"); r.run(2500); CHECK(r.app.showingNote()); r.press(); r.run(200); // a message is not covered by the answer
  r.doubleTap(); CHECK(r.app.view() == App::GAME); r.run(20000); CHECK(r.app.view() == App::TOYS && r.app.screenOn()); // nobody plays: it ends by itself
}
static void game() { // leaning left and right catches; the best score is kept
  int top = 0; Memory kept;
  for (int seed = 0; seed < 3; seed++) {
    Rig r(1000 + seed * 777); r.press(); r.press(); r.doubleTap(); CHECK(r.app.view() == App::GAME);
    for (int i = 0; i < 6000 && r.app.view() == App::GAME; i++) { // look at the picture: chase the lowest thing falling
      int bx = -1; for (int y = 168; y > 62 && bx < 0; y--) for (int x = 45; x < 195; x++) if (fb[y * W + x] >> 11 > 24) { bx = x; break; }
      r.ax = bx < 0 ? 0 : (bx + 1 - W / 2) * 400 / 58; r.step(); if (r.app.score() > top) top = r.app.score(); if (r.app.score() >= 25) break;
    }
    if (r.app.view() == App::GAME) { if (seed) { r.ax = 900; r.run(30000); } else { const int had = r.app.score(); r.press(); CHECK(r.app.memory().best == had); } } // both ways out keep the best
    CHECK(r.app.view() == App::TOYS && r.app.memory().best > 0); kept = r.app.memory();
  }
  CHECK(top >= 15); printf("best catch %d\n", top);
  Rig n(1000, true, &kept); CHECK(n.app.memory().best == kept.best);
  Rig p; p.press(); p.press(); p.doubleTap(); p.run(200); p.press(); CHECK(p.app.view() == App::TOYS); // the button leaves
  p.doubleTap(); p.run(500); p.radio.send("NOTIF", "1", "Mail", "Boss", "hi"); p.run(9000); CHECK(p.app.view() == App::GAME); // a message only pauses it
}
static void ringPhone() {
  Rig r; r.press(); r.press(2300); CHECK(!r.app.ringing() && r.app.mood() == SAD); r.run(3500); // no phone
  r.radio.send("BLE", "connected"); r.run(100); r.press(2300); CHECK(r.app.ringing() && r.sent("RING|start") && !r.app.dnd()); r.run(15000); CHECK(r.app.ringing() && r.app.screenOn());
  r.press(); r.run(50); CHECK(!r.app.ringing() && r.sent("RING|stop") && r.app.view() == App::CLOCK);
  r.press(2300); r.radio.send("RING", "stop"); r.run(100); CHECK(!r.app.ringing() && r.app.mood() == HAPPY); r.run(4000);
  r.press(2300); r.got.clear(); r.run(31000); CHECK(!r.app.ringing() && r.sent("RING|stop")); // gives up
}
static void friends() {
  Rig r; r.sleep(); r.radio.send("PEER", "a1", "Riya"); CHECK(r.buzzes(100)); CHECK(r.app.screenOn() && r.app.mood() == WINK && !strcmp(r.app.line(), "> hi, Riya's dot!"));
  r.sleep(); r.radio.send("PEER", "a1", "Riya"); r.run(100); CHECK(!r.app.screenOn()); // still standing there
  r.run(25000); r.radio.send("PEER", "a1", "Riya"); r.run(100); CHECK(r.app.mood() == HEARTS && !strcmp(r.app.line(), "> hi again, Riya!"));
  for (int i = 0; i < 9; i++) { r.radio.send("PEER", std::to_string(i).c_str(), "X"); r.run(100); } r.run(5000); r.radio.send("PEER", "a1", "Riya"); r.run(100); CHECK(strstr(r.app.line(), "'s dot")); // it remembers eight
  Rig q; q.press(2300); q.run(4000); q.radio.send("PEER", "a1", "Riya"); q.run(100); CHECK(q.app.mood() != WINK); // not in do not disturb
}
static void growing() { // friendship, days in a row, and all of it survives a power off
  const int64_t day = 20600; auto at = [&](Rig& r, int64_t d, int hour) { r.radio.send("TIME", std::to_string(d * 86400 + hour * 3600).c_str(), "0"); r.run(100); r.sleep(); r.nudge(); };
  Rig r; CHECK(r.app.level() == 0); at(r, day, 8); CHECK(!strcmp(r.app.line(), "> good morning!") && r.app.memory().streak == 1 && r.app.memory().points == 3 && r.app.memoryChanged() && !r.app.memoryChanged());
  r.sleep(); r.nudge(); CHECK(!r.app.line()[0] && r.app.mood() == HAPPY); // only the first time that day
  for (int i = 0; i < 9; i++) { r.doubleTap(); r.run(5000); r.nudge(); r.run(1500); } CHECK(r.app.memory().points == 8); // five pets a day count
  at(r, day + 1, 19); CHECK(!strcmp(r.app.line(), "> day 2 together!") && r.app.memory().streak == 2);
  at(r, day, 23); CHECK(r.app.memory().streak == 2); // flew west: not a new day
  const Memory m = r.app.memory(); Rig b(1000, true, &m); CHECK(b.app.memory().points == m.points && b.app.memory().streak == 2);
  Memory near = m; near.points = 14; Rig l(1000, true, &near); l.doubleTap(); CHECK(l.app.level() == 1 && l.app.mood() == HEARTS && !strcmp(l.app.line(), "> we're buddies!"));
  at(b, day + 5, 13); CHECK(b.app.memory().streak == 1 && !strcmp(b.app.line(), "> good afternoon!"));
  Memory bad; bad.magic = 7; bad.points = 999; Rig z(1000, true, &bad); CHECK(z.app.memory().points == 0); // an empty or damaged store
}
static void mended() { // bugs a review found once
  auto turn = [](Rig& r, bool down) { r.ay = down ? 0 : -1000; r.az = down ? 1000 : 0; };
  { // already face down for long: a message, a lost phone and find my CLASP work as always, and nothing counts as focus
    Rig r; r.radio.send("BLE", "connected"); r.radio.send("CFG", "focus", "0"); turn(r, true); r.run(3600000); r.radio.send("CFG", "focus", "25"); r.run(200); CHECK(!r.app.screenOn());
    r.radio.send("NOTIF", "1", "Mail", "Boss", "hi"); r.run(3000); CHECK(r.app.screenOn() && r.app.showingNote() && !r.app.focusing()); r.run(20000);
    r.radio.send("BLE", "lost"); r.run(3000); CHECK(r.app.screenOn() && !strcmp(r.app.line(), "> wait for me!") && !r.app.focusing()); r.run(20000);
    r.radio.send("FIND", "start"); r.run(3000); CHECK(r.app.finding()); r.radio.send("FIND", "stop"); r.run(3000); CHECK(!r.app.focusing() && r.app.memory().points == 0 && r.app.memory().focusMin == 0);
  }
  { // turned over while asleep still starts it; lost in the first moments does not get swallowed
    Rig r; r.radio.send("BLE", "connected"); r.sleep(); turn(r, true); r.run(4000); CHECK(r.app.focusing()); turn(r, false); r.run(8000);
    turn(r, true); r.run(700); r.radio.send("BLE", "lost"); r.run(4000); CHECK(!r.app.focusing() && !strcmp(r.app.line(), "> wait for me!"));
  }
  { // a bag: long face down and jostled, then still
    Rig b; b.sleep(); turn(b, true); for (int i = 0; i < 180000; i++) { b.ax = i / 20 % 2 ? 400 : -400; b.step(); } b.ax = 0; b.run(5000); CHECK(!b.app.focusing() && b.app.memory().focusMin == 0);
  }
  { // changing the time during focus is for the next one, and a night on the table is not eight hours of focus
    Rig r; turn(r, true); r.run(4000); r.run(60000); r.radio.send("CFG", "focus", "0"); r.run(60000); CHECK(r.app.focusing() && r.app.napMs() > 0); r.run(60000 * 200); turn(r, false); r.run(900); CHECK(!strcmp(r.app.line(), "> 25 min focused!"));
  }
  for (int way = 0; way < 6; way++) { // the best score stays, however the game ends
    Rig r; r.radio.send("BLE", "connected"); r.app.battery(50, false); r.run(100); r.press(); r.press(); r.doubleTap();
    for (int i = 0; i < 6000 && r.app.score() < 3; i++) { int bx = -1; for (int y = 168; y > 62 && bx < 0; y--) for (int x = 45; x < 195; x++) if (fb[y * W + x] >> 11 > 24) { bx = x; break; } r.ax = bx < 0 ? 0 : (bx + 1 - W / 2) * 400 / 58; r.step(); }
    const int had = r.app.score(); CHECK(had >= 3 && r.app.memory().best == had);
    if (way == 0) r.press(2300); else if (way == 1) r.radio.send("FIND", "start"); else if (way == 2) r.app.battery(50, true); else if (way == 3) r.radio.send("BLE", "lost"); else if (way == 4) turn(r, true); else if (way == 5) r.press();
    r.run(5000); CHECK(r.app.view() != App::GAME && r.app.memory().best == had && r.app.memoryChanged());
  }
  { // days count although a message is waiting: the greeting first, then the message
    Rig r; auto day = [&](int d) { r.radio.send("TIME", std::to_string((20600 + d) * 86400ll + 28800).c_str(), "0"); r.run(100); r.sleep(); r.nudge(); };
    day(0); CHECK(r.app.memory().streak == 1); r.sleep(); r.radio.send("NOTIF", "1", "Mail", "Boss", "hi"); r.run(12000);
    day(1); CHECK(r.app.memory().streak == 2 && !strcmp(r.app.line(), "> day 2 together!") && !r.app.showingNote()); r.run(4200); CHECK(r.app.showingNote());
    day(2); CHECK(r.app.memory().streak == 3 && r.app.memory().points == 9); r.press(); r.run(50); CHECK(r.app.showingNote() && r.app.view() == App::FACE); // the button goes straight to it
    r.press(); r.run(300); r.radio.send("TIME", std::to_string(20603 * 86400ll + 28800).c_str(), "0"); r.run(100); r.doubleTap(); CHECK(r.app.mood() == PETTED && !strcmp(r.app.line(), "> day 4 together!") && r.app.memory().points == 13); // a pet first
  }
  { // an answer never covers something urgent
    Rig r; r.radio.send("BLE", "connected"); r.press(); r.press(); r.shake(); r.radio.send("FIND", "start"); r.run(3000); CHECK(!strcmp(r.app.line(), "> here i am!!")); r.press(); r.run(300);
    r.press(); r.press(); r.shake(); r.radio.send("BLE", "lost"); r.run(3000); CHECK(!strcmp(r.app.line(), "> wait for me!"));
  }
  { // names in letters the font lacks
    Rig r; r.radio.send("PEER", "x", "\xf0\x9f\x98\x80"); r.run(100); CHECK(!strcmp(r.app.line(), "> hi, someone's dot!")); Gfx g{fb}; CHECK(g.width(text11, "\xe0\xa4\xb0") > 0);
    r.run(8000); r.radio.send("PEER", "y", "An\xe0\xa4\xb0"); r.run(100); CHECK(!strncmp(r.app.line(), "> hi, An", 8));
  }
  { // a waiting message is shown after "back so soon?", also with a short screen time, and not at some later moment
    Rig r; r.radio.send("CFG", "timeout", "4"); turn(r, true); r.run(4000); r.radio.send("NOTIF", "1", "Mail", "Boss", "hi"); r.run(100); turn(r, false); r.run(900); CHECK(!r.app.showingNote()); r.press(); r.run(50); CHECK(r.app.showingNote());
  }
  { // two friends sitting nearby: greeted once, not for the whole hour
    Rig r; r.radio.send("CFG", "timeout", "4"); int hellos = 0; bool was = false; for (int i = 0; i < 600; i++) { r.radio.send("PEER", i % 2 ? "a" : "b", i % 2 ? "Riya" : "Sam"); r.run(1000); const bool now = r.app.line()[0]; hellos += now && !was; was = now; } CHECK(hellos <= 2 && r.app.memory().points <= 6);
  }
  { // ringing the phone and looking for the CLASP at once; a phone that goes; a stray start
    Rig r; r.radio.send("BLE", "connected"); r.run(100); r.press(); r.press(2300); CHECK(r.app.ringing()); r.radio.send("RING", "start"); r.run(100); CHECK(r.app.ringing());
    r.radio.send("FIND", "start"); r.run(100); CHECK(r.app.finding() && !r.app.ringing() && r.sent("RING|stop")); r.press(); r.run(100); CHECK(!r.app.finding());
    r.press(); r.press(2300); CHECK(r.app.ringing()); r.radio.send("BLE", "disconnected"); r.run(100); CHECK(!r.app.ringing() && !r.app.line()[0]);
  }
  Memory junk; junk.best = 65535; Rig z(1000, true, &junk); CHECK(z.app.memory().best == 0); Memory far; far.day = 2147483647; Rig y(1000, true, &far); CHECK(y.app.memory().day == 0);
}
static void lines() { // everything Dot can say fits under its face
  Gfx g{fb}; std::vector<std::string> all = {"> let me think...", "> 1440 min focused!", "> back so soon?", "> day 60000 together!", "> good afternoon!", "> hi again, MMMMMMMMMM!", "> hi, MMMMMMMMMM's dot!", "> phone is too far", "> ringing it...", "> there it is!", "> 999, best is 999", "> 999, new best!"};
  for (auto& a : ANSWERS) all.push_back(a.line);
  for (auto& l : LEVEL) all.push_back(std::string("> we're ") + l.name + "!");
  for (auto& s : all) { if (g.width(text11, s.c_str()) + 14 > chord(146, 11) || s.size() > 39) { printf("too long: %s\n", s.c_str()); fails++; } checks++; }
}
int main() {
  powerOn(); sleeping(); gestures(); views(); notes(); music(); record(); power(); leftBehind(); wire(); words();
  focus(); toys(); game(); ringPhone(); friends(); growing(); mended(); lines(); garbage();
  printf("%d checks, %d failed\n", checks, fails);
  return fails != 0;
}
