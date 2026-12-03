// Portable Music Player: first hardware bring-up firmware.
// Plays every audio file on the microSD card in name order, with play/pause, next and previous
// buttons, the 41-step volume pot, and the battery icon always in the top-left corner.
//
// Board: ESP32-S3 N16R8 ("ESP32S3 Dev Module", Flash 16MB, PSRAM "OPI PSRAM"; the audio library needs PSRAM).
// Libraries: U8g2, Adafruit TLV320 I2S (+ Adafruit BusIO), ESP32-audioI2S 4.x (schreibfaul1).

// Uncomment to run in the Cirkit simulator: fake silent playback and a demo playlist,
// since Cirkit can't simulate I2S, the DAC or the SD card. Keep commented out for real hardware.
// #define SIMULATION

#include <Arduino.h>
#include <SD.h>
#include <SPI.h>
#include <Wire.h>
#include <algorithm>
#include <vector>

#ifdef SIMULATION
#include "sim_audio.h"
#else
#include <Audio.h>
#include "dac.h"
#endif
#include "battery.h"
#include "pins.h"
#include "ui.h"

constexpr int VOLUME_STEPS = 40;  // 41 pot detents -> volume 0..40
constexpr int SCAN_MAX_DEPTH = 3; // folder nesting; each level holds one of the SD's open-file slots
const char *const AUDIO_EXTENSIONS[] = {".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg", ".opus"};

Audio audio;
Battery battery;
std::vector<String> tracks;
int current = 0;
int volume = 0;
bool trackEnded = false;
const char *dacError = nullptr;
const char *libraryMessage = nullptr;

// Presses are latched by a pin interrupt, so a short tap isn't lost while the loop is busy
// (a full screen redraw blocks it for ~25 ms on hardware, far longer in the simulator).
struct Button {
  int pin;
  volatile bool hit = false;
  volatile uint32_t lastEdge = 0;
};
Button btnPlay{PIN_BTN_PLAY}, btnNext{PIN_BTN_NEXT}, btnPrev{PIN_BTN_PREV};

// Counts a press on a LOW level after 50 ms without edges; contact bounce on press and release
// lands inside that window and is ignored.
void IRAM_ATTR onButtonEdge(void *arg) {
  Button *b = static_cast<Button *>(arg);
  uint32_t now = millis();
  if (now - b->lastEdge > 50 && digitalRead(b->pin) == LOW) b->hit = true;
  b->lastEdge = now;
}

void beginButton(Button &b) {
  pinMode(b.pin, INPUT_PULLUP);
  attachInterruptArg(b.pin, onButtonEdge, &b, CHANGE);
}

// True once per press.
bool pressed(Button &b) {
  if (!b.hit) return false;
  b.hit = false;
  return true;
}

bool isAudioFile(String name) {
  name.toLowerCase();
  for (const char *ext : AUDIO_EXTENSIONS)
    if (name.endsWith(ext)) return true;
  return false;
}

void scan(File dir, int depth) {
  for (File f = dir.openNextFile(); f; f = dir.openNextFile()) {
    String name = f.name();
    if (name.startsWith(".")) continue;  // hidden files, macOS "._" metadata
    if (f.isDirectory()) {
      if (depth < SCAN_MAX_DEPTH) scan(f, depth + 1);
    } else if (isAudioFile(name)) {
      tracks.push_back(f.path());
    }
  }
}

void loadLibrary() {
  tracks.clear();
  current = 0;
#ifdef SIMULATION
  tracks = {"/Demo/01 First Track.mp3", "/Demo/02 Second Track.mp3", "/Demo/03 A Much Longer Track Title.mp3"};
  libraryMessage = nullptr;
  return;
#endif
  SD.end();
  if (!SD.begin(PIN_SD_CS, SPI)) {
    libraryMessage = "No SD card";
    return;
  }
  scan(SD.open("/"), 0);
  std::sort(tracks.begin(), tracks.end());
  libraryMessage = tracks.empty() ? "No music on SD" : nullptr;
  Serial.printf("library: %u tracks\n", (unsigned)tracks.size());
}

void play(int index) {
  if (tracks.empty()) return;
  current = (index + (int)tracks.size()) % (int)tracks.size();
  Serial.printf("play %d: %s\n", current + 1, tracks[current].c_str());
  if (!audio.connecttoFS(SD, tracks[current].c_str())) Serial.println("  cannot open");
}

void togglePlay() {
  if (tracks.empty()) loadLibrary();  // lets you insert a card and press play
  if (!audio.pauseResume()) play(current);  // nothing loaded yet: start the current track
}

void updateVolume() {
  static int lastRaw = -4096;
  int raw = analogRead(PIN_VOLUME);
  if (abs(raw - lastRaw) < 4096 / (VOLUME_STEPS + 1) / 2) return;  // half a detent of hysteresis
  lastRaw = raw;
  volume = raw * (VOLUME_STEPS + 1) / 4096;
  audio.setVolume(volume);
}

void onAudioInfo(Audio::msg_t m) {
  if (m.e == Audio::evt_eof) trackEnded = true;
  Serial.printf("%s: %s\n", m.s ? m.s : "", m.msg ? m.msg : "");
}

String title(const String &path) {
  int start = path.lastIndexOf('/') + 1;
  int dot = path.lastIndexOf('.');
  return path.substring(start, dot > start ? dot : path.length());
}

void draw() {
  String name = tracks.empty() ? String() : title(tracks[current]);
  drawScreen({
      .batteryPct = battery.percent(),
      .playing = audio.isRunning(),
      .index = current,
      .count = (int)tracks.size(),
      .title = name.c_str(),
      .elapsed = audio.getAudioCurrentTime(),
      .duration = audio.getAudioFileDuration(),
      .volume = volume,
      .message = dacError ? dacError : libraryMessage,
  });
}

void setup() {
  Serial.begin(115200);

  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL);
  display.setBusClock(400000);
  display.begin();
  drawScreen({.batteryPct = -1, .title = "", .message = "Starting..."});

  battery.begin();
  for (Button *b : {&btnPlay, &btnNext, &btnPrev}) beginButton(*b);

  Audio::audio_info_callback = onAudioInfo;
  audio.setPinout(PIN_I2S_BCLK, PIN_I2S_LRCK, PIN_I2S_DOUT, PIN_I2S_MCLK);
  audio.setOutputSampleRate(Audio::SR_44100);  // the codec clocking in dac.h assumes a fixed 44.1 kHz
  audio.setVolumeSteps(VOLUME_STEPS);
  updateVolume();

#ifdef SIMULATION
  Serial.println("SIMULATION build: no audio output, demo playlist");
#else
  // Configure the codec after setPinout so MCLK is already running.
  if (!dacBegin()) {
    dacError = "DAC not found";
    Serial.println("TLV320DAC3100 init failed");
  }
#endif

  SPI.begin(PIN_SD_SCK, PIN_SD_MISO, PIN_SD_MOSI, PIN_SD_CS);
  loadLibrary();
  Serial.printf("battery: %d mV (%d%%)\n", battery.millivolts(), battery.percent());
}

void loop() {
  audio.loop();

  if (pressed(btnPlay)) togglePlay();
  if (pressed(btnNext)) {
    Serial.println("button: next");
    play(current + 1);
  }
  if (pressed(btnPrev)) {
    Serial.println("button: previous");
    play(current - 1);
  }
  if (trackEnded) {
    trackEnded = false;
    play(current + 1);
  }

  updateVolume();
  battery.update();

  static uint32_t lastDraw = 0;
  if (millis() - lastDraw >= 200) {
    lastDraw = millis();
    draw();
  }
  vTaskDelay(1);  // the audio library expects the loop to yield
}
