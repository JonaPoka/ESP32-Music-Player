#pragma once

#include <Arduino.h>
#include "pins.h"

constexpr int BATTERY_DIVIDER = 2;          // 100k / 100k halves the cell voltage into the ADC range
constexpr int BATTERY_MIN_SENSED_MV = 2500; // below this there is no cell (or no divider) on the pin

// Resting 1S LiPo voltage -> charge.
// shortcut: generic curve, reads a few percent low while playing (voltage sag); calibrate against the real pack.
struct BatteryPoint { int mv; int pct; };
constexpr BatteryPoint BATTERY_CURVE[] = {
  {4200, 100}, {4110, 90}, {4020, 80}, {3950, 70}, {3870, 60}, {3840, 50},
  {3800, 40}, {3770, 30}, {3730, 20}, {3690, 10}, {3610, 5}, {3300, 0},
};

// Returns -1 when no battery is sensed.
inline int batteryPercent(int mv) {
  if (mv < BATTERY_MIN_SENSED_MV) return -1;
  if (mv >= BATTERY_CURVE[0].mv) return 100;
  for (size_t i = 1; i < sizeof BATTERY_CURVE / sizeof BATTERY_CURVE[0]; i++) {
    const BatteryPoint &hi = BATTERY_CURVE[i - 1], &lo = BATTERY_CURVE[i];
    if (mv >= lo.mv) return lo.pct + (mv - lo.mv) * (hi.pct - lo.pct) / (hi.mv - lo.mv);
  }
  return 0;
}

class Battery {
 public:
  void begin() { mv_ = read(); }

  // Call often; samples once a second and smooths so the icon doesn't flicker.
  void update() {
    if (millis() - lastSample_ < 1000) return;
    lastSample_ = millis();
    mv_ += (read() - mv_) / 8;
  }

  int millivolts() const { return mv_; }
  int percent() const { return batteryPercent(mv_); }

 private:
  static int read() { return analogReadMilliVolts(PIN_BATTERY) * BATTERY_DIVIDER; }
  int mv_ = 0;
  uint32_t lastSample_ = 0;
};
