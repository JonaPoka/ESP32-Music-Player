#pragma once

// Stand-in for ESP32-audioI2S in the Cirkit simulator, which has no I2S, DAC or SD card models.
// Mirrors only the calls player.ino makes; each "track" plays silently for SIM_TRACK_SECONDS.

#include <Arduino.h>
#include <FS.h>
#include <functional>

constexpr uint32_t SIM_TRACK_SECONDS = 20;

class Audio {
 public:
  enum event_t { evt_info, evt_eof };
  enum OutputSR_t { SR_ORIGIN = 0, SR_44100 = 44100, SR_48000 = 48000 };
  struct msg_t {
    const char *msg = nullptr;
    const char *s = nullptr;
    event_t e = evt_info;
  };
  inline static std::function<void(msg_t)> audio_info_callback;

  bool setPinout(uint8_t, uint8_t, uint8_t, int8_t = -1) { return true; }
  void setOutputSampleRate(OutputSR_t) {}
  void setVolumeSteps(uint8_t) {}
  void setVolume(uint8_t) {}

  bool connecttoFS(fs::FS &, const char *) {
    start_ = millis();
    loaded_ = running_ = true;
    return true;
  }

  bool pauseResume() {
    if (!loaded_) return false;
    if (running_) pausedAt_ = millis();
    else start_ += millis() - pausedAt_;
    running_ = !running_;
    return true;
  }

  bool isRunning() { return running_; }
  uint32_t getAudioFileDuration() { return loaded_ ? SIM_TRACK_SECONDS : 0; }
  uint32_t getAudioCurrentTime() {
    if (!loaded_) return 0;
    return ((running_ ? millis() : pausedAt_) - start_) / 1000;
  }

  void loop() {
    if (!running_ || getAudioCurrentTime() < SIM_TRACK_SECONDS) return;
    loaded_ = running_ = false;
    if (audio_info_callback) audio_info_callback({"end of track", "sim", evt_eof});
  }

 private:
  uint32_t start_ = 0, pausedAt_ = 0;
  bool loaded_ = false, running_ = false;
};
