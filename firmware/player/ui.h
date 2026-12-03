#pragma once

#include <U8g2lib.h>
#include "pins.h"

// 2.42" SSD1309 128x64, full frame buffer, hardware I2C.
// NONAME0, not NONAME2: NONAME2 shifts columns by 2, which wraps the right edge onto the left on a
// 128-column SSD1309. If the real module shows the image 2 px off with a stray column, try NONAME2.
inline U8G2_SSD1309_128X64_NONAME0_F_HW_I2C display(U8G2_R0, U8X8_PIN_NONE, PIN_I2C_SCL, PIN_I2C_SDA);

struct UiState {
  int batteryPct;       // -1 = unknown
  bool playing;
  int index, count;     // track position in the playlist
  const char *title;
  uint32_t elapsed, duration;  // seconds; duration 0 = unknown
  int volume;
  const char *message;  // shown instead of the track when set
};

// Top-left corner, on every screen.
inline void drawBatteryIcon(int pct) {
  display.drawFrame(0, 0, 16, 8);
  display.drawBox(16, 2, 2, 4);  // terminal nub
  if (pct < 0) {
    display.setFont(u8g2_font_4x6_tf);
    display.drawStr(6, 7, "?");
    return;
  }
  display.drawBox(2, 2, (12 * pct + 50) / 100, 4);
}

inline void formatTime(char *buf, size_t len, uint32_t s) {
  snprintf(buf, len, "%lu:%02lu", (unsigned long)(s / 60), (unsigned long)(s % 60));
}

inline void drawScreen(const UiState &s) {
  char buf[24];
  display.clearBuffer();
  drawBatteryIcon(s.batteryPct);

  display.setFont(u8g2_font_5x7_tf);
  if (s.count > 0) {
    snprintf(buf, sizeof buf, "%d/%d", s.index + 1, s.count);
    display.drawStr(64 - display.getStrWidth(buf) / 2, 7, buf);
  }
  if (s.playing) display.drawTriangle(121, 0, 121, 8, 127, 4);
  else { display.drawBox(121, 1, 2, 7); display.drawBox(125, 1, 2, 7); }
  display.drawHLine(0, 10, 128);

  display.setFont(u8g2_font_6x10_tf);
  if (s.message) {
    display.drawStr(0, 30, s.message);
  } else {
    // shortcut: long titles are clipped at the screen edge; add scrolling with the real UI.
    display.drawStr(0, 28, s.title);
    display.drawFrame(0, 38, 128, 6);
    if (s.duration > 0) display.drawBox(1, 39, 126 * min(s.elapsed, s.duration) / s.duration, 4);
    formatTime(buf, sizeof buf, s.elapsed);
    display.drawStr(0, 60, buf);
    if (s.duration > 0) {
      formatTime(buf, sizeof buf, s.duration);
      display.drawStr(128 - display.getStrWidth(buf), 60, buf);
    }
  }

  display.setFont(u8g2_font_5x7_tf);
  snprintf(buf, sizeof buf, "VOL %d", s.volume);
  display.drawStr(64 - display.getStrWidth(buf) / 2, 60, buf);
  display.sendBuffer();
}
