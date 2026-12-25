// Dot's own code (simulator/core) as a small program, so the app can be tested against it. Link bytes go through stdin and
// stdout, and the bytes 1, 2 and 3 are a hand: press the button, hold it, turn Dot face down. Ten times a second a line about Dot's state goes to stderr. See DeviceTest.kt.
#include "../../../simulator/core/app.h"
#include <chrono>
#include <cstdio>
#include <memory>
#include <thread>
#include <fcntl.h>
#include <unistd.h>
int main() {
  fcntl(0, F_SETFL, O_NONBLOCK);
  auto app = std::make_unique<App>(); auto t0 = std::chrono::steady_clock::now(); static uint16_t fb[W * H];
  auto now = [&] { return uint32_t(1000 + std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now() - t0).count()); };
  app->begin(now(), nullptr, [](void*, const char* b, int n) { fwrite(b, 1, size_t(n), stdout); fflush(stdout); });
  app->battery(64, false); app->button(true);
  bool over = false; uint32_t letGo = 0;
  for (uint32_t said = 0, i = 0;; i++) {
    char b[256]; const ssize_t n = read(0, b, sizeof b); if (n == 0) return 0;
    for (ssize_t k = 0; k < n; k++) {
      if (b[k] == 1 || b[k] == 2) { app->button(true); letGo = now() + (b[k] == 1 ? 100 : 2300); }
      else if (b[k] == 3) over = true;
      else app->receive(b[k]);
    }
    if (letGo && now() >= letGo) { app->button(false); letGo = 0; }
    if (i % 2 == 0) app->accel(0, over ? 0 : -1000, over ? 1000 : 0);
    if (i == 10) app->button(false); // skips the power-on animation
    app->tick(now()); if (i % 6 == 0) app->render(fb);
    if (now() - said >= 100) { said = now(); fprintf(stderr, "%s|%d|%d|%d|%d|%u|%d|%d|%u\n", app->mood() < MOODS ? FACES[app->mood()].name : "", app->unread(), app->dnd(), app->finding(), app->connected(), app->link().stats.badLines, app->view(), app->ringing(), (app->napMs() + 59999) / 60000); }
    std::this_thread::sleep_for(std::chrono::milliseconds(5));
  }
}
