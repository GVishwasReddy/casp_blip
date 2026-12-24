#include "link.h"
#include <string.h>

uint8_t crc8(const char* p, int n) {
  uint8_t c = 0;
  while (n--) { c ^= uint8_t(*p++); for (int i = 0; i < 8; i++) c = uint8_t(c & 0x80 ? c << 1 ^ 7 : c << 1); }
  return c;
}
static int putNum(char* o, unsigned v) { char t[10]; int n = 0, k = 0; do t[n++] = char('0' + v % 10); while (v /= 10); while (n) o[k++] = t[--n]; return k; }

void Link::writeLine(char* s, int n) {
  static const char X[] = "0123456789ABCDEF";
  const uint8_t c = crc8(s, n);
  s[n] = '*'; s[n + 1] = X[c >> 4]; s[n + 2] = X[c & 15]; s[n + 3] = '\n';
}
bool Link::send(const char* type, const char* const* f, int n) {
  if (count_ == QUEUE) { stats.dropped++; return false; }
  const int slot = (head_ + count_) % QUEUE, room = MAX - 8;
  char* o = out_[slot];
  const bool hello = !strcmp(type, "HELLO"); // seq 0: always delivered, and restarts the numbering on the other side
  if (hello) next_ = 1;
  const uint8_t seq = hello ? 0 : next_;
  if (!hello) next_ = next_ == 255 ? 1 : next_ + 1;
  int k = putNum(o, seq);
  o[k++] = ':';
  for (const char* p = type; *p && k < room; p++) o[k++] = *p;
  for (int i = 0; i < n; i++) {
    if (k < room) o[k++] = '|';
    for (const char* p = f[i]; *p && k < room - 1; p++) {
      if (*p == '\r') continue;
      if (*p == '|' || *p == '\\' || *p == '\n') o[k++] = '\\';
      o[k++] = *p == '\n' ? 'n' : *p;
    }
  }
  writeLine(o, k);
  len_[slot] = k + 4; seq_[slot] = seq;
  if (!count_++) tries_ = 0;
  return true;
}
void Link::tick(uint32_t now) {
  now_ = now;
  if (!count_ || (tries_ && now - sentAt_ < ACK_MS)) return;
  if (tries_ > RETRIES) { stats.dropped++; head_ = (head_ + 1) % QUEUE; tries_ = 0; if (!--count_) return; }
  if (tries_) stats.retries++;
  tries_++; sentAt_ = now; stats.sent++;
  write_(wctx_, out_[head_], len_[head_]);
}
void Link::feed(char c) {
  if (c != '\n') { if (inLen_ < MAX - 1) in_[inLen_++] = c; else overflow_ = true; return; }
  in_[inLen_] = 0;
  if (inLen_) { if (overflow_) stats.badLines++; else line(); }
  inLen_ = 0; overflow_ = false;
}
static int hex(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'A' && c <= 'F' ? c - 'A' + 10 : c >= 'a' && c <= 'f' ? c - 'a' + 10 : -1; }
void Link::line() {
  const int n = inLen_ - 3;
  if (n < 1 || in_[n] != '*' || hex(in_[n + 1]) < 0 || hex(in_[n + 2]) < 0 || (hex(in_[n + 1]) << 4 | hex(in_[n + 2])) != crc8(in_, n)) { stats.badLines++; return; }
  in_[n] = 0;
  char* p = in_; int seq = -1;
  if (*p >= '0' && *p <= '9') { seq = 0; while (*p >= '0' && *p <= '9' && seq < 1000) seq = seq * 10 + *p++ - '0'; if (*p++ != ':') { stats.badLines++; return; } }
  Msg m{p, {}, 0};
  char* o = p;
  for (; *p; p++) {
    if (*p == '\\' && p[1]) { p++; *o++ = *p == 'n' ? '\n' : *p; }
    else if (*p == '|') { *o++ = 0; if (m.n == 6) break; m.f[m.n++] = o; }
    else *o++ = *p;
  }
  *o = 0;
  if (!strcmp(m.type, "ACK")) {
    int a = 0; for (const char* q = m.field(0); *q >= '0' && *q <= '9' && a < 1000; q++) a = a * 10 + *q - '0';
    if (count_ && tries_ && a == seq_[head_]) { head_ = (head_ + 1) % QUEUE; count_--; tries_ = 0; }
    return;
  }
  if (seq >= 0) {
    char a[24] = "ACK|"; writeLine(a, 4 + putNum(a + 4, unsigned(seq)));
    write_(wctx_, a, int(strchr(a, '\n') - a) + 1);
    if (seq && seq == last_) return; // our ACK was lost and it was sent again
    last_ = seq;
  }
  stats.received++;
  recv_(rctx_, m);
}
