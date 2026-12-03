// SSD1309 2.42" OLED test for the ESP32-S3 music player (Cirkit simulation and real hardware).
// Library: U8g2 (olikraus). Wiring: SDA -> GPIO 8, SCL -> GPIO 9, VDD -> 3V3, GND -> GND.
// Each stage prints what the screen should show, so you can compare it with the simulator.

#include <Arduino.h>
#include <Wire.h>
#include <U8g2lib.h>

const int PIN_SDA = 8;
const int PIN_SCL = 9;
const uint8_t OLED_ADDR = 0x3C;

// NONAME0: plain 128-column SSD1309 (NONAME2 adds a 2-column offset that wraps on this panel).
U8G2_SSD1309_128X64_NONAME0_F_HW_I2C u8g2(U8G2_R0, U8X8_PIN_NONE, PIN_SCL, PIN_SDA);

void expect(const char *stage, const char *what) {
  Serial.printf("[%s] expect: %s\n", stage, what);
}

bool scanI2C() {
  bool found = false;
  Serial.println("I2C scan:");
  for (uint8_t addr = 1; addr < 127; addr++) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) {
      Serial.printf("  device at 0x%02X%s\n", addr, addr == OLED_ADDR ? " (OLED)" : "");
      found |= addr == OLED_ADDR;
    }
  }
  return found;
}

void testOrientation() {
  expect("1/6 orientation", "frame around the edge, 'TL' top-left, 'BR' bottom-right, upright");
  u8g2.clearBuffer();
  u8g2.setFont(u8g2_font_6x10_tf);
  u8g2.drawFrame(0, 0, 128, 64);
  u8g2.drawStr(3, 11, "TL");
  u8g2.drawStr(112, 60, "BR");
  u8g2.drawStr(31, 36, "SSD1309 OK?");
  u8g2.sendBuffer();
  delay(2500);
}

void testFill() {
  expect("2/6 fill", "every pixel lit");
  u8g2.clearBuffer();
  u8g2.drawBox(0, 0, 128, 64);
  u8g2.sendBuffer();
  delay(1500);
}

void testCheckerboard() {
  expect("3/6 checker", "8x8 checkerboard, top-left square lit");
  u8g2.clearBuffer();
  for (int y = 0; y < 64; y += 8)
    for (int x = 0; x < 128; x += 8)
      if (((x + y) / 8) % 2 == 0) u8g2.drawBox(x, y, 8, 8);
  u8g2.sendBuffer();
  delay(1500);
}

void testFlip() {
  expect("4/6 flip", "orientation screen rotated 180 degrees (upside down, 'TL' bottom-right)");
  u8g2.setFlipMode(1);
  u8g2.clearBuffer();
  u8g2.setFont(u8g2_font_6x10_tf);
  u8g2.drawFrame(0, 0, 128, 64);
  u8g2.drawStr(3, 11, "TL");
  u8g2.drawStr(112, 60, "BR");
  u8g2.sendBuffer();
  delay(2000);
  u8g2.setFlipMode(0);
}

void testPowerSave() {
  expect("5/6 power save", "screen dark for 1 s, then 'AWAKE' appears");
  u8g2.setPowerSave(1);
  delay(1000);
  u8g2.clearBuffer();
  u8g2.drawStr(49, 36, "AWAKE");
  u8g2.sendBuffer();
  u8g2.setPowerSave(0);
  delay(1500);
}

void testAnimation() {
  expect("6/6 animation", "now-playing screen, progress bar filling over 5 s, time counting up");
  const unsigned long start = millis();
  unsigned long frames = 0;
  char line[24];
  while (millis() - start < 5000) {
    unsigned long t = millis() - start;
    u8g2.clearBuffer();
    u8g2.setFont(u8g2_font_6x10_tf);
    u8g2.drawStr(0, 10, "Now playing");
    u8g2.drawHLine(0, 13, 128);
    u8g2.drawStr(0, 28, "track01.mp3");
    u8g2.drawFrame(0, 40, 128, 8);
    u8g2.drawBox(2, 42, (int)(124 * t / 5000), 4);
    snprintf(line, sizeof line, "0:%02lu / 0:05", t / 1000);
    u8g2.drawStr(0, 62, line);
    u8g2.sendBuffer();
    frames++;
  }
  Serial.printf("[6/6 animation] %lu frames in 5 s (%.1f fps)\n", frames, frames / 5.0);
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Wire.begin(PIN_SDA, PIN_SCL);
  if (!scanI2C()) Serial.println("ERROR: no OLED at 0x3C. Check wiring, power and the address jumper.");
  u8g2.begin();
}

void loop() {
  testOrientation();
  testFill();
  testCheckerboard();
  testFlip();
  testPowerSave();
  testAnimation();
  Serial.println("--- cycle done, repeating ---");
}
