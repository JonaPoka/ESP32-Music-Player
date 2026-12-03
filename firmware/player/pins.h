#pragma once

// Pin map from the Cirkit wiring diagram (PortableMusicPlayer.ckt).

// I2C bus shared by the OLED (0x3C) and the TLV320DAC3100 (0x18).
constexpr int PIN_I2C_SDA = 8;
constexpr int PIN_I2C_SCL = 9;

// TLV320DAC3100 I2S and reset.
constexpr int PIN_I2S_BCLK = 12;
constexpr int PIN_I2S_LRCK = 13;  // WSEL on the Adafruit board
constexpr int PIN_I2S_DOUT = 11;  // DIN on the Adafruit board
constexpr int PIN_I2S_MCLK = 14;
constexpr int PIN_DAC_RST = 7;

// microSD module over SPI.
constexpr int PIN_SD_CS = 10;
constexpr int PIN_SD_MOSI = 15;
constexpr int PIN_SD_SCK = 16;
constexpr int PIN_SD_MISO = 17;

// Buttons short to GND; internal pull-ups.
constexpr int PIN_BTN_PLAY = 4;
constexpr int PIN_BTN_NEXT = 5;
constexpr int PIN_BTN_PREV = 6;

// WH148 B10K volume pot wiper (ADC1), 100 nF to GND.
constexpr int PIN_VOLUME = 1;

// Battery sense divider: switched battery+ (boost IN+) -> 100k -> this pin -> 100k -> GND, plus 100 nF
// from this pin to GND. Use 100 kOhm resistors: low values work but drain the battery continuously.
constexpr int PIN_BATTERY = 2;
