#!/bin/sh
# Builds Dot's real code for DeviceTest and prints where it is.
cd "$(dirname "$0")" && mkdir -p ../../build && c++ -std=c++17 -O1 -o ../../build/dotcore main.cpp ../../../simulator/core/*.cpp && echo "$(cd ../../build && pwd)/dotcore"
