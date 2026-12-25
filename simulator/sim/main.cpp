// CLASP Dot on a PC. Runs the real core/ code in real time and serves a page to play with it.
// Everything real is faked here: screen, motion, button, battery and the link to the phone.
#include "../core/app.h"
#include "../core/lines.h"
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <deque>
#include <fstream>
#include <memory>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>

static std::string esc(const std::string& s) {
  std::string o; char b[8];
  for (unsigned char c : s) if (c == '"' || c == '\\') { o += '\\'; o += char(c); } else if (c < 32) { snprintf(b, 8, "\\u%04x", c); o += b; } else o += char(c);
  return o;
}
struct Sample { int x, y, z; };

struct Sim {
  std::mutex m;
  std::unique_ptr<App> app; Link radio; // radio: speaks for the phone
  uint32_t now = 1000; uint16_t fb[W * H]; bool lit = false, power = true; // power: off is a full shutdown
  std::string toDot, toRadio; int loss = 0;
  std::deque<Sample> motion; Sample last{0, -1000, 0};
  std::string art; size_t artAt = 0; bool artDone = true; int artSeq = -1; // the cover, base64, sent a piece at a time
  std::string music; uint32_t musicLost = 0, artLost = 0; // the last song sent, and how many messages were lost before it
  int level = 80; bool charging = false;
  Memory memory; // what the device keeps when it is switched off; here, as long as this program runs
  std::deque<std::string> events, log;

  void put(std::string& to, char way, const char* b, int n) {
    std::string s(b, n); const char* mark = "";
    if (rand() % 100 < loss) { if (rand() % 2) { mark = " (lost)"; s.clear(); } else { mark = " (damaged)"; s[rand() % (n - 1)] ^= 1 << rand() % 6; } }
    // a cover is about 90 messages: show the first and keep the rest out of the log
    if (way == '>' && std::string(b, n).find(":ART|") != std::string::npos) { artSeq = atoi(b); if (artAt > 288) { to += s; return; } n = int(std::string(b, n).find("ART|0|")) + 6; if (n > 5 && !s.empty()) { log.push_back(">" + std::string(b, n) + "... the album cover"); to += s; return; } n = int(strcspn(b, "\n")) + 1; }
    else if (way == '<' && !strncmp(b, "ACK|", 4) && atoi(b + 4) == artSeq) { if (!s.empty()) artSeq = -1; to += s; return; }
    log.push_back(std::string(1, way) + (s.empty() ? std::string(b, n - 1) : s.substr(0, s.size() - 1)) + mark);
    if (log.size() > 200) log.pop_front();
    to += s;
  }
  void restart() {
    app = std::make_unique<App>(); toDot.clear(); toRadio.clear(); motion.clear(); events.clear(); log.clear(); art.clear(); music.clear(); artDone = true;
    radio.begin(this, [](void* c, const char* b, int n) { auto& s = *static_cast<Sim*>(c); s.put(s.toDot, '>', b, n); },
                this, [](void* c, const Msg& m) { std::string s = "[\"" + esc(m.type) + "\""; for (int i = 0; i < m.n; i++) s += ",\"" + esc(m.f[i]) + "\""; auto& me = *static_cast<Sim*>(c); if (!strcmp(m.type, "ART")) { const size_t want = size_t(atoi(m.field(0)) / 216 * 288); if (want < me.artAt) { me.artAt = want; me.artDone = me.art.empty(); } return; } auto& e = me.events; e.push_back(s + "]"); if (e.size() > 100) e.pop_front(); });
    radio.send("HELLO", "sim", "1"); app->remember(memory);
    app->begin(now, this, [](void* c, const char* b, int n) { auto& s = *static_cast<Sim*>(c); s.put(s.toRadio, '<', b, n); });
    app->battery(level, charging);
  }
  void setPower(bool on) {
    if (on == power) return;
    power = on; if (on) restart(); else { lit = false; toDot.clear(); toRadio.clear(); motion.clear(); }
  }
  static std::string take(std::string& s, size_t n) { std::string o = s.substr(0, n); s.erase(0, o.size()); return o; }
  void step() { // 5 ms
    now += 5;
    if (!power) return;
    for (char c : take(toDot, 57)) app->receive(c); // the link is not instant
    for (char c : take(toRadio, 57)) radio.feed(c);
    if (now % 10 == 0) { if (!motion.empty()) { last = motion.front(); motion.pop_front(); } app->accel(last.x, last.y, last.z); }
    if (now % 1000 == 0) app->battery(level, charging);
    app->tick(now); radio.tick(now);
    if (app->memoryChanged()) memory = app->memory();
    if (!artDone && radio.idle()) { // between other messages
      if (!music.empty() && radio.stats.dropped != musicLost) { std::string l; l.swap(music); input(l); return; } // the song never arrived: its cover must not go first
      music.clear(); // it arrived
      if (artAt == 288 && radio.stats.dropped != artLost) artAt = 0; // nor may a cover start in the middle
      if (!artAt) artLost = radio.stats.dropped;
      const std::string at = std::to_string(artAt / 4 * 3 > 20000 ? 20000 : artAt / 4 * 3), piece = art.substr(artAt < art.size() ? artAt : art.size(), 288);
      artDone = artAt >= art.size(); artAt += 288; radio.send("ART", at.c_str(), piece.c_str());
    }
    if (now % 30 == 0) lit = app->render(fb);
  }
  void input(const std::string& body) {
    std::istringstream in(body); std::string l;
    while (std::getline(in, l)) {
      int a = 0, b = 0, c = 0;
      if (l.empty()) continue;
      const char* p = l.c_str() + 1;
      if (l[0] == 'a' && sscanf(p, "%d %d %d", &a, &b, &c) == 3) { if (power) if (motion.size() < 200) motion.push_back({a, b, c}); }
      else if (l[0] == 'b') { if (power) app->button(atoi(p) != 0); }
      else if (l[0] == 'v' && sscanf(p, "%d %d", &a, &b) == 2) { if (charging != (b != 0)) { level = a; charging = b; if (power) app->battery(level, charging); } level = a; }
      else if (l[0] == 'l') loss = atoi(p);
      else if (l[0] == 'm') { memory = Memory(); power = true; restart(); }
      else if (l[0] == 'r') { power = true; restart(); }
      else if (l[0] == 'o') setPower(atoi(p) != 0);
      else if (!power) continue; // nothing is listening
      else if (l[0] == 'p') { art = l.size() == 2 + 26668 ? l.substr(2) : ""; artAt = 0; artDone = art.empty(); }
      else if (l[0] == 's') {
        if (!l.compare(0, 8, "s MUSIC\t")) { music = l; musicLost = radio.stats.dropped; }
        std::string f[8]; int n = 0; std::istringstream t(p + 1);
        while (n < 7 && std::getline(t, f[n], '\t')) n++;
        const char* v[7]; for (int i = 1; i < n; i++) v[i - 1] = f[i].c_str();
        if (n) radio.send(f[0].c_str(), v, n - 1);
      }
    }
  }
  std::string output() {
    static const char* V[] = {"face", "clock", "toys", "music", "game"};
    char b[900];
    snprintf(b, sizeof b, "{\"power\":%d,\"boot\":%d,\"on\":%d,\"light\":%d,\"motor\":%d,\"mood\":\"%s\",\"view\":\"%s\",\"unread\":%d,\"note\":%d,\"dnd\":%d,\"pct\":%d,\"asleep\":%d,\"finding\":%d,\"focus\":%d,\"ringing\":%d,\"score\":%d,\"best\":%d,\"friend\":\"%s\",\"streak\":%d,\"line\":\"%s\",\"retries\":%u,\"bad\":%u,\"dropped\":%u,\"events\":[",
      power, power && app->booting(), lit, power ? app->backlight() : 0, power && app->motor(), app->mood() < MOODS ? FACES[app->mood()].name : "", V[app->view()], app->unread(), app->showingNote(), app->dnd(), app->percent(), app->asleep(), app->finding(), power && app->focusing(), power && app->ringing(), app->score(), app->memory().best, LEVEL[app->level()].name, app->memory().streak, esc(app->line()).c_str(),
      app->link().stats.retries + radio.stats.retries, app->link().stats.badLines + radio.stats.badLines, app->link().stats.dropped + radio.stats.dropped);
    std::string j = b;
    for (size_t i = 0; i < events.size(); i++) j += (i ? "," : "") + events[i];
    j += "],\"log\":[";
    for (size_t i = 0; i < log.size(); i++) j += (i ? ",\"" : "\"") + esc(log[i]) + "\"";
    j += "]}"; events.clear(); log.clear();
    uint32_t n = uint32_t(j.size());
    std::string o(reinterpret_cast<char*>(&n), 4); o += j;
    if (lit) o.append(reinterpret_cast<char*>(fb), sizeof fb);
    return o;
  }
};
static Sim sim;
static std::string pagePath;

static bool sendAll(SOCKET s, const std::string& d) { size_t i = 0; while (i < d.size()) { int n = send(s, d.data() + i, int(d.size() - i), 0); if (n <= 0) return false; i += n; } return true; }
static void serve(SOCKET s) {
  std::string in; char buf[8192];
  for (;;) {
    size_t e;
    while ((e = in.find("\r\n\r\n")) == std::string::npos) { int n = recv(s, buf, sizeof buf, 0); if (n <= 0 || in.size() > 65536) { closesocket(s); return; } in.append(buf, n); }
    std::string head = in.substr(0, e), low = head; for (char& c : low) c = char(tolower(c));
    size_t k = low.find("content-length:"), len = k == std::string::npos ? 0 : strtoul(low.c_str() + k + 15, nullptr, 10);
    if (len > 65536) break;
    while (in.size() < e + 4 + len) { int n = recv(s, buf, sizeof buf, 0); if (n <= 0) { closesocket(s); return; } in.append(buf, n); }
    std::string body = in.substr(e + 4, len), out, type = "text/html; charset=utf-8", code = "200 OK"; in.erase(0, e + 4 + len);
    const size_t from = low.find("\r\norigin:"); // other websites open in the browser may not talk to it
    if (from != std::string::npos && low.compare(from + 9, 18, " http://localhost:") && low.compare(from + 9, 18, " http://127.0.0.1:")) { code = "403 Forbidden"; out = "no"; }
    else if (head.rfind("POST /io ", 0) == 0) { std::lock_guard<std::mutex> g(sim.m); sim.input(body); out = sim.output(); type = "application/octet-stream"; }
    else if (head.rfind("GET / ", 0) == 0) { std::ifstream f(pagePath, std::ios::binary); std::stringstream t; t << f.rdbuf(); out = t.str(); if (out.empty()) out = "sim/index.html is missing"; }
    else { code = "404 Not Found"; out = "not found"; }
    if (!sendAll(s, "HTTP/1.1 " + code + "\r\nContent-Type: " + type + "\r\nCache-Control: no-store\r\nContent-Length: " + std::to_string(out.size()) + "\r\n\r\n" + out)) break;
  }
  closesocket(s);
}
int main(int argc, char** argv) {
  const int port = argc > 1 ? atoi(argv[1]) : 5190;
  char exe[MAX_PATH]; GetModuleFileNameA(nullptr, exe, MAX_PATH);
  pagePath = exe; for (int i = 0; i < 2; i++) pagePath.erase(pagePath.find_last_of("\\/"));
  pagePath += "\\sim\\index.html";
  WSADATA w; WSAStartup(MAKEWORD(2, 2), &w);
  SOCKET ls = socket(AF_INET, SOCK_STREAM, 0); BOOL yes = TRUE; setsockopt(ls, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, reinterpret_cast<char*>(&yes), sizeof yes);
  sockaddr_in a{}; a.sin_family = AF_INET; a.sin_port = htons(u_short(port)); a.sin_addr.s_addr = htonl(INADDR_LOOPBACK); // this PC only
  if (bind(ls, reinterpret_cast<sockaddr*>(&a), sizeof a) || listen(ls, 16)) { printf("port %d is busy\n", port); return 1; }
  sim.restart();
  std::thread([] {
    using clk = std::chrono::steady_clock; auto t = clk::now();
    for (;;) {
      std::this_thread::sleep_for(std::chrono::milliseconds(4));
      auto n = clk::now(); if (n - t > std::chrono::seconds(1)) t = n; // the PC was asleep
      std::lock_guard<std::mutex> g(sim.m);
      while (t < n) { sim.step(); t += std::chrono::milliseconds(5); }
    }
  }).detach();
  printf("CLASP Dot simulator: http://localhost:%d\n", port); fflush(stdout);
  for (;;) { SOCKET s = accept(ls, nullptr, nullptr); if (s != INVALID_SOCKET) { setsockopt(s, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<char*>(&yes), sizeof yes); std::thread(serve, s).detach(); } }
}
