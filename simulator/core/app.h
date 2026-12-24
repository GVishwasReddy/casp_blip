// Everything Dot does, with no hardware in it. The device (or the simulator) feeds in time, motion, the button,
// battery level and bytes from the phone link, and reads back a picture, a brightness and a vibration state.
#pragma once
#include "gfx.h"
#include "kao.h"
#include "link.h"
#include "motion.h"
#define DOT_VERSION "0.1.0"

class App {
 public:
  void begin(uint32_t now, void* ctx, Link::Write write);
  // inputs
  void accel(int x, int y, int z);            // thousandths of g, 100 a second
  void button(bool down);                     // raw level, bounces are fine
  void battery(int percent, bool charging);
  void receive(char c) { link_.feed(c); }
  void tick(uint32_t now);                    // call often, 5-20 ms apart
  // outputs
  bool render(uint16_t* fb);                  // false if the screen is off and nothing was drawn
  int backlight() const { return light_; }    // 0..100
  bool motor() const { return motor_; }
  bool asleep() const { return !on_ && !light_ && !motor_ && !steps_ && link_.idle(); } // nothing left to do until the next input

  enum View : uint8_t { FACE, CLOCK, SONG };
  View view() const { return view_; }
  Mood mood() const { return kao_.mood(); }
  int unread() const { return notes_; }
  bool showingNote() const { return noteUntil_ != 0; }
  bool dnd() const { return dnd_; }
  bool connected() const { return connected_; }
  bool screenOn() const { return on_; }
  bool booting() const { return booting_; }
  bool finding() const { return findUntil_ != 0; }
  int percent() const { return pct_; }
  const Link& link() const { return link_; }

 private:
  struct Note { uint32_t id; char app[24], title[48], body[200]; };
  static constexpr int NOTES = 6, ART = 100; // ART: the cover is this many pixels wide and high
  static void onMsg(void* self, const Msg& m) { static_cast<App*>(self)->message(m); }
  void message(const Msg& m);
  void gesture(Motion::Event e);
  void press(); void hold();
  void wake(); void sleep(); void touch() { active_ = now_; }
  void react(Mood m, int ms, const char* sub = nullptr); // a short face, then back to normal
  void buzz(const uint16_t* pattern, int n);
  void addArt(int from, const char* data);
  void addNote(const Msg& m); void showNote(); void dropNote(int i); void stopFind(); void hideNote() { noteUntil_ = 0; }
  void sendBattery();
  Mood calmMood(const char*& sub);
  int songMs() const;
  void endBoot(); void drawApp(Gfx& g, const char* app);
  void drawNote(Gfx& g); void drawClock(Gfx& g); void drawSong(Gfx& g); void drawFace(Gfx& g);

  Link link_; Motion motion_; Kao kao_;
  uint32_t now_ = 0, active_ = 0, drawn_ = 0, wokeAt_ = 0;
  uint32_t bootAt_ = 0; bool booting_ = false; // the power-on animation
  bool on_ = false, dnd_ = false, connected_ = false, wasConnected_ = false, charging_ = false;
  View view_ = FACE;
  // settings (CFG)
  int bright_ = 55, timeout_ = 10000; char fav_[48] = "";
  // reaction
  Mood react_ = MOODS; uint32_t reactUntil_ = 0; char reactSub_[40] = "";
  // notifications, newest first
  Note note_[NOTES]; int notes_ = 0; uint32_t noteUntil_ = 0, noteAt_ = 0;
  // music
  char song_[64] = "", artist_[64] = ""; bool playing_ = false; int posMs_ = 0, durMs_ = 0; uint32_t posAt_ = 0; uint16_t art_[ART * ART]; int artGot_ = 0, artAsk_ = 0; uint32_t artAt_ = 0; // cover, bytes received, times asked for the next one, when it was complete
  int spin_ = 0, speed_ = 0; // record: thousandths of a degree, the same a second
  // time
  int64_t unix_ = 0; uint32_t unixAt_ = 0; int tz_ = 0;
  // battery
  int pct_ = -1, sentPct_ = -1; bool sentCharging_ = false;
  // button
  bool raw_ = false, down_ = false, held_ = false, wokeByPress_ = false; uint32_t rawAt_ = 0, downAt_ = 0;
  // outputs
  int light_ = 0; uint32_t lightAt_ = 0; bool motor_ = false; const uint16_t* pat_ = nullptr; int steps_ = 0; uint32_t stepAt_ = 0;
  uint32_t findUntil_ = 0;
};
