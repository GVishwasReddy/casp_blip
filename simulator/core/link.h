// Messages between Dot and the phone link. One line per message:
//   seq:TYPE|field|field*CRC8\n     e.g.  12:NOTIF|17|Messages|Mom|are you home?*A5
// CRC-8 (polynomial 07) covers everything before the '*'. Each message is answered with ACK|seq, and is sent
// again up to 3 times if it is not. In fields, | is sent as \| , \ as \\ and a new line as \n .
// The sequence number that ACK needs goes in front; lines without one are accepted.
#pragma once
#include <stdint.h>
struct Msg { const char* type; const char* f[6]; int n; const char* field(int i) const { return i < n ? f[i] : ""; } };
uint8_t crc8(const char* p, int n);
class Link {
 public:
  using Write = void (*)(void* ctx, const char* bytes, int n);
  using Recv = void (*)(void* ctx, const Msg& m);
  void begin(void* writeCtx, Write w, void* recvCtx, Recv r) { wctx_ = writeCtx; write_ = w; rctx_ = recvCtx; recv_ = r; }
  bool send(const char* type, const char* const* fields = nullptr, int n = 0); // false if the queue is full
  template <class... A> bool send(const char* type, const char* a, A... rest) { const char* f[] = {a, rest...}; return send(type, f, 1 + int(sizeof...(rest))); }
  void feed(char c);
  void tick(uint32_t now);
  bool idle() const { return !count_; }
  struct { uint32_t sent, received, retries, badLines, dropped; } stats = {};
 private:
  static constexpr int MAX = 320, QUEUE = 6, RETRIES = 3, ACK_MS = 120;
  void line();
  void writeLine(char* s, int n); // adds the CRC and new line
  void *wctx_ = nullptr, *rctx_ = nullptr; Write write_ = nullptr; Recv recv_ = nullptr;
  char out_[QUEUE][MAX]; int len_[QUEUE]; uint8_t seq_[QUEUE]; int head_ = 0, count_ = 0, tries_ = 0;
  uint32_t sentAt_ = 0, now_ = 0;
  uint8_t next_ = 1; int last_ = -1;
  char in_[MAX]; int inLen_ = 0; bool overflow_ = false;
};
