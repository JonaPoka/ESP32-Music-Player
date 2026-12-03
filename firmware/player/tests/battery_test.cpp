// Host test for the battery curve: g++ -std=c++17 -Istub battery_test.cpp -o /tmp/bt && /tmp/bt
#include <cassert>
#include <cstdio>
#include "../battery.h"

int main() {
  assert(batteryPercent(0) == -1);      // nothing on the pin
  assert(batteryPercent(2499) == -1);
  assert(batteryPercent(4300) == 100);  // charging / above full
  assert(batteryPercent(4200) == 100);
  assert(batteryPercent(3840) == 50);   // exact curve point
  assert(batteryPercent(3820) == 45);   // halfway between 3800/40 and 3840/50
  assert(batteryPercent(3300) == 0);
  assert(batteryPercent(3000) == 0);    // below curve, still sensed
  for (int mv = 2500, last = 0; mv <= 4300; mv += 5) {  // never decreases as voltage rises
    int p = batteryPercent(mv);
    assert(p >= last && p <= 100);
    last = p;
  }
  puts("battery curve: all checks passed");
}
