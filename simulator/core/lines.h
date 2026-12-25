// Things Dot says in the toys, the greetings and between friends. Short: they must fit under the face (test_core.cpp checks).
#pragma once
#include "faces.h"
struct Answer { Mood mood; const char* line; };
static const Answer ANSWERS[] = {
  {HAPPY, "> yes yes yes!!"}, {WINK, "> i think so"}, {COOL, "> obviously"}, {HEARTS, "> follow your heart"}, {HAPPY, "> do it. do it now"}, {WOW, "> whoa, yes!"},
  {SLEEPY, "> sleep on it"}, {IDLE, "> ask me later"}, {PETTED, "> pet me first"}, {ALERT, "> hmm, careful"}, {IDLE, "> 50/50"},
  {SAD, "> not today"}, {DIZZY, "> bad idea"}, {COOL, "> nah"}, {SAD, "> my wires say no"}, {WINK, "> only with snacks"},
};
static constexpr int ANSWER_COUNT = int(sizeof ANSWERS / sizeof *ANSWERS);
// how close you are: points needed, and the name of each step
static constexpr int LEVELS = 5;
static const struct { uint16_t points; const char* name; } LEVEL[LEVELS] = {{0, "new friends"}, {15, "buddies"}, {50, "good friends"}, {120, "best friends"}, {300, "inseparable"}};
