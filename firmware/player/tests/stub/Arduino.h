// Minimal host stub so battery.h compiles off-target.
#pragma once
#include <cstddef>
#include <cstdint>
inline uint32_t millis() { return 0; }
inline int analogReadMilliVolts(int) { return 0; }
